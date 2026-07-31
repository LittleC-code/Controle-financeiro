import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DataPortabilityService } from './data-portability.service';
import { ImportCsvDto, ImportJsonDto } from './dto/import.dto';

@ApiTags('Exportação')
@Controller('exports')
export class ExportsController {
  constructor(private readonly data: DataPortabilityService) {}

  @Get('json')
  json(@CurrentUser('id') userId: string) {
    return this.data.exportJson(userId);
  }

  @Get('csv')
  async csv(@CurrentUser('id') userId: string, @Res() response: Response) {
    response.type('text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="orbe-transacoes.csv"');
    response.send(`\uFEFF${await this.data.exportCsv(userId)}`);
  }
}

@ApiTags('Importação')
@Controller('imports')
export class ImportsController {
  constructor(private readonly data: DataPortabilityService) {}

  @Post('json')
  json(@CurrentUser('id') userId: string, @Body() dto: ImportJsonDto) {
    return this.data.importJson(userId, dto);
  }

  @Post('csv')
  csv(@CurrentUser('id') userId: string, @Body() dto: ImportCsvDto) {
    return this.data.importCsv(userId, dto);
  }
}

@ApiTags('Backups')
@Controller('backups')
export class BackupsController {
  constructor(private readonly data: DataPortabilityService) {}

  @Post()
  create(@CurrentUser('id') userId: string) {
    return this.data.createBackup(userId);
  }

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.data.listBackups(userId);
  }

  @Post(':id/restore')
  restore(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.data.restoreBackup(userId, id);
  }
}
