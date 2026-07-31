import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function validate() {
  const [users, orphanAccounts, orphanTransactions] = await Promise.all([
    prisma.user.count(),
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM accounts a
      LEFT JOIN users u ON u.id = a.user_id WHERE u.id IS NULL
    `,
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM transactions t
      LEFT JOIN users u ON u.id = t.user_id
      LEFT JOIN accounts a ON a.id = t.account_id
      WHERE u.id IS NULL OR a.id IS NULL
    `,
  ]);

  if ((orphanAccounts[0]?.count ?? 0n) > 0n || (orphanTransactions[0]?.count ?? 0n) > 0n) {
    throw new Error('Foram encontrados registros órfãos no banco.');
  }
  console.log(JSON.stringify({ status: 'ok', users, orphanAccounts: 0, orphanTransactions: 0 }));
}

validate()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Falha de integridade.');
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
