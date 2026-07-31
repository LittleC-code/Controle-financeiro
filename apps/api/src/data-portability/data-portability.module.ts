import { Module } from '@nestjs/common';
import { TransactionsService } from '../transactions/transactions.service';
import {
  BackupsController,
  ExportsController,
  ImportsController,
} from './data-portability.controller';
import { DataPortabilityService } from './data-portability.service';

@Module({
  controllers: [ExportsController, ImportsController, BackupsController],
  providers: [DataPortabilityService, TransactionsService],
})
export class DataPortabilityModule {}
