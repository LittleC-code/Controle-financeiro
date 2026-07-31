import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { config } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import type { ImportCsvDto, ImportJsonDto } from './dto/import.dto';

@Injectable()
export class DataPortabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
  ) {}

  async exportJson(userId: string) {
    return this.snapshot(userId);
  }

  async exportCsv(userId: string) {
    const transactions = await this.prisma.transaction.findMany({
      where: { userId, deletedAt: null },
      include: { account: true, category: true },
      orderBy: { transactionDate: 'asc' },
    });
    const rows = [
      ['data', 'descricao', 'tipo', 'status', 'valor_centavos', 'conta', 'categoria'],
      ...transactions.map((item) => [
        item.transactionDate.toISOString().slice(0, 10),
        item.description,
        item.transactionType,
        item.status,
        item.amountCents.toString(),
        item.account.name,
        item.category?.name ?? '',
      ]),
    ];
    return rows.map((row) => row.map((value) => this.csvCell(value)).join(',')).join('\n');
  }

  async importJson(userId: string, dto: ImportJsonDto) {
    this.assertSize(dto);
    let imported = 0;
    for (const transaction of dto.transactions) {
      await this.transactions.create(userId, transaction);
      imported += 1;
    }
    return { imported };
  }

  async importCsv(userId: string, dto: ImportCsvDto) {
    this.assertSize(dto.csv);
    const delimiter = dto.delimiter?.slice(0, 1) || ',';
    const lines = dto.csv
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter(Boolean);
    if (lines.length < 2) throw new BadRequestException('CSV sem registros.');
    const header = this.parseCsvLine(lines[0]!, delimiter);
    const required = [
      'accountId',
      'description',
      'amountCents',
      'transactionType',
      'transactionDate',
      'status',
    ];
    if (!required.every((field) => header.includes(field))) {
      throw new BadRequestException(`Cabeçalhos obrigatórios: ${required.join(', ')}.`);
    }
    let imported = 0;
    for (const line of lines.slice(1)) {
      const values = this.parseCsvLine(line, delimiter);
      const row = Object.fromEntries(header.map((key, index) => [key, values[index]]));
      await this.transactions.create(userId, {
        accountId: row.accountId!,
        categoryId: row.categoryId || null,
        description: row.description!,
        amountCents: Number(row.amountCents),
        transactionType: row.transactionType as 'INCOME' | 'EXPENSE',
        transactionDate: row.transactionDate!,
        status: row.status as 'PENDING' | 'PAID' | 'CANCELED',
      });
      imported += 1;
    }
    return { imported };
  }

  async createBackup(userId: string) {
    const snapshot = await this.snapshot(userId);
    const json = JSON.stringify(
      snapshot,
      (_key, value) => (typeof value === 'bigint' ? value.toString() : value),
      2,
    );
    const checksum = createHash('sha256').update(json).digest('hex');
    const directory = resolve(config.backupDirectory);
    await mkdir(directory, { recursive: true });
    const filePath = resolve(directory, `${userId}-${Date.now()}.json`);
    this.assertInsideDirectory(directory, filePath);
    await writeFile(filePath, json, { encoding: 'utf8', flag: 'wx' });
    return this.prisma.backup.create({
      data: {
        userId,
        filePath,
        checksum,
        databaseVersion: '1',
        applicationVersion: '1.0.0',
        status: 'COMPLETED',
      },
    });
  }

  listBackups(userId: string) {
    return this.prisma.backup.findMany({
      where: { userId },
      select: { id: true, checksum: true, applicationVersion: true, status: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async restoreBackup(userId: string, backupId: string) {
    const backup = await this.prisma.backup.findFirst({
      where: { id: backupId, userId, status: 'COMPLETED' },
    });
    if (!backup) throw new NotFoundException('Backup não encontrado.');
    const directory = resolve(config.backupDirectory);
    this.assertInsideDirectory(directory, backup.filePath);
    const json = await readFile(backup.filePath, 'utf8');
    const checksum = createHash('sha256').update(json).digest('hex');
    if (checksum !== backup.checksum)
      throw new BadRequestException('O checksum do backup não confere.');
    const data = JSON.parse(json) as Awaited<ReturnType<DataPortabilityService['snapshot']>>;
    if (data.id !== userId) throw new BadRequestException('Backup pertence a outro usuário.');

    await this.prisma.$transaction(async (tx) => {
      await tx.transaction.deleteMany({ where: { userId } });
      await tx.transfer.deleteMany({ where: { userId } });
      await tx.budget.deleteMany({ where: { userId } });
      await tx.recurringTransaction.deleteMany({ where: { userId } });
      await tx.category.deleteMany({ where: { userId } });
      await tx.account.deleteMany({ where: { userId } });
      await tx.account.createMany({
        data: data.accounts.map((account: any) => ({
          ...account,
          userId,
          initialBalanceCents: BigInt(account.initialBalanceCents),
          currentBalanceCents: BigInt(account.currentBalanceCents),
        })),
      });
      await tx.category.createMany({
        data: data.categories.map((category: any) => ({ ...category, userId })),
      });
      await tx.recurringTransaction.createMany({
        data: data.recurringTransactions.map((item: any) => ({
          ...item,
          userId,
          amountCents: BigInt(item.amountCents),
        })),
      });
      await tx.transaction.createMany({
        data: data.transactions.map((item: any) => ({
          ...item,
          userId,
          amountCents: BigInt(item.amountCents),
        })),
      });
      await tx.transfer.createMany({
        data: data.transfers.map((item: any) => ({
          ...item,
          userId,
          amountCents: BigInt(item.amountCents),
        })),
      });
      await tx.budget.createMany({
        data: data.budgets.map((item: any) => ({
          ...item,
          userId,
          limitAmountCents: BigInt(item.limitAmountCents),
        })),
      });
      await tx.backup.update({ where: { id: backupId }, data: { status: 'RESTORED' } });
    });
    return { message: 'Backup restaurado e checksum validado.' };
  }

  private snapshot(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        currency: true,
        timezone: true,
        accounts: true,
        categories: true,
        transactions: true,
        transfers: true,
        budgets: true,
        recurringTransactions: true,
      },
    });
  }

  private assertSize(value: unknown) {
    const bytes = Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value));
    if (bytes > config.maxImportFileSizeMb * 1024 * 1024) {
      throw new BadRequestException(`Arquivo maior que ${config.maxImportFileSizeMb} MB.`);
    }
  }

  private assertInsideDirectory(directory: string, path: string) {
    const resolved = resolve(path);
    if (resolved !== directory && !resolved.startsWith(`${directory}${sep}`)) {
      throw new BadRequestException('Caminho de backup inválido.');
    }
  }

  private csvCell(value: unknown) {
    let text = '';
    if (typeof value === 'string') text = value;
    else if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean')
      text = value.toString();
    else if (typeof value === 'symbol') text = value.description ?? '';
    else if (value !== null && value !== undefined) text = JSON.stringify(value);
    return `"${text.replaceAll('"', '""')}"`;
  }

  private parseCsvLine(line: string, delimiter: string) {
    const values: string[] = [];
    let current = '';
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index]!;
      if (char === '"' && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else if (char === '"') quoted = !quoted;
      else if (char === delimiter && !quoted) {
        values.push(current.trim());
        current = '';
      } else current += char;
    }
    values.push(current.trim());
    return values;
  }
}
