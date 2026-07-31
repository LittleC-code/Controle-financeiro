# Relatório final — 31/07/2026

## Entrega

- Arquitetura: monorepositório React/Vite + NestJS/Prisma + PostgreSQL.
- Páginas: autenticação, dashboard, transações, nova/edição, contas, categorias, transferências,
  parcelamentos, recorrências, orçamentos, relatórios, importação, exportação, backups, configurações,
  perfil e lixeira.
- Banco: schema relacional completo e migração inicial SQL.
- Autenticação: cadastro, login, logout, renovação, encerramento global, alteração e recuperação preparada.
- Segurança: Argon2id, sessão opaca, cookie seguro, origem, CORS, Helmet, rate limiting, isolamento por usuário,
  idempotência, versão otimista e operações financeiras transacionais.
- PWA: manifesto, ícones, instalação, atualização e fallback offline sem cache financeiro.
- Infraestrutura: Dockerfiles, Compose, Nginx, PostgreSQL persistente e pipeline GitHub Actions.
- Backup: backup por usuário, scripts de dump/restore, checksum e documentação de rollback.

## Validação executada

- `npm run format:check`: aprovado após formatação.
- `npm run lint`: aprovado.
- `npm run typecheck`: aprovado.
- `npm test`: 16 testes aprovados (10 API e 6 web).
- `npm run test:integration`: 2 testes aprovados.
- `npm run test:e2e`: 10 testes aprovados nas viewports 320×568, 390×844, 768×1024,
  1366×768 e 1920×1080.
- `npm run test:coverage`: aprovado; cobertura global de statements de 11,31% na API e 2,65% no
  frontend. Nos núcleos exercitados, transações atingiram 52,38%, transferências 48,88%, cliente HTTP
  97,72% e componentes compartilhados 58,73%.
- `npm run build`: builds API e web aprovados.
- Navegador: Chromium 151 automatizado. Outros navegadores físicos não foram testados.

## Limitações e pendências

- Docker não está instalado no host; PostgreSQL, Compose e migração em banco real não foram executados.
- Backup/restauração e isolamento completo entre dois usuários não foram validados contra banco real.
- Recuperação de senha cria token, mas a entrega por e-mail depende de provedor externo.
- A cobertura global ainda é baixa e precisa ser ampliada antes de uma versão 1.0.0.
- A auditoria registra avisos em ferramentas de desenvolvimento e um aviso de React Router aplicável a RSC;
  a aplicação não usa RSC/SSR. Não há vulnerabilidade crítica reportada.
- Não houve deploy nem validação em dispositivo físico.

## Problemas encontrados e correções

- A cadeia TLS local impediu inicialmente o download; a instalação foi repetida com o repositório de
  certificados confiáveis do Windows, sem desativar a validação TLS.
- O bundle visual inicial ultrapassava 500 KB; React, consultas e gráficos foram separados em chunks menores.
- O navegador Playwright não estava instalado; o Chromium de teste foi instalado e a regressão passou.
- O Docker e o PNPM não estão disponíveis, condição registrada em `docs/environment.md`.

## Backups, commits e tags

Nenhum backup operacional foi criado porque não há banco PostgreSQL em execução. Foram entregues scripts de
backup/restauração e backup por usuário na API, ainda pendentes de validação real.

Commits:

- `9095a64` — inicialização do monorepositório;
- `2e02c96` — backend e domínio financeiro;
- `a0f5b7f` — frontend responsivo e PWA;
- `27bdf84` — documentação e pipeline.

Tags: `baseline-v0.0.0`, `checkpoint-infrastructure`, `checkpoint-backend-architecture`,
`checkpoint-authentication`, `checkpoint-financial-domain`, `checkpoint-frontend-architecture`,
`checkpoint-financial-pages`, `checkpoint-dashboard-reports`, `checkpoint-pwa`, `checkpoint-responsive`,
`checkpoint-tests`, `checkpoint-ci` e `v0.1.0`. A tag `v1.0.0` não foi criada porque a validação integral está
pendente.

Versão do código: `0.1.0`. Artefatos de build: `apps/web/dist` e `apps/api/dist`.

**O projeto não foi validado integralmente.**
