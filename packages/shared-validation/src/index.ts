import { z } from 'zod';

export const emailSchema = z.string().trim().email('Informe um e-mail válido.').max(254);

export const passwordSchema = z
  .string()
  .min(10, 'Use pelo menos 10 caracteres.')
  .max(128)
  .regex(/[a-z]/, 'Inclua uma letra minúscula.')
  .regex(/[A-Z]/, 'Inclua uma letra maiúscula.')
  .regex(/\d/, 'Inclua um número.');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe a senha.'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(100),
  email: emailSchema,
  password: passwordSchema,
});

export const moneyCentsSchema = z
  .number()
  .int('O valor deve estar em centavos inteiros.')
  .positive('O valor deve ser maior que zero.')
  .max(9_000_000_000_000);

export const transactionSchema = z.object({
  accountId: z.string().uuid(),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(2).max(160),
  amountCents: moneyCentsSchema,
  transactionType: z.enum(['INCOME', 'EXPENSE']),
  transactionDate: z.string().date(),
  dueDate: z.string().date().nullable().optional(),
  status: z.enum(['PENDING', 'PAID', 'CANCELED']),
  paymentMethod: z.string().trim().max(50).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  installmentTotal: z.number().int().min(1).max(360).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type TransactionInput = z.infer<typeof transactionSchema>;
