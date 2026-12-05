import { Hono } from 'hono';
import type { AppHonoEnv } from '../types.js';
import { getSessionSecret } from '../lib/security.js';
import { verifyHmac } from '../lib/crypto.js';

export const filesRoutes = new Hono<AppHonoEnv>();

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateUploadFile(
  file: File,
  allowedMimeTypes: string[]
): { ok: true } | { ok: false; error: string } {
  if (file.size === 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'File exceeds the 5 MB limit.' };
  }
  if (!allowedMimeTypes.includes(file.type)) {
    return { ok: false, error: 'Unsupported file format. Upload PDF, JPG, or PNG.' };
  }
  return { ok: true };
}

// Public profile photos
filesRoutes.get('/public/:key{.+}', async (c) => {
  const key = c.req.param('key');
  if (!key || key.includes('..')) {
    return c.json({ error: 'Invalid file key' }, 400);
  }
  const obj = await c.env.PUBLIC_BUCKET.get(key);
  if (!obj) {
    return c.json({ error: 'File not found' }, 404);
  }
  const buffer = obj.body instanceof Uint8Array ? obj.body : new Uint8Array(obj.body);
  return new Response(buffer as BodyInit, {
    headers: {
      'Content-Type': obj.contentType || 'image/jpeg',
      'Cache-Control': 'public, max-age=86400',
    },
  });
});

// Private verification documents accessed strictly via short-lived HMAC signed URLs
filesRoutes.get('/private/:docId', async (c) => {
  const docId = c.req.param('docId');
  const scope = c.req.query('scope') || 'provider';
  const expStr = c.req.query('exp');
  const sig = c.req.query('sig');

  if (!expStr || !sig) {
    return c.json({ error: 'Missing signed URL parameters.' }, 403);
  }

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) {
    return c.json({ error: 'This signed document link has expired. Request a new link.' }, 403);
  }

  const secret = getSessionSecret(c.env);
  const valid = await verifyHmac(secret, `${scope}:${docId}:${exp}`, sig);
  if (!valid) {
    return c.json({ error: 'Invalid document signature.' }, 403);
  }

  const table = scope === 'agency' ? 'agency_documents' : 'provider_documents';
  const doc = await c.env.DB.prepare(`SELECT file_key, mime_type, file_name FROM ${table} WHERE id = ?`)
    .bind(docId)
    .first<{ file_key: string; mime_type: string; file_name: string }>();

  if (!doc) {
    return c.json({ error: 'Document not found' }, 404);
  }

  const obj = await c.env.PRIVATE_BUCKET.get(doc.file_key);
  if (!obj) {
    return c.json({ error: 'Stored file missing' }, 404);
  }

  const buffer = obj.body instanceof Uint8Array ? obj.body : new Uint8Array(obj.body);
  return new Response(buffer as BodyInit, {
    headers: {
      'Content-Type': doc.mime_type || obj.contentType || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${doc.file_name.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
      'Cache-Control': 'no-store',
    },
  });
});
