import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { PluggyClient } from 'pluggy-sdk';
import { config } from '../config/env';
import type { PluggyWebhookDto } from './dto/pluggy-webhook.dto';

export const PLUGGY_CLIENT = Symbol('PLUGGY_CLIENT');
export type PluggyApiClient = Pick<PluggyClient, 'createConnectToken' | 'fetchItem'>;

@Injectable()
export class PluggyService {
  constructor(
    @Inject(PLUGGY_CLIENT)
    private readonly client: PluggyApiClient | null,
  ) {}

  async createConnectToken(clientUserId: string) {
    const connectToken = await this.requireClient().createConnectToken(undefined, { clientUserId });
    return { accessToken: connectToken.accessToken };
  }

  assertWebhookAuthorization(authorization?: string) {
    if (!config.pluggyWebhookSecret) {
      throw new ServiceUnavailableException(
        'Webhook da Pluggy não configurado. Defina PLUGGY_WEBHOOK_SECRET no servidor.',
      );
    }

    const expected = Buffer.from(`Bearer ${config.pluggyWebhookSecret}`);
    const received = Buffer.from(authorization ?? '');
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      throw new UnauthorizedException('Credencial do webhook da Pluggy inválida.');
    }
  }

  enqueueWebhook(event: PluggyWebhookDto) {
    this.requireClient();
    console.info(
      JSON.stringify({
        level: 'info',
        event: 'pluggy_webhook_received',
        webhookEvent: event.event,
        eventId: event.eventId,
      }),
    );

    setImmediate(() => {
      void this.processWebhook(event).catch((error: unknown) => {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'pluggy_webhook_processing_failed',
            webhookEvent: event.event,
            eventId: event.eventId,
            errorName: error instanceof Error ? error.name : 'UnknownError',
          }),
        );
      });
    });
  }

  async processWebhook(event: PluggyWebhookDto) {
    const item = await this.requireClient().fetchItem(event.itemId);
    const log = {
      level: 'info',
      eventId: event.eventId,
      itemId: item.id,
      itemStatus: item.status,
    };

    switch (event.event) {
      case 'item/created':
        console.info(JSON.stringify({ ...log, event: 'pluggy_item_created' }));
        break;
      case 'item/updated':
        console.info(JSON.stringify({ ...log, event: 'pluggy_item_updated' }));
        break;
      case 'item/error':
        console.info(
          JSON.stringify({
            ...log,
            event: 'pluggy_item_error',
            errorCode: event.error?.code,
          }),
        );
        break;
    }
  }

  private requireClient() {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'Integração com a Pluggy não configurada. Defina CLIENT_ID e CLIENT_SECRET no servidor.',
      );
    }
    return this.client;
  }
}
