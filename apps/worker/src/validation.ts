import { z } from 'zod';
const uuid = z.string().uuid('Identificador inválido.');
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/, 'Data inválida.')
  .transform((v) => v.slice(0, 10));
const money = z.number().int().min(1).max(9_000_000_000_000);
const nullableText = (max: number) => z.string().trim().max(max).nullable().optional();
export const passwordSchema = z.string().min(10).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/\d/);
export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((v) => v.toLowerCase()),
  password: passwordSchema,
});
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1),
});
export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  currency: z.enum(['BRL', 'USD', 'EUR']).optional(),
  timezone: z.string().max(64).optional(),
});
export const accountSchema = z.object({
  name: z.string().trim().min(2).max(100),
  type: z.enum(['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD', 'INVESTMENT']),
  initialBalanceCents: z.number().int().min(-9_000_000_000_000).max(9_000_000_000_000).default(0),
  currency: z.string().length(3).optional(),
  color: z.string().max(20).optional(),
  icon: z.string().max(50).optional(),
});
export const accountUpdateSchema = accountSchema
  .omit({ initialBalanceCents: true, currency: true })
  .partial()
  .extend({ isActive: z.boolean().optional() });
export const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  type: z.enum(['INCOME', 'EXPENSE']),
  parentCategoryId: uuid.optional(),
  color: z.string().max(20).optional(),
  icon: z.string().max(50).optional(),
});
export const categoryUpdateSchema = categorySchema
  .omit({ type: true, parentCategoryId: true })
  .partial()
  .extend({ isActive: z.boolean().optional() });
export const transactionSchema = z.object({
  accountId: uuid,
  categoryId: uuid.nullable().optional(),
  description: z.string().trim().min(2).max(160),
  amountCents: money,
  transactionType: z.enum(['INCOME', 'EXPENSE']),
  transactionDate: date,
  dueDate: date.nullable().optional(),
  paymentDate: date.nullable().optional(),
  status: z.enum(['PENDING', 'PAID', 'CANCELED']),
  paymentMethod: nullableText(50),
  notes: nullableText(1000),
  installmentTotal: z.number().int().min(1).max(360).optional(),
});
export const transactionUpdateSchema = transactionSchema
  .omit({ installmentTotal: true })
  .partial()
  .extend({ version: z.number().int().min(1) });
export const transferSchema = z.object({
  sourceAccountId: uuid,
  destinationAccountId: uuid,
  amountCents: money,
  transactionDate: date,
  description: z.string().trim().max(160).optional(),
  status: z.enum(['PENDING', 'COMPLETED', 'CANCELED']).default('COMPLETED'),
});
export const transferUpdateSchema = z.object({
  transactionDate: date.optional(),
  description: z.string().trim().max(160).optional(),
  version: z.number().int().min(1),
});
export const budgetSchema = z.object({
  categoryId: uuid,
  referenceMonth: z.number().int().min(1).max(12),
  referenceYear: z.number().int().min(2000).max(2200),
  limitAmountCents: money,
  alertPercentage: z.number().int().min(1).max(100).default(80),
});
export const budgetUpdateSchema = budgetSchema
  .pick({ limitAmountCents: true, alertPercentage: true })
  .partial();
export const recurringSchema = z.object({
  accountId: uuid,
  categoryId: uuid.optional(),
  description: z.string().trim().min(2).max(160),
  amountCents: money,
  transactionType: z.enum(['INCOME', 'EXPENSE']),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']),
  interval: z.number().int().min(1).max(365).default(1),
  startDate: date,
  endDate: date.optional(),
});
export const recurringUpdateSchema = z.object({
  description: z.string().trim().min(2).max(160).optional(),
  amountCents: money.optional(),
  isActive: z.boolean().optional(),
  endDate: date.nullable().optional(),
});
