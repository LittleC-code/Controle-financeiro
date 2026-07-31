import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateAccountDto, UpdateAccountDto } from './dto/account.dto';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.account.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  }

  async get(userId: string, id: string) {
    const account = await this.prisma.account.findFirst({ where: { id, userId, deletedAt: null } });
    if (!account) throw new NotFoundException('Conta não encontrada.');
    return account;
  }

  create(userId: string, dto: CreateAccountDto) {
    return this.prisma.account.create({
      data: {
        userId,
        name: dto.name.trim(),
        type: dto.type,
        currency: dto.currency ?? 'BRL',
        initialBalanceCents: BigInt(dto.initialBalanceCents),
        currentBalanceCents: BigInt(dto.initialBalanceCents),
        color: dto.color,
        icon: dto.icon,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateAccountDto) {
    await this.get(userId, id);
    return this.prisma.account.update({
      where: { id },
      data: { ...dto, name: dto.name?.trim() },
    });
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id);
    await this.prisma.account.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { message: 'Conta movida para a lixeira.' };
  }
}
