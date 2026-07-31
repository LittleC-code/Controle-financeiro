import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { RecurrenceFrequency } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateRecurringDto, UpdateRecurringDto } from './dto/recurring.dto';

@Injectable()
export class RecurringTransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.recurringTransaction.findMany({
      where: { userId },
      include: { account: true, category: true },
      orderBy: [{ isActive: 'desc' }, { nextGenerationDate: 'asc' }],
    });
  }

  async create(userId: string, dto: CreateRecurringDto) {
    const account = await this.prisma.account.findFirst({
      where: { id: dto.accountId, userId, deletedAt: null, isActive: true },
    });
    if (!account) throw new BadRequestException('Conta inválida.');
    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, userId, type: dto.transactionType, deletedAt: null },
      });
      if (!category) throw new BadRequestException('Categoria inválida.');
    }
    return this.prisma.recurringTransaction.create({
      data: {
        ...dto,
        userId,
        description: dto.description.trim(),
        amountCents: BigInt(dto.amountCents),
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        nextGenerationDate: new Date(dto.startDate),
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateRecurringDto) {
    await this.findOwned(userId, id);
    return this.prisma.recurringTransaction.update({
      where: { id },
      data: {
        description: dto.description?.trim(),
        amountCents: dto.amountCents === undefined ? undefined : BigInt(dto.amountCents),
        isActive: dto.isActive,
        endDate: dto.endDate === undefined ? undefined : dto.endDate ? new Date(dto.endDate) : null,
      },
    });
  }

  async remove(userId: string, id: string) {
    await this.findOwned(userId, id);
    await this.prisma.recurringTransaction.delete({ where: { id } });
    return { message: 'Recorrência excluída.' };
  }

  async generateDue(userId: string, until = new Date()) {
    const recurring = await this.prisma.recurringTransaction.findMany({
      where: { userId, isActive: true, nextGenerationDate: { lte: until } },
    });
    let generated = 0;
    await this.prisma.$transaction(async (tx) => {
      for (const item of recurring) {
        let next = item.nextGenerationDate;
        while (next <= until && (!item.endDate || next <= item.endDate)) {
          const exists = await tx.transaction.findFirst({
            where: { recurringTransactionId: item.id, transactionDate: next, deletedAt: null },
          });
          if (!exists) {
            await tx.transaction.create({
              data: {
                userId,
                accountId: item.accountId,
                categoryId: item.categoryId,
                description: item.description,
                amountCents: item.amountCents,
                transactionType: item.transactionType,
                transactionDate: next,
                dueDate: next,
                status: 'PENDING',
                recurringTransactionId: item.id,
              },
            });
            generated += 1;
          }
          next = this.nextDate(next, item.frequency, item.interval);
        }
        await tx.recurringTransaction.update({
          where: { id: item.id },
          data: { nextGenerationDate: next, isActive: item.endDate ? next <= item.endDate : true },
        });
      }
    });
    return { generated };
  }

  private async findOwned(userId: string, id: string) {
    const item = await this.prisma.recurringTransaction.findFirst({ where: { id, userId } });
    if (!item) throw new NotFoundException('Recorrência não encontrada.');
    return item;
  }

  private nextDate(date: Date, frequency: RecurrenceFrequency, interval: number) {
    const next = new Date(date);
    if (frequency === RecurrenceFrequency.DAILY) next.setUTCDate(next.getUTCDate() + interval);
    if (frequency === RecurrenceFrequency.WEEKLY) next.setUTCDate(next.getUTCDate() + 7 * interval);
    if (frequency === RecurrenceFrequency.MONTHLY) next.setUTCMonth(next.getUTCMonth() + interval);
    if (frequency === RecurrenceFrequency.YEARLY)
      next.setUTCFullYear(next.getUTCFullYear() + interval);
    return next;
  }
}
