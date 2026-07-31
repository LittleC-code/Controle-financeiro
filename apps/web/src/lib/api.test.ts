import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiRequestError } from './api';

describe('cliente da API', () => {
  afterEach(() => vi.restoreAllMocks());

  it('envia cookies e JSON nas mutações', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await api.post('/transactions', { amountCents: 1000 });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/transactions'),
      expect.objectContaining({ credentials: 'include', method: 'POST' }),
    );
  });

  it('transforma erro HTTP em erro tipado', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ statusCode: 401, message: 'Sessão expirada.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await expect(api.get('/users/me')).rejects.toBeInstanceOf(ApiRequestError);
  });
});
