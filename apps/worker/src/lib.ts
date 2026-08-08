import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import type { AppEnv } from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    message: string,
    public readonly error?: string,
  ) {
    super(message);
  }
}
export const nowIso = () => new Date().toISOString();
export const dateOnly = (value: string) => value.slice(0, 10);
export function jsonError(c: Context<AppEnv>, error: unknown) {
  if (error instanceof ApiError)
    return c.json(
      {
        statusCode: error.status,
        message: error.message,
        ...(error.error ? { error: error.error } : {}),
        requestId: c.get('requestId'),
      },
      error.status,
    );
  console.error(
    JSON.stringify({
      level: 'error',
      event: 'request_failed',
      requestId: c.get('requestId'),
      errorName: error instanceof Error ? error.name : 'UnknownError',
    }),
  );
  return c.json(
    {
      statusCode: 500,
      message: 'Erro interno. Tente novamente.',
      requestId: c.get('requestId'),
    },
    500,
  );
}
export async function bodyAs<T>(c: Context<AppEnv>, schema: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ApiError(400, 'Corpo JSON inválido.', 'Bad Request');
  }
  const result = schema.safeParse(body);
  if (!result.success)
    throw new ApiError(400, result.error.issues.map((i) => i.message).join(' '), 'Bad Request');
  return result.data;
}
export async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
function b64(bytes: Uint8Array) {
  let binary = '';
  for (const value of bytes) binary += String.fromCharCode(value);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
function unb64(value: string) {
  const padded = value
    .replaceAll('-', '+')
    .replaceAll('_', '/')
    .padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}
export function randomToken(size = 32) {
  return b64(crypto.getRandomValues(new Uint8Array(size)));
}
export async function hashPassword(password: string) {
  const iterations = 100_000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  );
  return `pbkdf2_sha256$${iterations}$${b64(salt)}$${b64(new Uint8Array(derived))}`;
}
export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, rawIterations, rawSalt, expected] = encoded.split('$');
  if (algorithm !== 'pbkdf2_sha256' || !rawIterations || !rawSalt || !expected) return false;
  const iterations = Number(rawIterations);
  if (!Number.isInteger(iterations) || iterations !== 100_000) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  try {
    const derived = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: unb64(rawSalt) as BufferSource, iterations },
      key,
      256,
    );
    return timingSafeEqual(b64(new Uint8Array(derived)), expected);
  } catch {
    return false;
  }
}
export function timingSafeEqual(left: string, right: string) {
  const a = new TextEncoder().encode(left),
    b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a[i]! ^ b[i]!;
  return difference === 0;
}
export function toBoolean<T extends Record<string, unknown>>(row: T, fields: string[]): T {
  const output = { ...row } as Record<string, unknown>;
  for (const field of fields) if (field in output) output[field] = Boolean(output[field]);
  return output as T;
}
export function assertChanges(result: D1Result, message: string) {
  if (!result.meta.changes) throw new ApiError(404, message, 'Not Found');
}
export function monthRange(month: number, year: number) {
  month = Math.min(12, Math.max(1, month));
  year = Math.min(2200, Math.max(2000, year));
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  return { start, end: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) };
}
export function addDate(date: string, frequency: string, interval: number) {
  const value = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  if (frequency === 'DAILY') value.setUTCDate(value.getUTCDate() + interval);
  if (frequency === 'WEEKLY') value.setUTCDate(value.getUTCDate() + 7 * interval);
  if (frequency === 'MONTHLY') value.setUTCMonth(value.getUTCMonth() + interval);
  if (frequency === 'YEARLY') value.setUTCFullYear(value.getUTCFullYear() + interval);
  return value.toISOString().slice(0, 10);
}
export function csvCell(value: unknown) {
  return `"${(value == null ? '' : String(value)).replaceAll('"', '""')}"`;
}
export function parseCsvLine(line: string, delimiter: string) {
  const values: string[] = [];
  let current = '',
    quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]!;
    if (char === '"' && line[i + 1] === '"') {
      current += '"';
      i += 1;
    } else if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) {
      values.push(current.trim());
      current = '';
    } else current += char;
  }
  values.push(current.trim());
  return values;
}
