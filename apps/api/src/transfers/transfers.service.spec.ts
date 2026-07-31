import { BadRequestException } from '@nestjs/common';
import { TransferStatus } from '@prisma/client';
import { TransfersService } from './transfers.service';

describe('TransfersService', () => {
  const tx = {
    transfer: { create: jest.fn() },
    account: { update: jest.fn() },
    idempotencyKey: { create: jest.fn() },
  };
  const prisma = {
    account: { count: jest.fn() },
    idempotencyKey: { findUnique: jest.fn() },
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
  };
  const service = new TransfersService(prisma as never);
  const input = {
    sourceAccountId: '11111111-1111-4111-8111-111111111111',
    destinationAccountId: '22222222-2222-4222-8222-222222222222',
    amountCents: 5000,
    transactionDate: '2026-07-31',
    status: TransferStatus.COMPLETED,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.account.count.mockResolvedValue(2);
    prisma.idempotencyKey.findUnique.mockResolvedValue(null);
    tx.transfer.create.mockResolvedValue({ ...input, id: 'transfer-id', amountCents: 5000n });
  });

  it('debita e credita as contas na mesma transação', async () => {
    await service.create('user-id', input);
    expect(tx.account.update).toHaveBeenNthCalledWith(1, {
      where: { id: input.sourceAccountId },
      data: { currentBalanceCents: { increment: -5000n } },
    });
    expect(tx.account.update).toHaveBeenNthCalledWith(2, {
      where: { id: input.destinationAccountId },
      data: { currentBalanceCents: { increment: 5000n } },
    });
  });

  it('impede transferência para a mesma conta', async () => {
    await expect(
      service.create('user-id', { ...input, destinationAccountId: input.sourceAccountId }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
