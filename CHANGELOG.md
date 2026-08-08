# Changelog

Todas as alterações relevantes deste projeto serão documentadas neste arquivo.

## [Unreleased]

### Adicionado

- Manual completo do fluxo funcional do site e da arquitetura Cloudflare, incluindo D1, R2, Queue, Pluggy, API, telas, limitações e operação.
- Regra obrigatória para atualizar fluxo, documentação especializada e changelog em toda alteração.
- `AGENTS.md`, política de evolução documental e checklist de pull request.
- Integração Pluggy com `clientUserId`, webhook por Connect Token, registro de `itemId` e isolamento por tenant.
- Migração D1 `0003_pluggy_tenant_scope.sql`, associando eventos e itens Pluggy ao usuário autenticado.
- Procedimento documentado para escolher entre a aplicação Pluggy de Desenvolvimento gratuita e a aplicação de Produção.
- Decisão documentada para uso pessoal: Meu Pluggy ou aprovação explícita da Pluggy para habilitar Produção na Orbe.
- Regra reforçada: o uso pessoal inicial do Meu Pluggy não reduz o isolamento multi-tenant das contas do site.
- Fluxo Meu Pluggy por `itemId`, API Key server-side, sincronização de contas/transações e vínculos externos por tenant.
- Migração D1 `0004_pluggy_data_links.sql` para impedir duplicação na reimportação de contas e lançamentos.

### Corrigido

- Cliente Pluggy do Cloudflare Worker substituído por `fetch` nativo, evitando APIs de Node incompatíveis e validando o Connect Token em produção.
- Tela de Contas ajustada para sincronizar o item importado e atualizar os caches de contas, lançamentos e relatórios.
- Vínculo Pluggy ajustado para permitir reassociação somente quando o tenant anterior estiver desativado.
- `pluggy_items` agora atualiza o proprietário no D1 quando a associação anterior pertence a um tenant desativado.
- Cliente de transações atualizado para o endpoint cursor-based `/v2/transactions` recomendado pela Pluggy.
- Sincronização de lançamentos otimizada com consulta única dos vínculos e gravação em lotes D1.

## [1.0.0] - 2026-07-31

### Adicionado

- Ambiente PNPM reproduzível com sete workspaces e lockfile congelado.
- Bancos Docker separados para desenvolvimento e testes, com healthchecks.
- Validação integral dos fluxos autenticados, financeiros, responsivos e de isolamento.

### Corrigido

- Builds Docker em redes com CA corporativa, sem desativar a verificação TLS.
- Migração e seed isolados por `TEST_DATABASE_URL`.
- Compatibilidade dos scripts de backup PostgreSQL com URLs do Prisma.

### Validado

- Backup e restauração por API e por `pg_dump`/`pg_restore`, ambos com checksum.
- Infraestrutura limpa, testes, cobertura, E2E, auditoria crítica e builds de produção.

## [0.1.0] - 2026-07-31

### Adicionado

- Estrutura inicial do monorepositório.
- Infraestrutura Docker para web, API e PostgreSQL.
- Base documental e registro verificável do ambiente.
- Autenticação segura e módulos financeiros completos.
- Frontend responsivo, PWA, relatórios, importação, exportação e backups.
- Testes unitários, integração, Playwright responsivo e regressão visual.
- Pipeline de qualidade e documentação operacional.
