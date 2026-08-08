import type { ApiError } from '@orbe/shared-types';

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const API_URL = (
  configuredApiUrl || (import.meta.env.PROD ? '/api/v1' : 'http://localhost:3000/api/v1')
).replace(/\/+$/, '');

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly detail?: ApiError,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as ApiError | null;
    const rawMessage = detail?.message ?? `Erro ${response.status}`;
    throw new ApiRequestError(
      Array.isArray(rawMessage) ? rawMessage.join(' ') : rawMessage,
      response.status,
      detail ?? undefined,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown, headers?: HeadersInit) =>
    request<T>(path, {
      method: 'POST',
      body: data === undefined ? undefined : JSON.stringify(data),
      headers,
    }),
  patch: <T>(path: string, data: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  downloadUrl: (path: string) => `${API_URL}${path}`,
};
