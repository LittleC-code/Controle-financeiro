# API REST

Prefixo: `/api/v1`. Documentação interativa: `/api/docs`.

| Área           | Endpoints principais                                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação   | `POST /auth/register`, `/login`, `/logout`, `/refresh`, `/forgot-password`, `/reset-password`, `/change-password`, `/logout-all` |
| Usuário        | `GET/PATCH/DELETE /users/me`                                                                                                     |
| Contas         | `GET/POST /accounts`, `GET/PATCH/DELETE /accounts/:id`                                                                           |
| Categorias     | `GET/POST /categories`, `PATCH/DELETE /categories/:id`                                                                           |
| Lançamentos    | `GET/POST /transactions`, `GET/PATCH/DELETE /transactions/:id`, `POST /transactions/:id/restore`                                 |
| Transferências | `GET/POST /transfers`, `PATCH/DELETE /transfers/:id`                                                                             |
| Orçamentos     | `GET/POST /budgets`, `PATCH/DELETE /budgets/:id`                                                                                 |
| Recorrências   | `GET/POST /recurring-transactions`, `PATCH/DELETE /recurring-transactions/:id`, `POST /recurring-transactions/generate-due`      |
| Relatórios     | `GET /reports/summary`, `/categories`, `/evolution`, `/cash-flow`, `/budget-comparison`                                          |
| Portabilidade  | `GET /exports/csv`, `/exports/json`, `POST /imports/csv`, `/imports/json`                                                        |
| Backups        | `GET/POST /backups`, `POST /backups/:id/restore`                                                                                 |
| Pluggy         | `POST /connect-token`, `POST /webhooks/pluggy`                                                                                   |
| Saúde          | `GET /health`, `/health/database`                                                                                                |

Erros seguem `{ statusCode, message, requestId, timestamp, path }`. Criações de lançamento e transferência
aceitam `Idempotency-Key`. Valores monetários são números inteiros em centavos.

O webhook da Pluggy é público para sessões, mas exige `Authorization: Bearer
<PLUGGY_WEBHOOK_SECRET>`. Cadastre somente os eventos `item/created`, `item/updated` e `item/error`
apontando para a URL HTTPS pública `/api/v1/webhooks/pluggy`.
