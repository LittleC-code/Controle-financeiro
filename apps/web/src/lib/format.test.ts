import { describe, expect, it } from 'vitest';
import { formatMoney, moneyToCents } from './format';

describe('formatação monetária', () => {
  it('converte entrada brasileira para centavos inteiros', () => {
    expect(moneyToCents('R$ 1.500,50')).toBe(150050);
    expect(moneyToCents('125,99')).toBe(12599);
  });

  it('oculta valores sem expor o montante', () => {
    expect(formatMoney(999999, true)).toBe('R$ •••••');
  });
});
