const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { resolve } = require('node:path');

const mode = process.argv[2];
const rootEnvPath = resolve(__dirname, '../../../.env');
if (existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL não foi definida.');
}

const commands = {
  migrate: [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'],
  seed: [require.resolve('tsx/cli'), 'prisma/seed.ts'],
};

const args = commands[mode];
if (!args) {
  throw new Error('Use migrate ou seed.');
}

const result = spawnSync(process.execPath, args, {
  cwd: process.cwd(),
  env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  stdio: 'inherit',
});

if (result.error) {
  throw result.error;
}

process.exitCode = result.status ?? 1;
