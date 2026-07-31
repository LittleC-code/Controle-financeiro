import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { config } from '../config/env';
import { SESSION_COOKIE } from '../common/guards/session-auth.guard';
import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async register(dto: RegisterDto, response: Response) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('Já existe uma conta com este e-mail.');

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash: await argon2.hash(dto.password, { type: argon2.argon2id }),
        categories: {
          create: [
            { name: 'Salário', type: 'INCOME', color: '#1f9d72', icon: 'wallet', isDefault: true },
            {
              name: 'Alimentação',
              type: 'EXPENSE',
              color: '#ec795c',
              icon: 'utensils',
              isDefault: true,
            },
            { name: 'Moradia', type: 'EXPENSE', color: '#6657d9', icon: 'house', isDefault: true },
            { name: 'Transporte', type: 'EXPENSE', color: '#2e83d2', icon: 'car', isDefault: true },
            {
              name: 'Saúde',
              type: 'EXPENSE',
              color: '#d95379',
              icon: 'heart-pulse',
              isDefault: true,
            },
          ],
        },
      },
    });
    await this.createSession(user.id, response);
    return this.safeUser(user);
  }

  async login(dto: LoginDto, response: Response) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (
      !user ||
      !user.isActive ||
      user.deletedAt ||
      !(await argon2.verify(user.passwordHash, dto.password))
    ) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }
    await this.createSession(user.id, response);
    return this.safeUser(user);
  }

  async logout(sessionId: string, response: Response) {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
    response.clearCookie(SESSION_COOKIE, { path: '/api/v1' });
    return { message: 'Sessão encerrada.' };
  }

  async logoutAll(userId: string, response: Response) {
    await this.prisma.session.deleteMany({ where: { userId } });
    response.clearCookie(SESSION_COOKIE, { path: '/api/v1' });
    return { message: 'Todas as sessões foram encerradas.' };
  }

  async refresh(sessionId: string, userId: string, response: Response) {
    await this.prisma.session.deleteMany({ where: { id: sessionId, userId } });
    await this.createSession(userId, response);
    return { message: 'Sessão renovada.' };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (user && user.isActive && !user.deletedAt) {
      const token = randomBytes(32).toString('hex');
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: this.hashToken(token + config.passwordResetSecret),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      if (config.nodeEnv !== 'production') {
        console.info(
          JSON.stringify({ level: 'info', event: 'password_reset_requested', userId: user.id }),
        );
      }
    }
    return { message: 'Se o e-mail estiver cadastrado, as instruções serão enviadas.' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token + config.passwordResetSecret);
    const reset = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!reset || reset.usedAt || reset.expiresAt <= new Date()) {
      throw new UnauthorizedException('Token inválido ou expirado.');
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: reset.userId },
        data: { passwordHash: await argon2.hash(dto.password, { type: argon2.argon2id }) },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: reset.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.session.deleteMany({ where: { userId: reset.userId } }),
    ]);
    return { message: 'Senha alterada. Entre novamente.' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await argon2.verify(user.passwordHash, dto.currentPassword))) {
      throw new UnauthorizedException('Senha atual incorreta.');
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await argon2.hash(dto.newPassword, { type: argon2.argon2id }) },
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);
    return { message: 'Senha atualizada. Entre novamente em seus dispositivos.' };
  }

  private async createSession(userId: string, response: Response) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    await this.prisma.session.create({
      data: { userId, tokenHash: this.hashToken(token), expiresAt },
    });
    response.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'strict',
      expires: expiresAt,
      path: '/api/v1',
    });
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private safeUser(user: {
    id: string;
    name: string;
    email: string;
    currency: string;
    timezone: string;
  }) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      currency: user.currency,
      timezone: user.timezone,
    };
  }
}
