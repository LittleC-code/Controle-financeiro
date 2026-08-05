import { describe, expect, it } from 'vitest';
import { addDate, hashPassword, sha256, timingSafeEqual, verifyPassword } from '../src/lib';
describe('criptografia do Worker', () => {
  it('gera e valida PBKDF2 sem armazenar a senha', async () => {
    const hash = await hashPassword('SenhaSegura123');
    expect(hash).toMatch(/^pbkdf2_sha256\$210000\$/);
    await expect(verifyPassword('SenhaSegura123', hash)).resolves.toBe(true);
    await expect(verifyPassword('SenhaErrada123', hash)).resolves.toBe(false);
  });
  it('compara e cria hashes', async () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
    expect(await sha256('orbe')).toBe(await sha256('orbe'));
  });
});
describe('recorrência', () => {
  it('avança datas em UTC', () => {
    expect(addDate('2026-08-05', 'DAILY', 2)).toBe('2026-08-07');
    expect(addDate('2026-08-05', 'MONTHLY', 1)).toBe('2026-09-05');
  });
});
