import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TransactionStatus, TransactionType } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateTransactionDto,
  TransactionQueryDto,
  UpdateTransactionDto,
} from './dto/transaction.dto';

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: TransactionQueryDto) {
    const where: Prisma.TransactionWhereInput = {
      userId,
      deletedAt: query.deleted ? { not: null } : null,
      accountId: query.accountId,
      categoryId: query.categoryId,
      transactionType: query.type,
      status: query.status,
      transactionDate:
        query.from || query.to
          ? {
              gte: query.from ? new Date(query.from) : undefined,
              lte: query.to ? new Date(query.to) : undefined,
            }
          : undefined,
      description: query.search ? { contains: query.search, mode: 'insensitive' } : undefined,
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,
        include: {
          account: { select: { id: true, name: true, color: true } },
          category: { select: { id: true, name: true, color: true } },
        },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.transaction.count({ where }),
    ]);
    return {
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async get(userId: string, id: string, includeDeleted = false) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId, deletedAt: includeDeleted ? undefined : null },
      include: { account: true, category: true },
    });
    if (!transaction) throw new NotFoundException('Lançamento não encontrado.');
    return transaction;
  }

  async create(userId: string, dto: CreateTransactionDto, idempotencyKey?: string) {
    await this.validateRelations(userId, dto.accountId, dto.categoryId, dto.transactionType);
    const requestHash = createHash('sha256').update(JSON.stringify(dto)).digest('hex');

    if (idempotencyKey) {
      const existing = await this.prisma.idempotencyKey.findUnique({
        where: { userId_key: { userId, key: idempotencyKey } },
      });
      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new ConflictException('A chave de idempotência já foi usada com outro conteúdo.');
        }
        return this.get(userId, existing.resourceId);
      }
    }

    const installmentTotal = dto.installmentTotal ?? 1;
    const groupId = installmentTotal > 1 ? randomUUID() : null;
    const records = await this.prisma.$transaction(async (tx) => {
      const created = [];
      for (let index = 0; index < installmentTotal; index += 1) {
        const transactionDate = this.addMonths(new Date(dto.transactionDate), index);
        const dueDate = dto.dueDate ? this.addMonths(new Date(dto.dueDate), index) : null;
        const record = await tx.transaction.create({
          data: {
            userId,
            accountId: dto.accountId,
            categoryId: dto.categoryId,
            description:
              installmentTotal > 1
                ? `${dto.description.trim()} (${index + 1}/${installmentTotal})`
                : dto.description.trim(),
            amountCents: BigInt(dto.amountCents),
            transactionType: dto.transactionType,
            transactionDate,
            dueDate,
            paymentDate: index === 0 && dto.paymentDate ? new Date(dto.paymentDate) : null,
            status: index === 0 ? dto.status : TransactionStatus.PENDING,
            paymentMethod: dto.paymentMethod,
            notes: dto.notes,
            installmentGroupId: groupId,
            installmentNumber: installmentTotal > 1 ? index + 1 : null,
            installmentTotal: installmentTotal > 1 ? installmentTotal : null,
          },
        });
        if (record.status === TransactionStatus.PAID) {
          await this.adjustBalance(
            tx,
            record.accountId,
            this.signedAmount(record.transactionType, record.amountCents),
          );
        }
        created.push(record);
      }
      if (idempotencyKey) {
        await tx.idempotencyKey.create({
          data: {
            userId,
            key: idempotencyKey,
            requestHash,
            resourceType: 'transaction',
            resourceId: created[0].id,
          },
        });
      }
      return created;
    });
    return installmentTotal > 1 ? { data: records, installmentGroupId: groupId } : records[0];
  }

  async update(userId: string, id: string, dto: UpdateTransactionDto) {
    const existing = await this.get(userId, id);
    const accountId = dto.accountId ?? existing.accountId;
    const categoryId = dto.categoryId === undefined ? existing.categoryId : dto.categoryId;
    const type = dto.transactionType ?? existing.transactionType;
    await this.validateRelations(userId, accountId, categoryId, type);

    return this.prisma.$transaction(async (tx) => {
      if (existing.status === TransactionStatus.PAID) {
        await this.adjustBalance(
          tx,
          existing.accountId,
          -this.signedAmount(existing.transactionType, existing.amountCents),
        );
      }
      const result = await tx.transaction.updateMany({
        where: { id, userId, version: dto.version, deletedAt: null },
        data: {
          accountId: dto.accountId,
          categoryId: dto.categoryId,
          description: dto.description?.trim(),
          amountCents: dto.amountCents === undefined ? undefined : BigInt(dto.amountCents),
          transactionType: dto.transactionType,
          transactionDate: dto.transactionDate ? new Date(dto.transactionDate) : undefined,
          dueDate:
            dto.dueDate === undefined ? undefined : dto.dueDate ? new Date(dto.dueDate) : null,
          paymentDate:
            dto.paymentDate === undefined
              ? undefined
              : dto.paymentDate
                ? new Date(dto.paymentDate)
                : null,
          status: dto.status,
          paymentMethod: dto.paymentMethod,
          notes: dto.notes,
          version: { increment: 1 },
        },
      });
      if (!result.count)
        throw new ConflictException(
          'O lançamento foi alterado em outro dispositivo. Atualize a tela.',
        );
      const updated = await tx.transaction.findUniqueOrThrow({ where: { id } });
      if (updated.status === TransactionStatus.PAID) {
        await this.adjustBalance(
          tx,
          updated.accountId,
          this.signedAmount(updated.transactionType, updated.amountCents),
        );
      }
      return updated;
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.get(userId, id);
    await this.prisma.$transaction(async (tx) => {
      if (existing.status === TransactionStatus.PAID) {
        await this.adjustBalance(
          tx,
          existing.accountId,
          -this.signedAmount(existing.transactionType, existing.amountCents),
        );
      }
      await tx.transaction.update({
        where: { id },
        data: { deletedAt: new Date(), version: { increment: 1 } },
      });
    });
    return { message: 'Lançamento movido para a lixeira.' };
  }

  async restore(userId: string, id: string) {
    const existing = await this.get(userId, id, true);
    if (!existing.deletedAt) throw new BadRequestException('O lançamento não está na lixeira.');
    await this.prisma.$transaction(async (tx) => {
      if (existing.status === TransactionStatus.PAID) {
        await this.adjustBalance(
          tx,
          existing.accountId,
          this.signedAmount(existing.transactionType, existing.amountCents),
        );
      }
      await tx.transaction.update({
        where: { id },
        data: { deletedAt: null, version: { increment: 1 } },
      });
    });
    return this.get(userId, id);
  }

  private async validateRelations(
    userId: string,
    accountId: string,
    categoryId: string | null | undefined,
    type: TransactionType,
  ) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId, deletedAt: null, isActive: true },
    });
    if (!account) throw new BadRequestException('Conta inválida.');
    if (categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: categoryId, userId, type, deletedAt: null },
      });
      if (!category)
        throw new BadRequestException('Categoria inválida para este tipo de lançamento.');
    }
  }

  private signedAmount(type: TransactionType, amount: bigint) {
    return type === TransactionType.INCOME ? amount : -amount;
  }

  private adjustBalance(tx: Prisma.TransactionClient, accountId: string, delta: bigint) {
    return tx.account.update({
      where: { id: accountId },
      data: { currentBalanceCents: { increment: delta } },
    });
  }

  private addMonths(date: Date, months: number) {
    const copy = new Date(date);
    const day = copy.getUTCDate();
    copy.setUTCDate(1);
    copy.setUTCMonth(copy.getUTCMonth() + months);
    const lastDay = new Date(
      Date.UTC(copy.getUTCFullYear(), copy.getUTCMonth() + 1, 0),
    ).getUTCDate();
    copy.setUTCDate(Math.min(day, lastDay));
    return copy;
  }
}
