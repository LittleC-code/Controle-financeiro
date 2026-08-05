import { Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PluggyService } from './pluggy.service';

@ApiTags('Pluggy')
@Controller('connect-token')
export class PluggyController {
  constructor(private readonly pluggy: PluggyService) {}

  @Post()
  create(@CurrentUser('id') userId: string) {
    return this.pluggy.createConnectToken(userId);
  }
}
