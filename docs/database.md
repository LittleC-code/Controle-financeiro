# Banco de dados

PostgreSQL é a fonte de verdade. O schema Prisma contém usuários, sessões, tokens de recuperação, contas,
categorias, transações, transferências, orçamentos, recorrências, backups e chaves de idempotência.

Todas as tabelas financeiras carregam `user_id`, com índices compostos usados nas consultas. Exclusão lógica
é aplicada a usuários, contas, categorias, transações e transferências. Valores monetários usam `BIGINT` em
centavos. Restrições únicas impedem categoria duplicada, orçamento repetido no mesmo período e reutilização
de chave de idempotência.

A migração inicial está em `apps/api/prisma/migrations/20260731190000_init/migration.sql`. Migrações aplicadas
nunca devem ser editadas; correções usam uma nova migração.
