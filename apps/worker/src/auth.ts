import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { z } from 'zod';
import { ApiError, bodyAs, hashPassword, nowIso, randomToken, sha256, verifyPassword } from './lib';
import type { AppEnv, UserRow } from './types';
import { loginSchema, passwordSchema, registerSchema, updateUserSchema } from './validation';

const COOKIE = 'orbe_session',
  SESSION_SECONDS = 7 * 24 * 60 * 60;
const safeUser = (u: Pick<UserRow, 'id' | 'name' | 'email' | 'currency' | 'timezone'>) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  currency: u.currency,
  timezone: u.timezone,
});
function clearCookie(c: Context<AppEnv>) {
  deleteCookie(c, COOKIE, { path: '/api/v1', secure: new URL(c.req.url).protocol === 'https:' });
}
async function createSession(c: Context<AppEnv>, userId: string) {
  const token = randomToken(),
    now = nowIso(),
    expires = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await c.env.DB.prepare(
    'INSERT INTO sessions (id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES (?,?,?,?,?,?)',
  )
    .bind(crypto.randomUUID(), userId, await sha256(token), expires, now, now)
    .run();
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    maxAge: SESSION_SECONDS,
    path: '/api/v1',
  });
}
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, COOKIE);
  if (!token) throw new ApiError(401, 'Sessão inválida ou expirada.', 'Unauthorized');
  const row = await c.env.DB.prepare(
    `SELECT s.id session_id,s.user_id FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND u.is_active=1 AND u.deleted_at IS NULL`,
  )
    .bind(await sha256(token), nowIso())
    .first<{ session_id: string; user_id: string }>();
  if (!row) {
    clearCookie(c);
    throw new ApiError(401, 'Sessão inválida ou expirada.', 'Unauthorized');
  }
  c.set('sessionId', row.session_id);
  c.set('userId', row.user_id);
  c.set('tenantId', row.user_id);
  await next();
});

export const authRoutes = new Hono<AppEnv>();
authRoutes.post('/register', async (c) => {
  const input = await bodyAs(c, registerSchema);
  if (
    await c.env.DB.prepare('SELECT id FROM users WHERE email=? COLLATE NOCASE')
      .bind(input.email)
      .first()
  )
    throw new ApiError(409, 'Já existe uma conta com este e-mail.', 'Conflict');
  const id = crypto.randomUUID(),
    now = nowIso();
  const defaults = [
    ['Salário', 'INCOME', '#1f9d72', 'wallet'],
    ['Alimentação', 'EXPENSE', '#ec795c', 'utensils'],
    ['Moradia', 'EXPENSE', '#6657d9', 'house'],
    ['Transporte', 'EXPENSE', '#2e83d2', 'car'],
    ['Saúde', 'EXPENSE', '#d95379', 'heart-pulse'],
  ];
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id,name,email,password_hash,currency,timezone,created_at,updated_at)
      VALUES (?,?,?,?,'BRL','America/Sao_Paulo',?,?)`,
    ).bind(id, input.name, input.email, await hashPassword(input.password), now, now),
    ...defaults.map(([name, type, color, icon]) =>
      c.env.DB.prepare(
        `INSERT INTO categories
      (id,user_id,name,type,color,icon,is_default,created_at,updated_at) VALUES (?,?,?,?,?,?,1,?,?)`,
      ).bind(crypto.randomUUID(), id, name, type, color, icon, now, now),
    ),
  ]);
  await createSession(c, id);
  return c.json(
    { id, name: input.name, email: input.email, currency: 'BRL', timezone: 'America/Sao_Paulo' },
    201,
  );
});
authRoutes.post('/login', async (c) => {
  const input = await bodyAs(c, loginSchema);
  const user = await c.env.DB.prepare(
    `SELECT id,name,email,password_hash,currency,timezone FROM users
    WHERE email=? COLLATE NOCASE AND is_active=1 AND deleted_at IS NULL`,
  )
    .bind(input.email)
    .first<UserRow>();
  if (!user || !(await verifyPassword(input.password, user.password_hash)))
    throw new ApiError(401, 'E-mail ou senha incorretos.', 'Unauthorized');
  await createSession(c, user.id);
  return c.json(safeUser(user));
});
authRoutes.post('/forgot-password', async (c) => {
  const input = await bodyAs(
    c,
    z.object({
      email: z
        .string()
        .email()
        .transform((v) => v.toLowerCase()),
    }),
  );
  const user = await c.env.DB.prepare(
    'SELECT id FROM users WHERE email=? COLLATE NOCASE AND is_active=1 AND deleted_at IS NULL',
  )
    .bind(input.email)
    .first<{ id: string }>();
  if (user && c.env.PASSWORD_RESET_SECRET) {
    const token = randomToken(),
      now = nowIso();
    await c.env.DB.prepare(
      'INSERT INTO password_reset_tokens (id,user_id,token_hash,expires_at,created_at) VALUES (?,?,?,?,?)',
    )
      .bind(
        crypto.randomUUID(),
        user.id,
        await sha256(token + c.env.PASSWORD_RESET_SECRET),
        new Date(Date.now() + 1_800_000).toISOString(),
        now,
      )
      .run();
    console.info(
      JSON.stringify({ level: 'info', event: 'password_reset_requested', userId: user.id }),
    );
  }
  return c.json({ message: 'Se o e-mail estiver cadastrado, as instruções serão enviadas.' });
});
authRoutes.post('/reset-password', async (c) => {
  if (!c.env.PASSWORD_RESET_SECRET)
    throw new ApiError(503, 'Recuperação de senha ainda não configurada.', 'Service Unavailable');
  const input = await bodyAs(c, z.object({ token: z.string().min(32), password: passwordSchema }));
  const reset = await c.env.DB.prepare(
    `SELECT id,user_id FROM password_reset_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>?`,
  )
    .bind(await sha256(input.token + c.env.PASSWORD_RESET_SECRET), nowIso())
    .first<{ id: string; user_id: string }>();
  if (!reset) throw new ApiError(401, 'Token inválido ou expirado.', 'Unauthorized');
  const now = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').bind(
      await hashPassword(input.password),
      now,
      reset.user_id,
    ),
    c.env.DB.prepare('UPDATE password_reset_tokens SET used_at=? WHERE id=?').bind(now, reset.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(reset.user_id),
  ]);
  clearCookie(c);
  return c.json({ message: 'Senha alterada. Entre novamente.' });
});
authRoutes.post('/logout', requireAuth, async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE id=? AND user_id=?')
    .bind(c.get('sessionId'), c.get('userId'))
    .run();
  clearCookie(c);
  return c.json({ message: 'Sessão encerrada.' });
});
authRoutes.post('/logout-all', requireAuth, async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(c.get('userId')).run();
  clearCookie(c);
  return c.json({ message: 'Todas as sessões foram encerradas.' });
});
authRoutes.post('/refresh', requireAuth, async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE id=? AND user_id=?')
    .bind(c.get('sessionId'), c.get('userId'))
    .run();
  await createSession(c, c.get('userId'));
  return c.json({ message: 'Sessão renovada.' });
});
authRoutes.post('/change-password', requireAuth, async (c) => {
  const input = await bodyAs(
    c,
    z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema }),
  );
  const user = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id=?')
    .bind(c.get('userId'))
    .first<{ password_hash: string }>();
  if (!user || !(await verifyPassword(input.currentPassword, user.password_hash)))
    throw new ApiError(401, 'Senha atual incorreta.', 'Unauthorized');
  const now = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').bind(
      await hashPassword(input.newPassword),
      now,
      c.get('userId'),
    ),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(c.get('userId')),
  ]);
  clearCookie(c);
  return c.json({ message: 'Senha atualizada. Entre novamente em seus dispositivos.' });
});

export const userRoutes = new Hono<AppEnv>();
userRoutes.get('/me', async (c) => {
  const user = await c.env.DB.prepare(
    'SELECT id,name,email,currency,timezone FROM users WHERE id=?',
  )
    .bind(c.get('userId'))
    .first<Pick<UserRow, 'id' | 'name' | 'email' | 'currency' | 'timezone'>>();
  if (!user) throw new ApiError(404, 'Usuário não encontrado.', 'Not Found');
  return c.json(safeUser(user));
});
userRoutes.patch('/me', async (c) => {
  const input = await bodyAs(c, updateUserSchema);
  const user = await c.env.DB.prepare(
    'SELECT id,name,email,currency,timezone FROM users WHERE id=?',
  )
    .bind(c.get('userId'))
    .first<Pick<UserRow, 'id' | 'name' | 'email' | 'currency' | 'timezone'>>();
  if (!user) throw new ApiError(404, 'Usuário não encontrado.', 'Not Found');
  await c.env.DB.prepare('UPDATE users SET name=?,currency=?,timezone=?,updated_at=? WHERE id=?')
    .bind(
      input.name ?? user.name,
      input.currency ?? user.currency,
      input.timezone ?? user.timezone,
      nowIso(),
      user.id,
    )
    .run();
  return c.json({ ...safeUser(user), ...input });
});
userRoutes.delete('/me', async (c) => {
  const now = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET is_active=0,deleted_at=?,updated_at=? WHERE id=?').bind(
      now,
      now,
      c.get('userId'),
    ),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(c.get('userId')),
  ]);
  clearCookie(c);
  return c.json({ message: 'Conta excluída.' });
});
