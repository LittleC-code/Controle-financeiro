import { PluggyWebhookController } from './pluggy-webhook.controller';

describe('PluggyWebhookController', () => {
  it('confirma o recebimento antes do processamento assíncrono', () => {
    const pluggy = {
      assertWebhookAuthorization: jest.fn(),
      enqueueWebhook: jest.fn(),
    };
    const controller = new PluggyWebhookController(pluggy as never);
    const event = {
      event: 'item/created' as const,
      eventId: '11111111-1111-4111-8111-111111111111',
      itemId: '22222222-2222-4222-8222-222222222222',
      triggeredBy: 'USER' as const,
    };

    expect(controller.receive(event, 'Bearer webhook-secret')).toEqual({ received: true });
    expect(pluggy.assertWebhookAuthorization).toHaveBeenCalledWith('Bearer webhook-secret');
    expect(pluggy.enqueueWebhook).toHaveBeenCalledWith(event);
  });
});
