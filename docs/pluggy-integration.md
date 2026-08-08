# Integração Pluggy e isolamento por tenant

## Estado atual

O código do Worker já possui:

- autenticação server-side na Pluggy com `CLIENT_ID` e `CLIENT_SECRET`;
- consulta do item, contas e transações por `fetch` nativo, compatível com o runtime Cloudflare;
- importação idempotente pelo `itemId` do Meu Pluggy;
- vínculos de contas e lançamentos externos ao `user_id` do tenant;
- webhook autenticada por Bearer secret e Queue para eventos do fluxo Connect Widget legado;
- vínculo de `pluggy_items` e `pluggy_webhook_events` ao `user_id`;
- consulta de itens Pluggy somente do tenant atual.

A aplicação atual de Desenvolvimento é suficiente para o fluxo pessoal documentado no [guia do Meu
Pluggy](https://meu.pluggy.ai/api-guide): a conta bancária é conectada no Meu Pluggy, o item é
associado à aplicação Demo no painel da Pluggy e a Orbe importa esse `itemId`. Para bancos reais e
sincronização contínua, confirme se os conectores Live estão habilitados no ambiente da conta.

## Decisão para uso exclusivamente pessoal

A API Pluggy não deve ser usada para contornar a aplicação Demo. A própria Pluggy direciona o caso de
uso pessoal para o produto [Meu Pluggy](https://meu.pluggy.ai/). Para manter a conexão dentro da Orbe,
o `itemId` importado deve ser associado ao tenant autenticado no momento da vinculação; se a equipe da
Pluggy não aprovar esse cenário para outros usuários, isso limita apenas a disponibilidade da fonte
Pluggy, não a arquitetura multi-tenant da Orbe.

Enquanto isso, a Orbe continua funcional com importação manual. Não há alteração de código capaz de
remover uma restrição comercial ou de conectores imposta pelo ambiente Pluggy.

## 1. Escolher o ambiente Pluggy

Para permanecer no fluxo gratuito de uma conexão via widget, a aplicação atual de Desenvolvimento já
é suficiente; não é necessário clicar em `Novo`. O botão `Novo` apenas cria outra aplicação de
Desenvolvimento, com outro par de credenciais.

Use `Ir para produção` somente quando a conta tiver a ativação de produção disponível ou quando forem
necessários conectores Live, atualização contínua e ausência do limite de itens. A aplicação de
produção gera um novo par de credenciais:

- `CLIENT_ID`;
- `CLIENT_SECRET`.

Esses valores são credenciais de servidor. Nunca devem ser colocados no React, em `VITE_*`, no `wrangler.jsonc` ou no Git.

A documentação da Pluggy separa os ambientes de Desenvolvimento e Produção, limita o Desenvolvimento
a 100 itens e informa que a assinatura gratuita cria itens pelo Connect Widget. Produção oferece
recursos como atualização automática e não tem o limite de itens do Desenvolvimento ([FAQ](https://docs.pluggy.ai/page/faq), [itens](https://docs.pluggy.ai/reference/items)).

## 2. Configurar secrets no Worker

Execute a partir de `apps/worker`:

```powershell
npx wrangler secret put CLIENT_ID
npx wrangler secret put CLIENT_SECRET
npx wrangler secret put PLUGGY_WEBHOOK_SECRET
```

Se você criar uma nova aplicação, substitua `CLIENT_ID` e `CLIENT_SECRET` pelos valores dela. O terceiro
valor é um segredo escolhido pela aplicação; ele pode continuar igual, desde que o mesmo valor esteja
configurado na webhook. Use um valor aleatório longo.

Para desenvolvimento local, copie `.dev.vars.example`:

```powershell
Copy-Item .dev.vars.example .dev.vars
```

Depois preencha `CLIENT_ID`, `CLIENT_SECRET` e `PLUGGY_WEBHOOK_SECRET` somente nesse arquivo local. O arquivo é ignorado pelo Git.

## 3. Configurar a webhook Pluggy

Endpoint público:

```text
https://useorbe.quaerolab.com.br/api/v1/webhooks/pluggy
```

Configure a webhook com:

```text
Authorization: Bearer <mesmo valor de PLUGGY_WEBHOOK_SECRET>
```

Os eventos de item usados pelo Worker são `item/created`, `item/updated` e `item/error`.

Na aplicação web publicada, `includeSandbox` fica desativado; portanto, o widget não deve apresentar
conectores Sandbox. A Pluggy também recomenda não usar Sandbox em produção ([ambientes e configurações](https://docs.pluggy.ai/docs/environments-and-configurations)).

O Worker também envia `webhookUrl` ao criar cada Connect Token. A configuração da webhook deve continuar usando o mesmo endpoint e o mesmo header para que os eventos sejam aceitos.

Referências oficiais:

- [Create Connect Token](https://docs.pluggy.ai/reference/connect-token-create);
- [Authentication](https://docs.pluggy.ai/docs/authentication);
- [Webhooks](https://docs.pluggy.ai/docs/webhooks);
- [Item e clientUserId](https://docs.pluggy.ai/docs/item).

## 4. Fluxo ativo: Meu Pluggy e sincronização

```text
Usuário autenticado
       │
       ▼
Tela Contas → informa o itemId obtido no Meu Pluggy
       │
       └── POST /api/v1/pluggy/items/sync
       │
       ▼
Worker autentica na Pluggy com CLIENT_ID/CLIENT_SECRET
       │
       ├── GET /items/:itemId e grava pluggy_items
       ├── GET /accounts?itemId=:itemId
       ├── GET /v2/transactions?accountId=:accountId, seguindo cursor
       └── valida e grava os dados com user_id = tenantId
       │
       ▼
 D1: accounts + pluggy_account_links
       │
       └── D1: transactions + pluggy_transaction_links
```

O `CLIENT_SECRET` nunca chega ao navegador. O Item ID não é autorização: a sessão autenticada define o
tenant, e o Worker rejeita o item se ele já estiver associado a outro usuário. Os links externos
mantêm a sincronização idempotente: uma nova importação atualiza a conta ou o lançamento já vinculado,
sem criar uma cópia.

O endpoint `POST /api/v1/connect-token` continua disponível para o fluxo Connect Widget legado, mas a
interface atual não o utiliza.

## 5. Fluxo da webhook e Queue

```text
Pluggy webhook
    │ eventId, itemId, clientUserId
    ▼
Worker valida Bearer secret
    │
    ├── valida clientUserId como usuário ativo
    ├── verifica se itemId não pertence a outro tenant
    ├── grava pluggy_webhook_events com user_id
    └── envia PLUGGY_EVENTS
             │
             ▼
       Consumidor Queue
             │
             ├── fetchItem(itemId) na Pluggy
             ├── confirma o clientUserId
             ├── grava/atualiza pluggy_items com user_id
             ├── marca o evento como PROCESSED
             └── ack
```

Em falha, o evento fica `FAILED` e a mensagem é reenviada. A Queue usa três tentativas e dead-letter queue configurada no Wrangler.

## 6. Multi-tenant

O modelo atual é “um usuário autenticado = um tenant”. Não há uma organização compartilhada entre usuários nesta versão.

O tenant é derivado exclusivamente da sessão:

```text
cookie orbe_session → session.user_id → tenantId
```

Regras:

- o navegador não escolhe `user_id` ou `tenantId`;
- o Worker define `tenantId` a partir do cookie validado;
- o `itemId` do Meu Pluggy nunca substitui o tenant da sessão e não é usado sozinho como autorização;
- todas as tabelas financeiras já possuem `user_id`;
- consultas, updates e deletes filtram pelo usuário da sessão;
- contas, categorias, transações e transferências verificam relações do mesmo usuário;
- backups usam `user_id` no D1 e no prefixo do objeto R2;
- `pluggy_items` e `pluggy_webhook_events` agora também possuem `user_id`;
- a webhook rejeita `clientUserId` inexistente, inativo ou associado a outro item;
- um item preso a uma conta Orbe desativada pode ser reassociado por um tenant autenticado; itens de
  tenants ativos continuam bloqueados;
- ao trocar de login, o React limpa o cache React Query e o novo usuário começa com suas próprias consultas.

A associação segue a regra:

```text
sessão autenticada → tenantId/user_id → vínculo local com itemId → contas e transações importadas
```

Assim, dois usuários nunca poderão consultar, atualizar ou importar os dados associados ao item do
outro, mesmo que conheçam o identificador externo. O fato de o primeiro uso ser pessoal não elimina
essa exigência; apenas significa que, neste momento, há uma fonte Pluggy vinculada ao tenant do
proprietário.

As migrações relacionadas são `0003_pluggy_tenant_scope.sql` e
`0004_pluggy_data_links.sql`.

## 7. O que a integração faz hoje

Hoje a integração:

- recebe o `itemId` informado na tela `/contas`;
- consulta o item, as contas e as transações na API Pluggy;
- cria ou atualiza contas Orbe vinculadas por `pluggy_account_links`;
- cria ou atualiza lançamentos Orbe vinculados por `pluggy_transaction_links`;
- converte valores para centavos, datas para `YYYY-MM-DD`, crédito para receita e os demais tipos
  para despesa;
- consulta os vínculos existentes uma vez e grava os lançamentos em lotes D1 idempotentes;
- atualiza os caches de contas, lançamentos e relatórios após a importação;
- mantém o estado bruto em `pluggy_items`.

O mapeamento atual não classifica automaticamente categorias Pluggy em categorias Orbe. Os lançamentos
importados usam o método `Pluggy` e podem ser revisados pela tela de transações.

## 8. Validação

Depois de inserir os secrets:

```powershell
npx wrangler secret list
npm run typecheck --workspace=@orbe/worker
npm test --workspace=@orbe/worker
npm run deploy:cloudflare
```

Teste manual:

1. conecte a conta no [Meu Pluggy](https://meu.pluggy.ai/);
2. associe o item à aplicação Demo no painel da Pluggy e copie o `itemId`;
3. abra `/login` e acesse `/contas`;
4. cole o `itemId` e clique em `Importar conexão`;
5. confirme a quantidade de contas e lançamentos sincronizados;
6. verifique a conta em `/contas` e os lançamentos em `/transacoes`;
7. repita a importação e confirme que não são criadas duplicatas;
8. consulte `GET /api/v1/pluggy/items` autenticado;
9. confirme que um segundo usuário não recebe o `itemId`, as contas ou os lançamentos do primeiro.

Sem `CLIENT_ID` e `CLIENT_SECRET`, o endpoint retorna `503` por design. Com credenciais inválidas ou
indisponibilidade da Pluggy, o Worker retorna `502` sem expor detalhes sensíveis. Itens criados em uma
aplicação de Desenvolvimento não são compartilhados com uma aplicação de Produção; reconecte-os caso
troque de ambiente.
