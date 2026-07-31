import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateRecurringDto, UpdateRecurringDto } from './dto/recurring.dto';
import { RecurringTransactionsService } from './recurring-transactions.service';

@ApiTags('Recorrências')
@Controller('recurring-transactions')
export class RecurringTransactionsController {
  constructor(private readonly recurring: RecurringTransactionsService) {}

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.recurring.list(userId);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body() dto: CreateRecurringDto) {
    return this.recurring.create(userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRecurringDto,
  ) {
    return this.recurring.update(userId, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.recurring.remove(userId, id);
  }

  @Post('generate-due')
  generateDue(@CurrentUser('id') userId: string) {
    return this.recurring.generateDue(userId);
  }
}
