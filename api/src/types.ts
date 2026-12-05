export interface DbResultMeta {
  changes?: number;
  last_row_id?: number;
}

export interface DbAllResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
}

export interface DbPreparedStatement {
  bind(...values: unknown[]): DbPreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<DbAllResult<T>>;
  run(): Promise<{ success: boolean; meta: DbResultMeta }>;
}

export interface DbClient {
  prepare(query: string): DbPreparedStatement;
}

export interface StoredFile {
  body: ArrayBuffer | Uint8Array;
  contentType: string;
}

export interface StorageBucket {
  put(key: string, data: ArrayBuffer | Uint8Array, options?: { contentType?: string }): Promise<void>;
  get(key: string): Promise<StoredFile | null>;
  delete(key: string): Promise<void>;
}

export interface AppBindings {
  DB: DbClient;
  PRIVATE_BUCKET: StorageBucket;
  PUBLIC_BUCKET: StorageBucket;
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

export type UserRole = 'family' | 'provider' | 'agency' | 'admin';

export interface AuthUser {
  id: string;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  role: UserRole;
  is_verified: number;
  status: 'active' | 'suspended' | 'removed';
  created_at: string;
}

export type AppHonoEnv = {
  Bindings: AppBindings;
  Variables: {
    user: AuthUser | null;
    sessionId: string | null;
  };
};
