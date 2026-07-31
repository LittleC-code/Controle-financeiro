import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ReportsService } from './reports.service';

@ApiTags('Relatórios')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  summary(
    @CurrentUser('id') userId: string,
    @Query('month', ParseIntPipe) month: number,
    @Query('year', ParseIntPipe) year: number,
  ) {
    return this.reports.summary(userId, month, year);
  }

  @Get('categories')
  categories(
    @CurrentUser('id') userId: string,
    @Query('month', ParseIntPipe) month: number,
    @Query('year', ParseIntPipe) year: number,
  ) {
    return this.reports.categories(userId, month, year);
  }

  @Get('evolution')
  evolution(
    @CurrentUser('id') userId: string,
    @Query('months', new ParseIntPipe({ optional: true })) months?: number,
  ) {
    return this.reports.evolution(userId, Math.min(Math.max(months ?? 6, 1), 24));
  }

  @Get('cash-flow')
  cashFlow(
    @CurrentUser('id') userId: string,
    @Query('month', ParseIntPipe) month: number,
    @Query('year', ParseIntPipe) year: number,
  ) {
    return this.reports.cashFlow(userId, month, year);
  }

  @Get('budget-comparison')
  budgetComparison(
    @CurrentUser('id') userId: string,
    @Query('month', ParseIntPipe) month: number,
    @Query('year', ParseIntPipe) year: number,
  ) {
    return this.reports.budgetComparison(userId, month, year);
  }
}
