# Relatório final — 31/07/2026

## Entrega

- Arquitetura: monorepositório React/Vite + NestJS/Prisma + PostgreSQL.
- Páginas: autenticação, dashboard, transações, nova/edição, contas, categorias, transferências,
  parcelamentos, recorrências, orçamentos, relatórios, importação, exportação, backups, configurações,
  perfil e lixeira.
- Banco: schema relacional completo, migração inicial SQL e bancos locais separados para
  desenvolvimento e testes.
- Autenticação: cadastro, login, logout, renovação, encerramento global, alteração e recuperação preparada.
- Segurança: Argon2id, sessão opaca, cookie seguro, origem, CORS, Helmet, rate limiting, isolamento por
  usuário, idempotência, versão otimista e operações financeiras transacionais.
- PWA: manifesto, ícones, instalação, atualização e fallback offline sem cache financeiro.
- Infraestrutura: Dockerfiles, Compose, Nginx, PostgreSQL persistente e pipeline GitHub Actions.
- Backup: backup por usuário, scripts de dump/restore, checksum e documentação de rollback.

## Ambiente instalado

- PNPM `10.15.0` via Corepack.
- Sete workspaces PNPM instalados com `pnpm-lock.yaml` congelado e builds nativos autorizados.
- Docker Desktop `4.84.0`, Engine `29.6.2` e Compose `v5.3.1`, com backend WSL 2.
- PostgreSQL CLI `17.10`, incluindo `pg_dump` e `pg_restore`, sem instalar outro servidor local.
- PostgreSQL `17-alpine` em `localhost:5432` e banco de teste isolado em `localhost:5433`.

## Validação executada

- `pnpm format:check`: aprovado.
- `pnpm lint`: aprovado.
- `pnpm typecheck`: aprovado.
- `pnpm test`: 16 testes aprovados (10 API e 6 web).
- `pnpm test:integration`: 2 testes aprovados.
- `pnpm test:e2e`: 10 testes aprovados nas viewports 320×568, 390×844, 768×1024,
  1366×768 e 1920×1080.
- `pnpm test:coverage`: aprovado; cobertura global de statements de 11,31% na API e 2,65% no
  frontend. Nos núcleos exercitados, transações atingiram 52,38%, transferências 48,88%, cliente HTTP
  97,72% e componentes compartilhados 58,73%.
- `pnpm build`: builds API e web aprovados.
- `docker compose down` seguido de `docker compose up -d --build`: ciclo limpo aprovado sem remover o
  volume persistente; API, web e dois bancos iniciados, com API e bancos saudáveis.
- Prisma: migração inicial e seed aplicados nos bancos de desenvolvimento e teste; os comandos de teste
  usam exclusivamente `TEST_DATABASE_URL`.
- Fluxo autenticado real: cadastro, contas, categorias, receita, despesa, três parcelas, recorrência,
  transferência, orçamento, relatórios, importação JSON, exportações CSV/JSON, exclusão/restauração
  lógica, idempotência e novo login aprovados.
- Sincronização: duas sessões simultâneas do mesmo usuário visualizaram as mesmas transações; uma despesa
  criada pela sessão móvel foi observada imediatamente pela sessão desktop.
- Segurança real: acesso cruzado entre usuários respondeu 404; sessão antiga respondeu 401 após troca
  de senha; sessão encerrada e acesso anônimo responderam 401.
- Backup da API: criação, listagem e restauração por checksum aprovadas contra PostgreSQL real.
- Backup físico: dump custom de 40.459 bytes, checksum SHA-256 e restauração com transação aprovados.
- Integridade pós-restauração: nenhuma conta órfã e nenhuma transação órfã.
- Auditoria: `npm audit --omit=dev --audit-level=critical` e auditoria PNPM de produção aprovadas sem
  vulnerabilidade crítica.
- Navegador: Chromium 151 automatizado. Outros navegadores físicos não foram testados.

## Limitações e pendências

- Recuperação de senha cria token, mas a entrega por e-mail depende de provedor externo.
- A cobertura global ainda é baixa e deve continuar sendo ampliada nas próximas versões.
- A auditoria registra avisos altos em ferramentas de desenvolvimento e no modo RSC do React Router;
  a aplicação é SPA e não usa RSC/SSR. Não há vulnerabilidade crítica reportada.
- Não houve deploy nem validação em dispositivo físico.
- A inspeção manual adicional pelo navegador integrado não ficou disponível; a interface foi validada
  pelo Chromium automatizado nas cinco viewports registradas.

## Problemas encontrados e correções

- A cadeia TLS local impedia downloads do npm. O host usa os certificados confiáveis do Windows e os
  builds Docker recebem a CA local como segredo temporário do BuildKit, sem desativar TLS nem incorporá-la
  às imagens ou ao Git.
- O manifesto declarava PNPM, mas não havia definição completa de workspaces nem lockfile PNPM. Os sete
  workspaces, a política de scripts nativos e o `pnpm-lock.yaml` foram configurados e validados.
- Os Dockerfiles entregavam ao npm apenas parte dos manifests do monorepositório. Todos os manifests de
  workspace passaram a ser copiados antes do `npm ci`, tornando os builds reprodutíveis pelo lockfile.
- O Compose aguardava um healthcheck de API inexistente. O healthcheck foi adicionado e o frontend agora
  sobe somente depois que a API responde com sucesso.
- O ambiente de contêiner aceitava a origem de desenvolvimento, mas não a origem do frontend publicado.
  `FRONTEND_URL` agora é sobrescrita para `http://localhost:8080` no Compose.
- Os scripts PostgreSQL recebiam `?schema=public`, parâmetro válido no Prisma e inválido no libpq. Os
  scripts agora removem apenas `schema` antes de chamar `pg_dump`/`pg_restore` e preservam outros parâmetros.
- Os atalhos de migração e seed de teste reutilizavam `DATABASE_URL`. Eles agora carregam `.env`, exigem
  `TEST_DATABASE_URL` e a repassam como `DATABASE_URL` somente ao subprocesso Prisma/seed.

## Backups, commits e tags

Um backup físico operacional foi criado em `backups/` com checksum ao lado; esses artefatos permanecem
ignorados pelo Git. Os backups por usuário também foram criados e restaurados pela API.

Commits existentes:

- `9095a64` — inicialização do monorepositório;
- `2e02c96` — backend e domínio financeiro;
- `a0f5b7f` — frontend responsivo e PWA;
- `27bdf84` — documentação e pipeline;
- `d9f6b9c` — relatório de encerramento anterior.

Tags: `baseline-v0.0.0`, `checkpoint-infrastructure`, `checkpoint-backend-architecture`,
`checkpoint-authentication`, `checkpoint-financial-domain`, `checkpoint-frontend-architecture`,
`checkpoint-financial-pages`, `checkpoint-dashboard-reports`, `checkpoint-pwa`, `checkpoint-responsive`,
`checkpoint-tests`, `checkpoint-ci`, `checkpoint-final-report`, `checkpoint-backup-restore`, `v0.1.0`
e `v1.0.0`.

Versão do código: `1.0.0`. Artefatos de build: `apps/web/dist` e `apps/api/dist`.

**O projeto foi validado integralmente.**
