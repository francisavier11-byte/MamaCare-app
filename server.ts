import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getRequestListener } from '@hono/node-server';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './api/src/app.js';
import type { AppBindings, DbClient, DbPreparedStatement, StorageBucket } from './api/src/types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'mamacare.db');
const PRIVATE_STORAGE_DIR = path.join(DATA_DIR, 'storage', 'private');
const PUBLIC_STORAGE_DIR = path.join(DATA_DIR, 'storage', 'public');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PRIVATE_STORAGE_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_STORAGE_DIR, { recursive: true });

const sqliteDb = new DatabaseSync(DB_PATH);
sqliteDb.exec('PRAGMA foreign_keys = ON;');
sqliteDb.exec('PRAGMA journal_mode = WAL;');

function runMigrationFile(filePath: string) {
  const sql = fs.readFileSync(filePath, 'utf8');
  sqliteDb.exec(sql);
}

runMigrationFile(path.resolve(process.cwd(), 'api/migrations/0001_init.sql'));
runMigrationFile(path.resolve(process.cwd(), 'api/migrations/0002_seed_lookups.sql'));

type SqliteBindValue = null | number | bigint | string | Uint8Array;

function sanitizeParams(values: unknown[]): SqliteBindValue[] {
  return values.map((v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'bigint' || v instanceof Uint8Array) {
      return v;
    }
    return String(v);
  });
}

function createSqliteD1Wrapper(db: DatabaseSync): DbClient {
  return {
    prepare(query: string): DbPreparedStatement {
      let boundValues: SqliteBindValue[] = [];
      const stmtApi: DbPreparedStatement = {
        bind(...values: unknown[]) {
          boundValues = sanitizeParams(values);
          return stmtApi;
        },
        async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
          const stmt = db.prepare(query);
          const row = stmt.get(...boundValues) as Record<string, unknown> | undefined;
          if (!row) return null;
          if (colName) return (row[colName] as T) ?? null;
          return row as T;
        },
        async all<T = Record<string, unknown>>() {
          const stmt = db.prepare(query);
          const rows = stmt.all(...boundValues) as T[];
          return { results: rows, success: true };
        },
        async run() {
          const stmt = db.prepare(query);
          const info = stmt.run(...boundValues);
          return {
            success: true,
            meta: {
              changes: Number(info.changes),
              last_row_id: Number(info.lastInsertRowid),
            },
          };
        },
      };
      return stmtApi;
    },
  };
}

function createLocalBucket(baseDir: string): StorageBucket {
  const resolvedBase = path.resolve(baseDir);

  function safePath(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    const target = path.resolve(resolvedBase, cleanKey);
    if (!target.startsWith(resolvedBase + path.sep)) {
      throw new Error('Invalid storage path');
    }
    return target;
  }

  return {
    async put(key, data, options) {
      const target = safePath(key);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const buf = data instanceof Uint8Array ? data : new Uint8Array(data);
      fs.writeFileSync(target, buf);
      fs.writeFileSync(`${target}.meta.json`, JSON.stringify({ contentType: options?.contentType || 'application/octet-stream' }));
    },
    async get(key) {
      const target = safePath(key);
      if (!fs.existsSync(target)) return null;
      const body = fs.readFileSync(target);
      let contentType = 'application/octet-stream';
      const metaPath = `${target}.meta.json`;
      if (fs.existsSync(metaPath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { contentType?: string };
          if (parsed.contentType) contentType = parsed.contentType;
        } catch {
          // ignore
        }
      }
      return { body: new Uint8Array(body), contentType };
    },
    async delete(key) {
      const target = safePath(key);
      if (fs.existsSync(target)) fs.unlinkSync(target);
      if (fs.existsSync(`${target}.meta.json`)) fs.unlinkSync(`${target}.meta.json`);
    },
  };
}

const bindings: AppBindings = {
  DB: createSqliteD1Wrapper(sqliteDb),
  PRIVATE_BUCKET: createLocalBucket(PRIVATE_STORAGE_DIR),
  PUBLIC_BUCKET: createLocalBucket(PUBLIC_STORAGE_DIR),
  APP_URL: process.env.APP_URL,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  SESSION_SECRET: process.env.SESSION_SECRET,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
  AFRICASTALKING_API_KEY: process.env.AFRICASTALKING_API_KEY,
  AFRICASTALKING_USERNAME: process.env.AFRICASTALKING_USERNAME,
  FLW_SECRET_KEY: process.env.FLW_SECRET_KEY,
  FLW_WEBHOOK_HASH: process.env.FLW_WEBHOOK_HASH,
  WHATSAPP_SUPPORT_NUMBER: process.env.WHATSAPP_SUPPORT_NUMBER,
  WHATSAPP_API_TOKEN: process.env.WHATSAPP_API_TOKEN,
};

const apiApp = createApiApp();
const apiListener = getRequestListener((req, env) => apiApp.fetch(req, { ...bindings, ...(env || {}) }));

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  // Mount Hono API for all /api routes without stripping the /api prefix
  app.use((req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      return apiListener(req, res);
    }
    next();
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`MamaCare Uganda server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MamaCare server:', err);
  process.exit(1);
});
