import { Body, Controller, Headers, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { SkipCsrf } from '../common/decorators/skip-csrf.decorator';
import { PluggyWebhookDto } from './dto/pluggy-webhook.dto';
import { PluggyService } from './pluggy.service';

@ApiTags('Pluggy')
@Public()
@SkipCsrf()
@SkipThrottle()
@Controller('webhooks/pluggy')
export class PluggyWebhookController {
  constructor(private readonly pluggy: PluggyService) {}

  @Post()
  receive(@Body() event: PluggyWebhookDto, @Headers('authorization') authorization?: string) {
    this.pluggy.assertWebhookAuthorization(authorization);
    this.pluggy.enqueueWebhook(event);
    return { received: true };
  }
}
