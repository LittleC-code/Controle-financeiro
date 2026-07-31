import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TransferStatus } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateTransferDto, UpdateTransferDto } from './dto/transfer.dto';

@Injectable()
export class TransfersService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.transfer.findMany({
      where: { userId, deletedAt: null },
      include: { sourceAccount: true, destinationAccount: true },
      orderBy: { transactionDate: 'desc' },
    });
  }

  async create(userId: string, dto: CreateTransferDto, key?: string) {
    if (dto.sourceAccountId === dto.destinationAccountId) {
      throw new BadRequestException('As contas de origem e destino devem ser diferentes.');
    }
    const accounts = await this.prisma.account.count({
      where: {
        id: { in: [dto.sourceAccountId, dto.destinationAccountId] },
        userId,
        deletedAt: null,
        isActive: true,
      },
    });
    if (accounts !== 2) throw new BadRequestException('Conta de origem ou destino inválida.');

    const requestHash = createHash('sha256').update(JSON.stringify(dto)).digest('hex');
    if (key) {
      const existing = await this.prisma.idempotencyKey.findUnique({
        where: { userId_key: { userId, key } },
      });
      if (existing) {
        if (existing.requestHash !== requestHash)
          throw new ConflictException('Chave de idempotência reutilizada.');
        return this.prisma.transfer.findFirstOrThrow({
          where: { id: existing.resourceId, userId },
        });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.transfer.create({
        data: {
          userId,
          sourceAccountId: dto.sourceAccountId,
          destinationAccountId: dto.destinationAccountId,
          amountCents: BigInt(dto.amountCents),
          transactionDate: new Date(dto.transactionDate),
          description: dto.description?.trim(),
          status: dto.status ?? TransferStatus.COMPLETED,
        },
      });
      if (transfer.status === TransferStatus.COMPLETED) await this.applyBalance(tx, transfer, 1n);
      if (key) {
        await tx.idempotencyKey.create({
          data: { userId, key, requestHash, resourceType: 'transfer', resourceId: transfer.id },
        });
      }
      return transfer;
    });
  }

  async update(userId: string, id: string, dto: UpdateTransferDto) {
    const transfer = await this.findOwned(userId, id);
    const updated = await this.prisma.transfer.updateMany({
      where: { id, userId, version: dto.version, deletedAt: null },
      data: {
        transactionDate: dto.transactionDate ? new Date(dto.transactionDate) : undefined,
        description: dto.description?.trim(),
        version: { increment: 1 },
      },
    });
    if (!updated.count)
      throw new ConflictException('A transferência foi alterada em outro dispositivo.');
    return { ...transfer, ...dto, version: transfer.version + 1 };
  }

  async remove(userId: string, id: string) {
    const transfer = await this.findOwned(userId, id);
    await this.prisma.$transaction(async (tx) => {
      if (transfer.status === TransferStatus.COMPLETED) await this.applyBalance(tx, transfer, -1n);
      await tx.transfer.update({
        where: { id },
        data: { deletedAt: new Date(), status: TransferStatus.CANCELED },
      });
    });
    return { message: 'Transferência removida.' };
  }

  private async findOwned(userId: string, id: string) {
    const transfer = await this.prisma.transfer.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!transfer) throw new NotFoundException('Transferência não encontrada.');
    return transfer;
  }

  private async applyBalance(
    tx: Prisma.TransactionClient,
    transfer: { sourceAccountId: string; destinationAccountId: string; amountCents: bigint },
    direction: bigint,
  ) {
    await tx.account.update({
      where: { id: transfer.sourceAccountId },
      data: { currentBalanceCents: { increment: -transfer.amountCents * direction } },
    });
    await tx.account.update({
      where: { id: transfer.destinationAccountId },
      data: { currentBalanceCents: { increment: transfer.amountCents * direction } },
    });
  }
}
