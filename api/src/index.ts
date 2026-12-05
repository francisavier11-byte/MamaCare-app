import { createApiApp } from './app.js';
import type { AppBindings, DbClient, StorageBucket } from './types.js';

interface CfR2Object {
  arrayBuffer(): Promise<ArrayBuffer>;
  httpMetadata?: { contentType?: string };
}

interface CfR2Bucket {
  put(key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<CfR2Object | null>;
  delete(key: string): Promise<void>;
}

interface WorkerEnv {
  DB: DbClient;
  PRIVATE_BUCKET: CfR2Bucket;
  PUBLIC_BUCKET: CfR2Bucket;
  APP_URL?: string;
  ADMIN_EMAIL?: string;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  AFRICASTALKING_API_KEY?: string;
  AFRICASTALKING_USERNAME?: string;
  FLW_SECRET_KEY?: string;
  FLW_WEBHOOK_HASH?: string;
  WHATSAPP_SUPPORT_NUMBER?: string;
  WHATSAPP_API_TOKEN?: string;
}

function wrapR2(bucket: CfR2Bucket): StorageBucket {
  return {
    async put(key, data, options) {
      await bucket.put(key, data, {
        httpMetadata: options?.contentType ? { contentType: options.contentType } : undefined,
      });
    },
    async get(key) {
      const obj = await bucket.get(key);
      if (!obj) return null;
      return {
        body: await obj.arrayBuffer(),
        contentType: obj.httpMetadata?.contentType || 'application/octet-stream',
      };
    },
    async delete(key) {
      await bucket.delete(key);
    },
  };
}

const api = createApiApp();

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: unknown): Promise<Response> {
    const bindings: AppBindings = {
      DB: env.DB,
      PRIVATE_BUCKET: wrapR2(env.PRIVATE_BUCKET),
      PUBLIC_BUCKET: wrapR2(env.PUBLIC_BUCKET),
      APP_URL: env.APP_URL,
      ADMIN_EMAIL: env.ADMIN_EMAIL,
      SESSION_SECRET: env.SESSION_SECRET,
      RESEND_API_KEY: env.RESEND_API_KEY,
      RESEND_FROM_EMAIL: env.RESEND_FROM_EMAIL,
      AFRICASTALKING_API_KEY: env.AFRICASTALKING_API_KEY,
      AFRICASTALKING_USERNAME: env.AFRICASTALKING_USERNAME,
      FLW_SECRET_KEY: env.FLW_SECRET_KEY,
      FLW_WEBHOOK_HASH: env.FLW_WEBHOOK_HASH,
      WHATSAPP_SUPPORT_NUMBER: env.WHATSAPP_SUPPORT_NUMBER,
      WHATSAPP_API_TOKEN: env.WHATSAPP_API_TOKEN,
    };
    return api.fetch(request, bindings, ctx as never);
  },
};
