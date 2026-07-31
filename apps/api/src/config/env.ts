const requiredInProduction = [
  'DATABASE_URL',
  'FRONTEND_URL',
  'SESSION_SECRET',
  'COOKIE_SECRET',
  'PASSWORD_RESET_SECRET',
] as const;

export interface AppConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  frontendUrl: string;
  sessionSecret: string;
  cookieSecret: string;
  passwordResetSecret: string;
  backupDirectory: string;
  maxImportFileSizeMb: number;
}

export function loadConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  if (nodeEnv === 'production') {
    const missing = requiredInProduction.filter((key) => !process.env[key]);
    if (missing.length) {
      throw new Error(`Variáveis obrigatórias ausentes: ${missing.join(', ')}`);
    }
  }

  return {
    nodeEnv,
    port: Number(process.env.PORT ?? 3000),
    databaseUrl:
      process.env.DATABASE_URL ??
      'postgresql://finance_user:finance_password@localhost:5432/finance_control?schema=public',
    frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
    sessionSecret: process.env.SESSION_SECRET ?? 'development-session-secret-change-me',
    cookieSecret: process.env.COOKIE_SECRET ?? 'development-cookie-secret-change-me',
    passwordResetSecret: process.env.PASSWORD_RESET_SECRET ?? 'development-reset-secret-change-me',
    backupDirectory: process.env.BACKUP_DIRECTORY ?? './backups',
    maxImportFileSizeMb: Number(process.env.MAX_IMPORT_FILE_SIZE_MB ?? 10),
  };
}

export const config = loadConfig();
