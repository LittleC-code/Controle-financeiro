# Changelog

Todas as alterações relevantes deste projeto serão documentadas neste arquivo.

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
