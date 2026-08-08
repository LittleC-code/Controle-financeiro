# Orbe — Controle Financeiro

Aplicação web responsiva de controle financeiro pessoal. A Orbe reúne contas, receitas, despesas,
transferências, parcelamentos, recorrências, orçamentos, relatórios e pontos de recuperação em uma
experiência única para desktop e celular.

## Arquitetura

- `apps/web`: React 19, TypeScript, Vite, React Router, TanStack Query, React Hook Form, Zod,
  Tailwind CSS, Recharts e PWA.
- `apps/api`: Node.js, NestJS, Prisma, PostgreSQL, sessão em cookie `HttpOnly`, Argon2 e OpenAPI.
- `apps/worker`: alternativa de produção no Cloudflare Workers com Hono, D1, Queue, R2 e os assets
  do frontend no mesmo domínio.
- `packages`: tipos, validações e configurações compartilhadas.
- `scripts`: backup, restauração, integridade do banco e health check.

Na implantação local tradicional, os dados ficam no PostgreSQL. Na implantação Cloudflare, o D1
guarda os dados financeiros, uma Queue processa webhooks da Pluggy e o R2 armazena backups privados
por usuário.
O navegador guarda apenas tema e preferência de ocultação de valores; o service worker não armazena
respostas da API.

## Requisitos

- Node.js 22 ou superior;
- npm 10 ou PNPM 10;
- Docker com Compose, ou PostgreSQL 17 instalado localmente.

## Início rápido

1. Copie `.env.example` para `.env` e substitua todos os segredos.
2. Inicie o PostgreSQL com `docker compose up -d database`.
3. Execute `npm install` (ou `pnpm install`).
4. Execute `npm run db:generate` e `npm run db:migrate`.
5. Opcionalmente, execute `npm run db:seed` para criar `demo@orbe.finance` / `OrbeDemo2026`.
6. Em dois terminais, execute `npm run dev:api` e `npm run dev:web`.
7. Acesse `http://localhost:5173`. A documentação da API fica em `http://localhost:3000/api/docs`.

Para iniciar todo o conjunto em contêineres, use `docker compose up -d`. O frontend fica em
`http://localhost:8080`.

Para executar ou publicar a variante Cloudflare, consulte
[implantação no Cloudflare](docs/cloudflare-deployment.md). O D1 começa vazio por decisão explícita;
o PostgreSQL e os backups atuais são preservados como opção de retorno durante os testes.

## Regra de manutenção

Toda alteração deve atualizar o fluxo documentado, os documentos especializados afetados e o
[CHANGELOG](CHANGELOG.md). Consulte a [regra de evolução e documentação](docs/change-management.md)
e o [manual completo do site e da arquitetura Cloudflare](docs/site-and-cloudflare-flow.md).

## Qualidade

```text
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run test:integration
npm run test:e2e
npm run build
```

Os testes de navegador usam viewports de 320×568, 390×844, 768×1024, 1366×768 e 1920×1080,
incluindo referências de regressão visual da autenticação.

## Segurança

- Senhas com Argon2id; nunca são retornadas ou registradas.
- Sessões opacas com hash SHA-256 no banco e cookie `HttpOnly`, `SameSite=Strict` e `Secure` em produção.
- Verificação global de origem, rate limiting, validação com lista permitida e Helmet.
- Toda consulta de domínio recebe o usuário da sessão; IDs de usuário enviados pelo cliente são ignorados.
- Valores monetários usam `BigInt` em centavos.
- Transferências, ajustes de saldo e restaurações usam transações de banco.
- Operações de criação sensíveis aceitam `Idempotency-Key`.

Consulte [segurança](docs/security.md), [arquitetura](docs/architecture.md) e
[implantação](docs/deployment.md) antes de publicar.

## Estado da validação

Lint, typecheck, testes unitários, teste de integração, testes responsivos e builds foram aprovados no
ambiente local. PostgreSQL real, Docker e os fluxos autenticados integrados também fazem parte da
validação descrita no [relatório final](docs/final-report.md).
