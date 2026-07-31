import { BadRequestException, ConflictException } from '@nestjs/common';
import { TransactionStatus, TransactionType } from '@prisma/client';
import { TransactionsService } from './transactions.service';

describe('TransactionsService', () => {
  const tx = {
    transaction: { create: jest.fn(), findUniqueOrThrow: jest.fn(), updateMany: jest.fn() },
    account: { update: jest.fn() },
    idempotencyKey: { create: jest.fn() },
  };
  const prisma = {
    account: { findFirst: jest.fn() },
    category: { findFirst: jest.fn() },
    idempotencyKey: { findUnique: jest.fn() },
    transaction: { findFirst: jest.fn() },
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
  };
  const service = new TransactionsService(prisma as never);
  const input = {
    accountId: '11111111-1111-4111-8111-111111111111',
    description: 'Mercado',
    amountCents: 12599,
    transactionType: TransactionType.EXPENSE,
    transactionDate: '2026-07-31',
    status: TransactionStatus.PAID,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.account.findFirst.mockResolvedValue({ id: input.accountId });
    prisma.idempotencyKey.findUnique.mockResolvedValue(null);
    tx.transaction.create.mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      accountId: input.accountId,
      amountCents: 12599n,
      transactionType: TransactionType.EXPENSE,
      status: TransactionStatus.PAID,
    });
  });

  it('ajusta o saldo e registra idempotência ao criar despesa realizada', async () => {
    await service.create('user-id', input, 'request-key');

    expect(tx.account.update).toHaveBeenCalledWith({
      where: { id: input.accountId },
      data: { currentBalanceCents: { increment: -12599n } },
    });
    expect(tx.idempotencyKey.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: 'user-id', key: 'request-key' }),
    });
  });

  it('rejeita conta que não pertence ao usuário', async () => {
    prisma.account.findFirst.mockResolvedValue(null);
    await expect(service.create('user-id', input)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejeita reutilização da chave com conteúdo diferente', async () => {
    prisma.idempotencyKey.findUnique.mockResolvedValue({ requestHash: 'outro-hash' });
    await expect(service.create('user-id', input, 'request-key')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
