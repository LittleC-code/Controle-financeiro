import { ServiceUnavailableException } from '@nestjs/common';
import { config } from '../config/env';
import { PluggyService, type PluggyApiClient } from './pluggy.service';

describe('PluggyService', () => {
  const originalWebhookSecret = config.pluggyWebhookSecret;

  afterEach(() => {
    config.pluggyWebhookSecret = originalWebhookSecret;
    jest.restoreAllMocks();
  });

  it('cria um Connect Token vinculado ao usuário autenticado', async () => {
    const client = {
      createConnectToken: jest.fn().mockResolvedValue({ accessToken: 'connect-token' }),
    } as unknown as PluggyApiClient;
    const service = new PluggyService(client);

    await expect(service.createConnectToken('user-id')).resolves.toEqual({
      accessToken: 'connect-token',
    });
    expect(client.createConnectToken).toHaveBeenCalledWith(undefined, {
      clientUserId: 'user-id',
    });
  });

  it('informa quando as credenciais não estão configuradas', async () => {
    const service = new PluggyService(null);

    await expect(service.createConnectToken('user-id')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('valida o segredo recebido no cabeçalho do webhook', () => {
    config.pluggyWebhookSecret = 'webhook-secret';
    const service = new PluggyService(null);

    expect(() => service.assertWebhookAuthorization('Bearer webhook-secret')).not.toThrow();
    expect(() => service.assertWebhookAuthorization('Bearer incorreto')).toThrow(
      'Credencial do webhook da Pluggy inválida.',
    );
  });

  it('busca o estado mais recente do Item ao processar o webhook', async () => {
    const client = {
      fetchItem: jest.fn().mockResolvedValue({ id: 'item-id', status: 'UPDATED' }),
    } as unknown as PluggyApiClient;
    const service = new PluggyService(client);
    jest.spyOn(console, 'info').mockImplementation(() => undefined);

    await service.processWebhook({
      event: 'item/updated',
      eventId: '11111111-1111-4111-8111-111111111111',
      itemId: '22222222-2222-4222-8222-222222222222',
      triggeredBy: 'SYNC',
    });

    expect(client.fetchItem).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222');
  });
});
