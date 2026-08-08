import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { OpenFinanceConnect } from './open-finance-connect';

describe('OpenFinanceConnect', () => {
  function renderComponent() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <OpenFinanceConnect />
      </QueryClientProvider>,
    );
  }

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('importa o Item ID do Meu Pluggy para o tenant autenticado', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({
      itemId: 'f357ba1c-498c-4cf1-95f6-9e5ef2d2c56c',
      status: 'SUCCESS',
      connectorId: 201,
      accountsImported: 1,
      transactionsImported: 0,
    });
    renderComponent();

    fireEvent.change(screen.getByLabelText(/item id do meu pluggy/i), {
      target: { value: 'f357ba1c-498c-4cf1-95f6-9e5ef2d2c56c' },
    });
    fireEvent.click(screen.getByRole('button', { name: /importar conexão/i }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/pluggy/items/sync', {
        itemId: 'f357ba1c-498c-4cf1-95f6-9e5ef2d2c56c',
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      '1 contas e 0 lançamentos sincronizados',
    );
  });

  it('exibe erro quando o Item ID não é aceito', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(new Error('Item não encontrado.'));
    renderComponent();

    fireEvent.change(screen.getByLabelText(/item id do meu pluggy/i), {
      target: { value: 'f357ba1c-498c-4cf1-95f6-9e5ef2d2c56c' },
    });
    fireEvent.click(screen.getByRole('button', { name: /importar conexão/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Item não encontrado.');
  });
});
