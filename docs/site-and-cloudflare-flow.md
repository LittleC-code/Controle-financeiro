# Orbe — funcionalidades, fluxo do site e arquitetura Cloudflare

Este documento descreve o comportamento atual da Orbe, desde a entrada do usuário no navegador até a gravação dos dados no D1, a criação de objetos no R2 e o processamento assíncrono da Pluggy.

Ele é a referência de homologação e manutenção da implantação Cloudflare. A implementação principal está em `apps/web` e `apps/worker`. Existe também uma execução alternativa local com NestJS, Prisma e PostgreSQL em `apps/api`.

## 1. Visão geral

A Orbe é um controle financeiro pessoal com:

- autenticação por sessão em cookie `HttpOnly`;
- contas financeiras e saldos consolidados;
- receitas, despesas, transferências e parcelamentos;
- categorias padrão e personalizadas;
- lançamentos recorrentes;
- orçamentos mensais por categoria;
- dashboard e relatórios;
- importação e exportação de dados;
- backup privado por usuário no R2;
- integração Open Finance/Pluggy;
- interface responsiva com suporte a PWA, tema escuro e ocultação visual de valores.

Na produção, frontend e API compartilham a mesma origem:

```text
Navegador
   │
   ▼
https://useorbe.quaerolab.com.br
   │
   ├── arquivos estáticos ──► Worker Assets (bundle React/PWA)
   │
   └── /api/v1/* ───────────► Cloudflare Worker + Hono
                                  │
                                  ├── D1: dados relacionais e sessões
                                  ├── R2: arquivos JSON de backup
                                  ├── Queue: eventos Pluggy
                                  └── Pluggy: conexão Open Finance
```

Bindings atuais do Worker, definidos em [wrangler.jsonc](../apps/worker/wrangler.jsonc):

| Binding         | Recurso                    | Uso                                                                |
| --------------- | -------------------------- | ------------------------------------------------------------------ |
| `DB`            | D1 `orbe-finance`          | usuários, sessões, dados financeiros, metadados de backup e Pluggy |
| `BACKUPS`       | R2 `orbefinance`           | conteúdo JSON privado dos backups                                  |
| `PLUGGY_EVENTS` | Queue `orbe-pluggy-events` | processamento assíncrono de webhooks                               |
| `ASSETS`        | Workers Assets             | frontend React compilado                                           |

O endereço `https://orbe-finance.coutinhovinicius493.workers.dev` também existe como endpoint do Worker, mas o domínio utilizado pelo site é `https://useorbe.quaerolab.com.br`.

## 2. Fluxo completo do usuário

1. O navegador carrega o bundle React pelo Worker Assets.
2. O React inicializa React Query, Router, preferências locais e `AuthProvider`.
3. O `AuthProvider` chama `GET /api/v1/users/me` com `credentials: include`.
4. Se houver uma sessão válida, o usuário entra na área protegida. Caso contrário, qualquer rota protegida redireciona para `/login`.
5. O usuário cria ou acessa a conta, cadastra pelo menos uma conta financeira e começa a registrar lançamentos.
6. Cada mutação envia JSON para o Worker, que valida origem, sessão, corpo e propriedade do recurso antes de gravar no D1.
7. Triggers do D1 atualizam os saldos das contas quando entram ou saem lançamentos realizados ou transferências concluídas.
8. O frontend invalida os caches React Query relacionados e refaz as consultas necessárias.
9. Dashboard e relatórios leem o estado consolidado do D1 e calculam indicadores do período.
10. Ao criar um backup, o Worker serializa os dados do usuário, grava o arquivo no R2 e registra o metadado no D1.
11. Ao restaurar, o Worker lê o metadado no D1, recupera o objeto do R2, valida o SHA-256 e reconstrói os dados financeiros em lote no D1.
12. Ao conectar um banco, a Pluggy fornece o widget no navegador; o item aprovado é associado ao tenant autenticado, e eventos posteriores entram pela webhook, passam pela Queue e atualizam o registro da instituição no D1.

## 3. Navegação e telas

### Rotas públicas

| Rota               | Tela        | Comportamento                                                                |
| ------------------ | ----------- | ---------------------------------------------------------------------------- |
| `/login`           | Login       | autentica e retorna para a rota originalmente solicitada ou para o dashboard |
| `/cadastro`        | Cadastro    | cria usuário, sessão e categorias padrão                                     |
| `/recuperar-senha` | Recuperação | solicita o início do fluxo de redefinição                                    |

### Rotas protegidas

Todas as rotas abaixo passam pelo `ProtectedRoute`. Sem sessão, o usuário volta para `/login`.

| Rota               | Funcionalidade                                                                           | Principais dados usados                 |
| ------------------ | ---------------------------------------------------------------------------------------- | --------------------------------------- |
| `/dashboard`       | visão geral do mês, saldo, receitas, despesas, evolução, gastos por categoria e recentes | relatórios e transações                 |
| `/transacoes`      | lista paginada, busca, filtros, edição e exclusão lógica                                 | transações, contas e categorias         |
| `/transacoes/nova` | criação de receita ou despesa                                                            | contas, categorias e transações         |
| `/transacoes/:id`  | edição de um lançamento existente                                                        | transação por ID                        |
| `/contas`          | contas correntes, poupança, dinheiro, cartão e investimentos                             | contas e Open Finance                   |
| `/categorias`      | categorias de receita/despesa                                                            | categorias                              |
| `/transferencias`  | movimentação entre duas contas                                                           | contas e transferências                 |
| `/parcelamentos`   | filtro de lançamentos parcelados                                                         | transações com grupo de parcelas        |
| `/recorrencias`    | lançamentos repetitivos e geração de pendências                                          | recorrências e transações               |
| `/orcamentos`      | limites mensais por categoria                                                            | orçamentos, categorias e despesas pagas |
| `/relatorios`      | evolução de 12 meses e maiores gastos do mês                                             | relatórios                              |
| `/importar`        | importação de CSV ou JSON                                                                | importações e transações                |
| `/exportar`        | download de CSV ou JSON                                                                  | exportações                             |
| `/backups`         | criação, histórico e restauração de backups                                              | D1 + R2                                 |
| `/configuracoes`   | tema, privacidade visual, sincronização e PWA                                            | `localStorage`                          |
| `/perfil`          | nome, moeda, fuso e alteração de senha                                                   | usuário e autenticação                  |
| `/lixeira`         | recuperação de lançamentos excluídos                                                     | transações com `deleted_at`             |

### Shell da aplicação

O layout autenticado oferece:

- menu lateral desktop e menu inferior mobile;
- botão global `Novo lançamento`;
- indicador visual de conexão baseado em `navigator.onLine`;
- alternância entre valores visíveis e ocultos;
- alternância entre tema claro e escuro;
- menu do perfil com acesso ao perfil e logout;
- instalação como PWA pelo navegador.

As preferências visuais são locais ao dispositivo:

- `orbe:hidden-values` controla a ocultação de valores;
- `orbe:theme` controla `light` ou `dark`.

Elas não são gravadas no D1 e não são sincronizadas entre dispositivos.

## 4. Funcionalidades de negócio

### 4.1 Dashboard

O dashboard consulta:

- `GET /reports/summary?month=&year=`;
- `GET /reports/evolution?months=6`;
- `GET /reports/categories?month=&year=`.

Exibe:

- saldo total das contas ativas;
- receitas pagas no mês e receitas pendentes;
- despesas pagas no mês e despesas pendentes;
- resultado do mês e percentual da renda preservada;
- evolução de entradas e saídas dos últimos seis meses;
- distribuição das despesas pagas por categoria;
- seis movimentações recentes;
- atalhos para pendências e orçamentos.

O saldo consolidado vem da soma de `accounts.current_balance_cents`. O resultado mensal é `receitas pagas - despesas pagas`; lançamentos pendentes aparecem separadamente e não entram no saldo realizado.

### 4.2 Contas

Tipos aceitos:

- conta corrente (`CHECKING`);
- poupança (`SAVINGS`);
- dinheiro (`CASH`);
- cartão de crédito (`CREDIT_CARD`);
- investimento (`INVESTMENT`).

Ao criar uma conta, o saldo inicial é convertido para centavos e gravado tanto como `initial_balance_cents` quanto como `current_balance_cents`. A tela mostra o saldo de cada conta, o saldo consolidado e o estado ativa/inativa.

Exclusão de conta é lógica: o registro recebe `is_active=0` e `deleted_at`, em vez de ser apagado fisicamente.

### 4.3 Categorias

Cada categoria pertence a um usuário e é do tipo `INCOME` ou `EXPENSE`. Pode ter nome, cor, ícone e categoria pai. O cadastro inicial cria:

- Salário;
- Alimentação;
- Moradia;
- Transporte;
- Saúde.

Categorias padrão não podem ser excluídas. Categorias personalizadas podem ser excluídas logicamente. O backend impede usar uma categoria de receita em uma despesa ou vice-versa.

### 4.4 Transações

Um lançamento contém:

- descrição;
- valor inteiro em centavos;
- tipo: receita ou despesa;
- conta;
- categoria opcional compatível com o tipo;
- data do lançamento;
- vencimento opcional;
- status: `PENDING`, `PAID` ou `CANCELED`;
- forma de pagamento;
- observações;
- dados de parcelamento.

A lista permite:

- busca por descrição;
- filtro por tipo;
- filtro por status;
- paginação de 25 itens na interface, com limite máximo de 100 no backend;
- edição;
- exclusão lógica;
- restauração pela Lixeira.

Quando o status é `PAID`, a interface envia a data do lançamento como `paymentDate`. A trigger de saldo considera apenas registros pagos e não excluídos.

### 4.5 Parcelamentos

Na criação de uma transação, `installmentTotal` pode variar de 1 a 360. Para um total maior que 1, o Worker:

1. cria um `installment_group_id`;
2. cria todos os registros de uma vez;
3. incrementa a data em meses para cada parcela;
4. identifica cada registro com `installment_number` e `installment_total`;
5. mantém a primeira parcela com o status informado e as demais como `PENDING`.

A rota `/parcelamentos` filtra os lançamentos que pertencem a um grupo de parcelas. A edição não cria novas parcelas; ela altera um lançamento individual.

### 4.6 Transferências

Uma transferência exige duas contas ativas e diferentes. O formulário informa origem, destino, valor, data e descrição.

No fluxo atual da interface, a transferência é criada como `COMPLETED`. O D1 executa a operação em lote e as triggers:

- subtraem o valor da conta de origem;
- adicionam o valor na conta de destino.

A chave `Idempotency-Key` evita duplicação por repetição de envio. A edição usa `version` para detectar alteração concorrente e a exclusão lógica marca a transferência como cancelada.

### 4.7 Recorrências

Uma recorrência guarda conta, categoria, descrição, valor, tipo, frequência e data inicial. Frequências aceitas: diária, semanal, mensal e anual. A interface cria intervalo `1` por padrão; a API aceita intervalos de 1 a 365.

O botão `Gerar pendentes` chama `POST /recurring-transactions/generate-due`. O Worker procura recorrências ativas cuja `next_generation_date` já chegou, cria os lançamentos `PENDING` ausentes e avança a próxima data. A restrição única `(recurring_transaction_id, transaction_date)` e `INSERT OR IGNORE` tornam a geração segura contra repetição.

É possível pausar/reativar e excluir uma recorrência. O vencimento final, quando configurado, desativa a recorrência após a última ocorrência.

### 4.8 Orçamentos

O orçamento é mensal e pertence a uma categoria de despesa. O cadastro informa:

- categoria;
- mês e ano atuais;
- limite em centavos;
- percentual de alerta, padrão `80%`.

O backend calcula `spentCents` somando despesas `PAID` da categoria no mês de referência. A tela mostra limite, gasto, percentual utilizado, saldo disponível e alerta visual quando o percentual atingiu o limite configurado.

Existe uma restrição única por usuário, categoria, mês e ano, evitando dois orçamentos iguais para o mesmo período.

### 4.9 Relatórios

Relatórios disponíveis:

- resumo mensal;
- evolução de receitas, despesas e resultado por até 60 meses;
- gastos pagos agrupados por categoria;
- fluxo de caixa com realizado e projetado;
- comparação de orçamento.

A tela atual usa a evolução de 12 meses e o ranking de despesas pagas do mês atual. Também oferece exportação CSV.

### 4.10 Importação e exportação

Exportação autenticada:

- `GET /exports/csv`: linhas de lançamentos com data, descrição, tipo, status, valor, conta e categoria;
- `GET /exports/json`: snapshot JSON com usuário, contas, categorias, transações, transferências, orçamentos e recorrências.

Importação autenticada:

- `POST /imports/json`: recebe `{ "transactions": [...] }`;
- `POST /imports/csv`: recebe `{ "csv": "...", "delimiter": "," }`.

O CSV de importação exige os cabeçalhos `accountId`, `description`, `amountCents`, `transactionType`, `transactionDate` e `status`. O importador valida contas, categorias e tipos antes da gravação e aceita no máximo 10.000 lançamentos e 10 MB.

O CSV exportado é voltado para leitura e relatório; ele usa nomes de conta/categoria e não é diretamente o mesmo formato do CSV de importação, que exige IDs.

### 4.11 Backups

O backup de usuário é diferente do backup operacional do PostgreSQL local. Na implantação Cloudflare, o backup da interface usa D1 + R2 e funciona assim:

```text
POST /backups
   │
   ├── lê dados do usuário no D1
   ├── serializa JSON
   ├── calcula SHA-256
   ├── grava objeto no R2
   ├── grava metadado na tabela backups do D1
   └── retorna id, checksum e status COMPLETED
```

O snapshot contém dados do próprio usuário, contas, categorias, transações, transferências, orçamentos e recorrências. Credenciais, sessões e tokens de recuperação não são colocados no arquivo.

O objeto usa a chave:

```text
{userId}/{createdAt-com-dois-pontos-substituídos}-{backupId}.json
```

O R2 recebe `Content-Type: application/json` e metadados `checksum`, `userId` e `schemaVersion`.

O D1 guarda apenas o catálogo do backup:

- `id`;
- `user_id`;
- `object_key`;
- `checksum`;
- versões do banco e da aplicação;
- status `PENDING`, `COMPLETED`, `FAILED` ou `RESTORED`;
- data de criação.

Na restauração:

1. o ID é procurado no D1 com filtro pelo usuário da sessão;
2. o objeto é recuperado do R2 pelo `object_key`;
3. o SHA-256 do conteúdo é recalculado;
4. o ID do usuário dentro do JSON é comparado com a sessão;
5. transações, transferências, orçamentos, recorrências, categorias e contas atuais são removidos e recriados em uma operação D1 em lote;
6. o backup recebe status `RESTORED`.

Se a gravação do metadado D1 falhar depois do upload, o Worker remove o objeto R2 para não deixar arquivo órfão.

O R2 não é público, não é acessado pelo navegador e não contém a regra de negócio. O navegador só conhece as rotas do Worker. Atualmente não há rotina automática de retenção, exclusão individual de backups ou backup agendado; a criação é manual pela tela `/backups`.

### 4.12 Lixeira

Transações excluídas recebem `deleted_at` e deixam de aparecer nas consultas normais. A tela `/lixeira` usa `GET /transactions?deleted=1` e permite `POST /transactions/:id/restore`.

Contas, categorias e transferências também usam exclusão lógica ou status inativo, mas a interface atual de Lixeira é dedicada a lançamentos.

### 4.13 Perfil e configurações

Perfil:

- altera nome;
- altera moeda entre BRL, USD e EUR;
- altera fuso horário;
- não permite alterar e-mail na interface atual;
- altera senha, encerrando todas as sessões.

Configurações locais:

- tema claro/escuro;
- ocultação visual de valores;
- indicação de sincronização;
- orientação para instalar o PWA.

## 5. Autenticação e segurança

### Sessão normal

1. Cadastro ou login envia e-mail e senha para o Worker.
2. O Worker valida o corpo com Zod e procura o usuário no D1.
3. A senha é derivada/verificada no Worker com PBKDF2-SHA-256, 100.000 iterações e salt aleatório.
4. A sessão recebe um token aleatório; somente o hash SHA-256 do token é salvo em `sessions`.
5. O navegador recebe o cookie `orbe_session` com `HttpOnly`, `Secure` em HTTPS, `SameSite=Strict`, caminho `/api/v1` e duração de sete dias.
6. Cada rota protegida calcula o hash do cookie e valida existência, expiração e usuário ativo.

O frontend nunca lê o cookie. Todas as chamadas usam `credentials: include`.

### Proteções de requisição

O Worker aplica:

- headers de segurança via Hono;
- `X-Request-Id` baseado em `cf-ray` ou UUID;
- verificação de origem em mutações;
- rejeição de chamadas `cross-site` para mutações;
- validação de JSON e schemas Zod;
- filtros por `user_id` em todas as consultas de domínio;
- controle otimista por `version` em transações e transferências;
- idempotência para criações sensíveis;
- resposta de erro padronizada sem vazar detalhes internos.

Na alternativa NestJS/PostgreSQL, há ainda Helmet, CORS restrito, CSRF, throttling e Prisma. O serviço local usa Argon2id; o Worker Cloudflare usa PBKDF2-SHA-256 por compatibilidade com Web Crypto dos Workers.

### Recuperação de senha

O endpoint recebe o e-mail sem revelar se a conta existe, cria um token temporário e salva apenas seu hash. O fluxo de entrega de e-mail ainda precisa de um provedor externo; a implantação Worker atual registra o evento, mas não envia e-mail sozinha. Antes de disponibilizar a recuperação em produção, configure a entrega do token.

## 6. D1: modelo de dados e funcionamento

### Configuração atual

```text
Nome:       orbe-finance
Database ID: 3c3bc676-3cb0-431d-9821-186b3abdb51f
Binding:    DB
Migrations: apps/worker/migrations
```

Migrações aplicadas:

| Migração                       | Conteúdo                                                   |
| ------------------------------ | ---------------------------------------------------------- |
| `0001_initial.sql`             | tabelas, chaves estrangeiras, índices, checks e unicidades |
| `0002_balance_triggers.sql`    | triggers de saldo para transações e transferências         |
| `0003_pluggy_tenant_scope.sql` | associa itens e eventos Pluggy ao usuário/tenant           |
| `0004_pluggy_data_links.sql`   | vincula contas e lançamentos importados ao item externo    |

As triggers foram separadas porque D1/SQLite pode reportar `incomplete input` quando várias definições de trigger são enviadas dentro de uma única migração longa.

### Tabelas

| Tabela                     | Responsabilidade                                              |
| -------------------------- | ------------------------------------------------------------- |
| `users`                    | identidade, senha derivada, moeda, fuso e exclusão lógica     |
| `sessions`                 | sessões ativas, token hash e expiração                        |
| `password_reset_tokens`    | tokens de recuperação com hash e uso único                    |
| `accounts`                 | contas financeiras e saldos                                   |
| `categories`               | categorias de receitas/despesas e hierarquia                  |
| `transactions`             | receitas, despesas, parcelamentos e status                    |
| `transfers`                | movimentações entre contas                                    |
| `recurring_transactions`   | regras de geração periódica                                   |
| `budgets`                  | limites por categoria e período                               |
| `backups`                  | catálogo D1 dos objetos armazenados no R2                     |
| `idempotency_keys`         | proteção contra duplicação de criação                         |
| `pluggy_webhook_events`    | eventos recebidos, deduplicação e processamento               |
| `pluggy_items`             | estado e payload da instituição conectada                     |
| `pluggy_account_links`     | vínculo idempotente entre conta Pluggy e conta Orbe           |
| `pluggy_transaction_links` | vínculo idempotente entre lançamento Pluggy e lançamento Orbe |

Todas as entidades financeiras carregam `user_id`. As queries do Worker recebem o usuário da sessão, nunca de um campo enviado pelo navegador. Esse `user_id` é o tenant da Orbe: a criação de uma nova conta no site inicia um ambiente lógico separado, sem leitura de dados de outro usuário.

### Saldos automáticos

As triggers de `0002_balance_triggers.sql` mantêm `current_balance_cents`:

| Evento                                       | Efeito                                   |
| -------------------------------------------- | ---------------------------------------- |
| transação `PAID` inserida                    | receita soma; despesa subtrai            |
| transação atualizada                         | desfaz o efeito antigo e aplica o novo   |
| transação paga excluída fisicamente          | desfaz o efeito                          |
| transferência `COMPLETED` inserida           | subtrai na origem e soma no destino      |
| transferência atualizada                     | desfaz o estado anterior e aplica o novo |
| transferência concluída excluída fisicamente | desfaz a movimentação                    |

Como a aplicação normalmente usa exclusão lógica, uma transação paga marcada com `deleted_at` passa pela trigger de update, que remove o efeito do saldo.

### Comandos de operação

A partir da raiz:

```powershell
npm run d1:migrate:local
npm run d1:migrate:remote
npm run dev:worker
```

O banco remoto deve ser alterado somente por migrações versionadas. Não edite uma migração já aplicada; crie a próxima.

## 7. R2: armazenamento de backups

### Configuração atual

```text
Bucket:  orbefinance
Binding: BACKUPS
Uso:     JSON privado por usuário
```

O Worker acessa o R2 por `c.env.BACKUPS`. Não existe URL de objeto exposta para o cliente e não há acesso direto pelo frontend.

### Relação D1/R2

```text
D1.backups.object_key ─────► R2 object
        │                       │
        ├── checksum             └── JSON completo do usuário
        ├── status
        └── user_id
```

D1 é o catálogo e a fonte de autorização. R2 é o armazenamento do documento. Um objeto sem linha correspondente não deve ser considerado backup utilizável; uma linha sem objeto retorna erro de restauração.

### Operação manual

Para consultar o bucket com Wrangler, o token precisa de permissão `R2 Storage`. Para publicar o Worker, a credencial precisa também de permissões de Workers, D1 e Queue:

```powershell
npx wrangler r2 bucket list
npx wrangler r2 object delete orbefinance/<userId>/<objectKey> --remote -y
```

Não remova objetos manualmente sem remover ou corrigir o metadado correspondente no D1.

## 8. Pluggy, Open Finance e Queue

### Conexão e sincronização iniciadas pelo usuário

1. O usuário conecta o banco em `meu.pluggy.ai` e associa o item à aplicação Pluggy Demo.
2. Na tela `/contas`, informa o `itemId` da conexão.
3. A interface chama `POST /api/v1/pluggy/items/sync` com a sessão autenticada.
4. O Worker obtém uma API Key server-side com `CLIENT_ID` e `CLIENT_SECRET`.
5. O Worker consulta o item, as contas e todas as páginas cursor-based de `/v2/transactions`.
6. O Worker grava `pluggy_items`, cria/atualiza `accounts` e `transactions` e registra os vínculos
   em `pluggy_account_links` e `pluggy_transaction_links`; os lançamentos são enviados ao D1 em
   lotes para manter a sincronização idempotente e limitar a latência.
7. A interface invalida os caches de contas, lançamentos e relatórios.

O endpoint legado `POST /api/v1/connect-token` permanece disponível para o Connect Widget, mas não é
usado pela interface atual. O `CLIENT_SECRET` nunca é enviado ao navegador. Se um usuário for
desativado, seu vínculo externo deixa de bloquear uma nova associação; vínculos de usuários ativos
continuam protegidos.

### Webhook e processamento assíncrono

```text
Pluggy
  │ POST /api/v1/webhooks/pluggy
  ▼
Worker valida Bearer secret e `clientUserId`
  │
  ├── INSERT OR IGNORE em pluggy_webhook_events com `user_id`
  │
  └── evento novo ──► Queue PLUGGY_EVENTS
                            │
                            ▼
                    processPluggyQueue
                            │
                            ├── fetchItem(itemId) na Pluggy
                            ├── upsert em pluggy_items com `user_id`
                            ├── marca evento PROCESSED
                            └── ack
```

Eventos duplicados são ignorados pelo `event_id`. O `clientUserId` precisa corresponder a um usuário ativo e o item não pode pertencer a outro tenant. Falhas marcam o evento como `FAILED` e solicitam retry. O consumidor está configurado com lote máximo de 10 mensagens, espera máxima de 5 segundos, três tentativas e dead-letter queue `orbe-pluggy-events-dlq`.

Secrets usados:

- `CLIENT_ID`;
- `CLIENT_SECRET`;
- `PLUGGY_WEBHOOK_SECRET`;
- `PASSWORD_RESET_SECRET`.

Eles não devem estar no frontend, em `VITE_*`, em `vars` versionadas ou no repositório.

## 9. API do Worker

Todas as rotas abaixo usam o prefixo `/api/v1`. Exceto saúde, autenticação pública e webhook, são protegidas pela sessão.

### Saúde e autenticação

| Método   | Rota                    | Acesso  | Uso                                      |
| -------- | ----------------------- | ------- | ---------------------------------------- |
| `GET`    | `/health`               | público | confirma que o Worker responde           |
| `GET`    | `/health/database`      | público | executa `SELECT 1` no D1                 |
| `POST`   | `/auth/register`        | público | cria usuário, categorias padrão e sessão |
| `POST`   | `/auth/login`           | público | cria sessão                              |
| `POST`   | `/auth/forgot-password` | público | inicia recuperação                       |
| `POST`   | `/auth/reset-password`  | público | troca senha com token                    |
| `POST`   | `/auth/logout`          | sessão  | encerra sessão atual                     |
| `POST`   | `/auth/logout-all`      | sessão  | encerra todas as sessões                 |
| `POST`   | `/auth/refresh`         | sessão  | renova a sessão                          |
| `POST`   | `/auth/change-password` | sessão  | troca senha e invalida todas as sessões  |
| `GET`    | `/users/me`             | sessão  | retorna perfil atual                     |
| `PATCH`  | `/users/me`             | sessão  | atualiza perfil                          |
| `DELETE` | `/users/me`             | sessão  | desativa a conta e encerra sessões       |

### Domínio financeiro

| Recurso        | Rotas                                                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Contas         | `GET/POST /accounts`, `GET/PATCH/DELETE /accounts/:id`                                                                      |
| Categorias     | `GET/POST /categories`, `PATCH/DELETE /categories/:id`                                                                      |
| Transações     | `GET/POST /transactions`, `GET/PATCH/DELETE /transactions/:id`, `POST /transactions/:id/restore`                            |
| Transferências | `GET/POST /transfers`, `PATCH/DELETE /transfers/:id`                                                                        |
| Orçamentos     | `GET/POST /budgets`, `PATCH/DELETE /budgets/:id`                                                                            |
| Recorrências   | `GET/POST /recurring-transactions`, `PATCH/DELETE /recurring-transactions/:id`, `POST /recurring-transactions/generate-due` |
| Relatórios     | `GET /reports/summary`, `/reports/categories`, `/reports/evolution`, `/reports/cash-flow`, `/reports/budget-comparison`     |
| Portabilidade  | `GET /exports/csv`, `GET /exports/json`, `POST /imports/csv`, `POST /imports/json`                                          |
| Backups        | `GET/POST /backups`, `POST /backups/:id/restore`                                                                            |
| Pluggy         | `GET/POST /pluggy/items`, `POST /pluggy/items/sync` (Connect Token legado em `POST /connect-token`)                         |

Webhook:

```text
POST /api/v1/webhooks/pluggy
Authorization: Bearer <PLUGGY_WEBHOOK_SECRET>
```

## 10. Fluxo técnico de uma requisição

```text
React Query
   │ fetch(..., credentials: include)
   ▼
Worker
   ├── secureHeaders
   ├── requestId / cf-ray
   ├── verificação de Origin para mutações
   ├── requireAuth e leitura do cookie
   ├── Zod bodyAs / query validation
   ├── regra de domínio
   ├── D1 prepare/bind/batch
   └── resposta JSON padronizada
           │
           ▼
React Query invalida caches relacionados
```

Erros de negócio retornam `statusCode`, `message`, `error` opcional e `requestId`. Erros inesperados retornam mensagem genérica e são registrados no log estruturado do Worker.

## 11. Execução local alternativa

O repositório mantém uma segunda topologia para desenvolvimento tradicional:

```text
React/Vite :5173
      │
      ▼
NestJS API :3000
      │
      ▼
PostgreSQL :5432
```

Nessa opção:

- `apps/api` usa NestJS, Prisma e PostgreSQL;
- o banco é definido por `apps/api/prisma/schema.prisma`;
- a documentação Swagger fica em `http://localhost:3000/api/docs`;
- backups operacionais usam `scripts/backup-database.ps1` ou `.sh` e a pasta `backups/`;
- a restauração operacional valida SHA-256 e usa `pg_restore --single-transaction`;
- Docker Compose pode servir frontend, API e banco.

Comandos principais:

```powershell
npm install
docker compose up -d database
npm run db:generate
npm run db:migrate
npm run dev:api
npm run dev:web
```

Essa topologia não compartilha o D1 ou o bucket R2 remoto automaticamente. Ela é uma alternativa de desenvolvimento/homologação, enquanto o Worker é a topologia publicada em `useorbe.quaerolab.com.br`.

## 12. Build, deploy e operação Cloudflare

Na raiz do projeto:

```powershell
npm run d1:migrate:remote
npm run build --workspace=@orbe/worker
npm run deploy:cloudflare
```

O build do Worker primeiro compila `apps/web/dist` e depois executa o dry-run do Wrangler. O deploy publica o script, os assets, a rota customizada e os bindings.

Para verificar a configuração publicada:

```powershell
npx wrangler whoami
npx wrangler d1 migrations list orbe-finance
npx wrangler queues list
npx wrangler r2 bucket list
```

Health checks:

```text
GET https://useorbe.quaerolab.com.br/api/v1/health
GET https://useorbe.quaerolab.com.br/api/v1/health/database
```

Antes de uma publicação, valide registro, login, criação de conta, lançamento pago, lançamento pendente, transferência, parcelamento, recorrência, orçamento, relatório, importação, exportação, backup, restauração e logout.

## 13. Limitações e pontos ainda não implementados

Para evitar que a documentação confunda interface visual com funcionalidade de backend, os pontos abaixo são explícitos:

- o checkbox `Lembrar de mim` do login ainda não altera a duração da sessão;
- o botão de notificações do layout é visual e não possui fluxo de notificações;
- o seletor de período no topo ainda não altera o período das telas;
- o botão `Revisar meu mês` do dashboard ainda não executa ação;
- a indicação online/offline usa apenas o estado do navegador; mutações continuam exigindo conexão;
- a PWA possui fallback offline para navegação, mas não mantém cache de respostas da API (`runtimeCaching` está vazio);
- a conexão Pluggy pelo Meu Pluggy importa contas e transações sob demanda pelo `itemId`; atualização contínua via webhook/Queue continua sendo o fluxo legado e a conexão bancária real depende da habilitação do ambiente Pluggy para a conta;
- recuperação de senha exige um provedor externo de e-mail;
- backups são manuais e não têm política automática de retenção;
- a UI não oferece exclusão individual de backups;
- o endpoint `/reports/cash-flow` e `/reports/budget-comparison` existem no backend, mas não são exibidos pela tela atual de Relatórios;
- a implantação Cloudflare usa PBKDF2-SHA-256, enquanto a API local usa Argon2id.

## 14. Mapa do código

| Área                      | Arquivos principais                                                   |
| ------------------------- | --------------------------------------------------------------------- |
| Rotas e proteção frontend | `apps/web/src/app/App.tsx`, `apps/web/src/layouts/app-layout.tsx`     |
| Sessão frontend           | `apps/web/src/app/auth-context.tsx`, `apps/web/src/lib/api.ts`        |
| Preferências/PWA          | `apps/web/src/app/preferences-context.tsx`, `apps/web/vite.config.ts` |
| Telas                     | `apps/web/src/pages/*.tsx`                                            |
| API Worker                | `apps/worker/src/index.ts`                                            |
| Autenticação Worker       | `apps/worker/src/auth.ts`, `apps/worker/src/lib.ts`                   |
| Domínio financeiro Worker | `apps/worker/src/finance.ts`                                          |
| Relatórios Worker         | `apps/worker/src/reports.ts`                                          |
| Portabilidade e R2        | `apps/worker/src/portability.ts`                                      |
| Pluggy e Queue            | `apps/worker/src/pluggy.ts`                                           |
| Validação Worker          | `apps/worker/src/validation.ts`                                       |
| Schema D1                 | `apps/worker/migrations/0001_initial.sql`                             |
| Triggers de saldo         | `apps/worker/migrations/0002_balance_triggers.sql`                    |
| Isolamento Pluggy/tenant  | `apps/worker/migrations/0003_pluggy_tenant_scope.sql`                 |
| Links de dados Pluggy     | `apps/worker/migrations/0004_pluggy_data_links.sql`                   |
| Binding e deploy          | `apps/worker/wrangler.jsonc`                                          |
| API local                 | `apps/api/src`, `apps/api/prisma/schema.prisma`                       |
| Tipos compartilhados      | `packages/shared-types/src/index.ts`                                  |
| Validação compartilhada   | `packages/shared-validation/src/index.ts`                             |

Documentos complementares:

- [guia do usuário](user-guide.md);
- [implantação Cloudflare](cloudflare-deployment.md);
- [segurança](security.md);
- [integração Pluggy e tenants](pluggy-integration.md);
- [backup e restauração](backup-restore.md);
- [arquitetura](architecture.md);
- [API local](api.md);
- [testes](testing.md).

## 15. Regra obrigatória para próximas alterações

Toda mudança no produto ou na infraestrutura deve ser incluída neste fluxo documentado. Isso inclui novas telas, endpoints, regras financeiras, tabelas, migrações, triggers, bindings, buckets, filas, secrets, comandos de deploy e testes que alterem o comportamento validado.

Antes de concluir uma alteração:

1. registre o fluxo afetado;
2. atualize esta documentação com o comportamento novo;
3. atualize o documento especializado correspondente;
4. registre a alteração no [CHANGELOG](../CHANGELOG.md);
5. execute e registre typecheck, testes, build e validações operacionais aplicáveis.

Essa regra está formalizada em [docs/change-management.md](change-management.md), em [AGENTS.md](../AGENTS.md) e no checklist de pull request em `.github/pull_request_template.md`.
