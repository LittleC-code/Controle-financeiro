import { Module, type Provider } from '@nestjs/common';
import { PluggyClient } from 'pluggy-sdk';
import { config } from '../config/env';
import { PluggyController } from './pluggy.controller';
import { PLUGGY_CLIENT, type PluggyApiClient, PluggyService } from './pluggy.service';
import { PluggyWebhookController } from './pluggy-webhook.controller';

const pluggyClientProvider: Provider<PluggyApiClient | null> = {
  provide: PLUGGY_CLIENT,
  useFactory: () => {
    if (!config.pluggyClientId || !config.pluggyClientSecret) return null;

    return new PluggyClient({
      clientId: config.pluggyClientId,
      clientSecret: config.pluggyClientSecret,
    });
  },
};

@Module({
  controllers: [PluggyController, PluggyWebhookController],
  providers: [pluggyClientProvider, PluggyService],
})
export class PluggyModule {}
