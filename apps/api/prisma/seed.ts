import { PrismaClient, AccountType, TransactionType } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('O seed demonstrativo não pode ser executado em produção.');
  }

  const user = await prisma.user.upsert({
    where: { email: 'demo@orbe.finance' },
    update: {},
    create: {
      name: 'Marina Oliveira',
      email: 'demo@orbe.finance',
      passwordHash: await argon2.hash('OrbeDemo2026'),
    },
  });

  const account = await prisma.account.upsert({
    where: { id: '11111111-1111-4111-8111-111111111111' },
    update: {},
    create: {
      id: '11111111-1111-4111-8111-111111111111',
      userId: user.id,
      name: 'Conta principal',
      type: AccountType.CHECKING,
      initialBalanceCents: 250000,
      currentBalanceCents: 250000,
      color: '#6657d9',
      icon: 'landmark',
    },
  });

  for (const category of [
    { name: 'Salário', type: TransactionType.INCOME, color: '#1f9d72', icon: 'wallet' },
    { name: 'Alimentação', type: TransactionType.EXPENSE, color: '#ec795c', icon: 'utensils' },
    { name: 'Moradia', type: TransactionType.EXPENSE, color: '#6657d9', icon: 'house' },
    { name: 'Transporte', type: TransactionType.EXPENSE, color: '#2e83d2', icon: 'car' },
  ]) {
    await prisma.category.upsert({
      where: { userId_name_type: { userId: user.id, name: category.name, type: category.type } },
      update: {},
      create: { ...category, userId: user.id },
    });
  }

  console.log(`Seed concluído para ${user.email} na conta ${account.name}.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Falha no seed.');
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
