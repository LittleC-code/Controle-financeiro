export interface PluggyWebhookEvent {
  event: 'item/created' | 'item/updated' | 'item/error';
  eventId: string;
  itemId: string;
  clientUserId: string;
  error?: { code?: string; message?: string };
  [key: string]: unknown;
}
export interface Bindings {
  DB: D1Database;
  BACKUPS: R2Bucket;
  PLUGGY_EVENTS: Queue<PluggyWebhookEvent>;
  ASSETS: Fetcher;
  CLIENT_ID?: string;
  CLIENT_SECRET?: string;
  PLUGGY_WEBHOOK_SECRET?: string;
  PASSWORD_RESET_SECRET?: string;
}
export interface Variables {
  requestId: string;
  userId: string;
  tenantId: string;
  sessionId: string;
}
export type AppEnv = { Bindings: Bindings; Variables: Variables };
export interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  currency: string;
  timezone: string;
}
