# Solução de problemas

- **API não inicia:** confira `DATABASE_URL`, segredos e se o PostgreSQL está saudável.
- **Erro de CORS/origem:** `FRONTEND_URL` deve corresponder exatamente à origem aberta no navegador.
- **Sessão não persiste:** em produção, confirme HTTPS; o cookie usa `Secure`.
- **Prisma não encontrado:** execute `npm run db:generate` após instalar dependências.
- **Migração falha:** não edite migrações aplicadas; preserve o erro e crie uma migração corretiva.
- **Playwright sem navegador:** execute `npx playwright install chromium`.
- **PNPM indisponível:** use npm workspaces ou habilite o Corepack com a cadeia de certificados corporativa.
- **Docker indisponível:** instale Docker Desktop e reinicie o terminal.
- **Backup não restaura:** confirme arquivo dentro de `backups/`, checksum correspondente e URL do banco alvo.
