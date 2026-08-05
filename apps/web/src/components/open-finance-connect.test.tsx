import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { OpenFinanceConnect } from './open-finance-connect';

vi.mock('react-pluggy-connect', () => ({
  PluggyConnect: ({
    connectToken,
    includeSandbox,
    onSuccess,
  }: {
    connectToken: string;
    includeSandbox?: boolean;
    onSuccess?: (data: { item: { id: string } }) => void;
  }) => (
    <div data-testid="pluggy-connect" data-sandbox={String(includeSandbox)}>
      <span>{connectToken}</span>
      <button onClick={() => onSuccess?.({ item: { id: 'item-id' } })}>Concluir conexão</button>
    </div>
  ),
}));

describe('OpenFinanceConnect', () => {
  beforeEach(() => vi.spyOn(console, 'info').mockImplementation(() => undefined));
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('solicita o token ao backend antes de abrir o widget', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ accessToken: 'connect-token' });
    render(<OpenFinanceConnect />);

    fireEvent.click(screen.getByRole('button', { name: /conectar banco/i }));

    expect(await screen.findByTestId('pluggy-connect')).toHaveTextContent('connect-token');
    expect(post).toHaveBeenCalledWith('/connect-token');
  });

  it('fecha o widget e confirma a conexão após o sucesso', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({ accessToken: 'connect-token' });
    render(<OpenFinanceConnect />);

    fireEvent.click(screen.getByRole('button', { name: /conectar banco/i }));
    fireEvent.click(await screen.findByRole('button', { name: /concluir conexão/i }));

    await waitFor(() => expect(screen.queryByTestId('pluggy-connect')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Instituição conectada com sucesso.');
  });

  it('exibe o erro retornado ao solicitar o token', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(new Error('Pluggy indisponível.'));
    render(<OpenFinanceConnect />);

    fireEvent.click(screen.getByRole('button', { name: /conectar banco/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Pluggy indisponível.');
  });
});
