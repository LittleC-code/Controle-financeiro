import { Injectable } from '@nestjs/common';
import { TransactionStatus, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string, month: number, year: number) {
    const { start, end } = this.monthRange(month, year);
    const [accounts, paid, pending, recentTransactions] = await Promise.all([
      this.prisma.account.aggregate({
        where: { userId, deletedAt: null, isActive: true },
        _sum: { currentBalanceCents: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['transactionType'],
        where: {
          userId,
          deletedAt: null,
          status: TransactionStatus.PAID,
          transactionDate: { gte: start, lte: end },
        },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['transactionType'],
        where: {
          userId,
          deletedAt: null,
          status: TransactionStatus.PENDING,
          dueDate: { gte: start, lte: end },
        },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.findMany({
        where: { userId, deletedAt: null },
        include: {
          account: { select: { id: true, name: true, color: true } },
          category: { select: { id: true, name: true, color: true } },
        },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        take: 6,
      }),
    ]);
    const incomeCents = this.sumType(paid, TransactionType.INCOME);
    const expenseCents = this.sumType(paid, TransactionType.EXPENSE);
    return {
      balanceCents: accounts._sum.currentBalanceCents ?? 0n,
      incomeCents,
      expenseCents,
      pendingIncomeCents: this.sumType(pending, TransactionType.INCOME),
      pendingExpenseCents: this.sumType(pending, TransactionType.EXPENSE),
      savingsRate:
        incomeCents > 0n ? Number(((incomeCents - expenseCents) * 10000n) / incomeCents) / 100 : 0,
      recentTransactions,
    };
  }

  async categories(userId: string, month: number, year: number) {
    const { start, end } = this.monthRange(month, year);
    const items = await this.prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        deletedAt: null,
        status: TransactionStatus.PAID,
        transactionType: TransactionType.EXPENSE,
        transactionDate: { gte: start, lte: end },
      },
      _sum: { amountCents: true },
      orderBy: { _sum: { amountCents: 'desc' } },
    });
    const categories = await this.prisma.category.findMany({
      where: {
        id: { in: items.flatMap((item) => (item.categoryId ? [item.categoryId] : [])) },
        userId,
      },
    });
    return items.map((item) => ({
      categoryId: item.categoryId,
      name: categories.find((category) => category.id === item.categoryId)?.name ?? 'Sem categoria',
      color: categories.find((category) => category.id === item.categoryId)?.color ?? '#8b8c96',
      amountCents: item._sum.amountCents ?? 0n,
    }));
  }

  async evolution(userId: string, months = 6) {
    const now = new Date();
    const result = [];
    for (let offset = months - 1; offset >= 0; offset -= 1) {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      const { start, end } = this.monthRange(date.getUTCMonth() + 1, date.getUTCFullYear());
      const grouped = await this.prisma.transaction.groupBy({
        by: ['transactionType'],
        where: {
          userId,
          deletedAt: null,
          status: 'PAID',
          transactionDate: { gte: start, lte: end },
        },
        _sum: { amountCents: true },
      });
      const incomeCents = this.sumType(grouped, TransactionType.INCOME);
      const expenseCents = this.sumType(grouped, TransactionType.EXPENSE);
      result.push({
        month: date.toISOString().slice(0, 7),
        incomeCents,
        expenseCents,
        resultCents: incomeCents - expenseCents,
      });
    }
    return result;
  }

  async cashFlow(userId: string, month: number, year: number) {
    const { start, end } = this.monthRange(month, year);
    const transactions = await this.prisma.transaction.findMany({
      where: { userId, deletedAt: null, transactionDate: { gte: start, lte: end } },
      orderBy: { transactionDate: 'asc' },
    });
    let realized = 0n;
    let projected = 0n;
    return transactions.map((item) => {
      const signed = item.transactionType === 'INCOME' ? item.amountCents : -item.amountCents;
      if (item.status === 'PAID') realized += signed;
      if (item.status !== 'CANCELED') projected += signed;
      return { date: item.transactionDate, realizedCents: realized, projectedCents: projected };
    });
  }

  budgetComparison(userId: string, month: number, year: number) {
    return this.prisma.budget.findMany({
      where: { userId, referenceMonth: month, referenceYear: year },
      include: { category: true },
      orderBy: { category: { name: 'asc' } },
    });
  }

  private monthRange(month: number, year: number) {
    return {
      start: new Date(Date.UTC(year, month - 1, 1)),
      end: new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)),
    };
  }

  private sumType(
    data: { transactionType: TransactionType; _sum: { amountCents: bigint | null } }[],
    type: TransactionType,
  ) {
    return data.find((item) => item.transactionType === type)?._sum.amountCents ?? 0n;
  }
}
