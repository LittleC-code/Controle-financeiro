# Arquitetura

A Orbe é um monorepositório com dois processos independentes. O frontend React consome uma API REST
versionada (`/api/v1`) com cookies de sessão. A API NestJS concentra autorização, regras financeiras e
acesso ao PostgreSQL pelo Prisma. Não há acesso direto do navegador ao banco.

## Fluxo de uma alteração

1. O formulário valida formato e usabilidade com Zod.
2. A requisição leva o cookie `HttpOnly` e, nas criações financeiras, uma chave de idempotência.
3. A API valida origem, sessão e DTO, determina o usuário e executa a regra em transação.
4. O Prisma aplica filtros de propriedade (`userId`) e restrições relacionais.
5. O frontend invalida somente os caches de consulta afetados.

Os módulos de domínio são: autenticação, usuários, contas, categorias, transações, transferências,
recorrências, orçamentos, relatórios, portabilidade, backups e saúde. Tipos e validações reutilizáveis
ficam em `packages/`.
