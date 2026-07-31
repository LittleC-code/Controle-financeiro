import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateBudgetDto, UpdateBudgetDto } from './dto/budget.dto';

@Injectable()
export class BudgetsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, month?: number, year?: number) {
    const budgets = await this.prisma.budget.findMany({
      where: { userId, referenceMonth: month, referenceYear: year },
      include: { category: true },
      orderBy: { category: { name: 'asc' } },
    });
    return Promise.all(
      budgets.map(async (budget) => {
        const start = new Date(Date.UTC(budget.referenceYear, budget.referenceMonth - 1, 1));
        const end = new Date(Date.UTC(budget.referenceYear, budget.referenceMonth, 0));
        const aggregate = await this.prisma.transaction.aggregate({
          where: {
            userId,
            categoryId: budget.categoryId,
            transactionType: 'EXPENSE',
            status: 'PAID',
            deletedAt: null,
            transactionDate: { gte: start, lte: end },
          },
          _sum: { amountCents: true },
        });
        const spentCents = aggregate._sum.amountCents ?? 0n;
        return {
          ...budget,
          spentCents,
          percentage: Number((spentCents * 10000n) / budget.limitAmountCents) / 100,
        };
      }),
    );
  }

  async create(userId: string, dto: CreateBudgetDto) {
    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, userId, type: 'EXPENSE', deletedAt: null },
    });
    if (!category) throw new BadRequestException('Categoria de despesa inválida.');
    return this.prisma.budget.create({
      data: { ...dto, userId, limitAmountCents: BigInt(dto.limitAmountCents) },
      include: { category: true },
    });
  }

  async update(userId: string, id: string, dto: UpdateBudgetDto) {
    await this.findOwned(userId, id);
    return this.prisma.budget.update({
      where: { id },
      data: {
        limitAmountCents:
          dto.limitAmountCents === undefined ? undefined : BigInt(dto.limitAmountCents),
        alertPercentage: dto.alertPercentage,
      },
    });
  }

  async remove(userId: string, id: string) {
    await this.findOwned(userId, id);
    await this.prisma.budget.delete({ where: { id } });
    return { message: 'Orçamento excluído.' };
  }

  private async findOwned(userId: string, id: string) {
    const budget = await this.prisma.budget.findFirst({ where: { id, userId } });
    if (!budget) throw new NotFoundException('Orçamento não encontrado.');
    return budget;
  }
}
