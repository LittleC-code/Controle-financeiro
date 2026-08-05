# Implantação no Cloudflare Workers + D1

## Decisão sobre os dados atuais

O PostgreSQL local foi inspecionado antes desta adaptação. Ele contém o usuário de demonstração,
massas automatizadas `@orbe.local` e um cadastro externo sem contas, lançamentos ou demais dados
financeiros. Por isso, não há dado de produção a migrar e o D1 deve ser iniciado vazio.

O banco PostgreSQL e os arquivos existentes em `backups/` não serão apagados. Eles permanecem como
retorno seguro durante a homologação.

## Serviços usados

- Worker: API Hono e frontend React no mesmo domínio;
- D1 `orbe-finance`: dados relacionais;
- R2 `orbe-finance-backups`: backups privados por usuário;
- Queue `orbe-pluggy-events`: processamento durável dos webhooks;
- Queue `orbe-pluggy-events-dlq`: mensagens que excederem as tentativas.

O endereço planejado é `https://useorbe.quaerolab.com.br`. Como frontend e API compartilham a
origem, a sessão continua em cookie `HttpOnly`, `Secure` e `SameSite=Strict`, sem expor tokens no
navegador.

## Preparação da conta Cloudflare

Execute os comandos a partir de `apps/worker`:

```powershell
npx wrangler login
npx wrangler d1 create orbe-finance
npx wrangler r2 bucket create orbe-finance-backups
npx wrangler queues create orbe-pluggy-events
npx wrangler queues create orbe-pluggy-events-dlq
```

Copie o `database_id` retornado pelo primeiro comando para `wrangler.jsonc`, substituindo o UUID
zerado. Depois aplique o esquema vazio:

```powershell
npx wrangler d1 migrations apply orbe-finance --remote
```

## Credenciais e secrets

Substitua `CLIENT_ID` e `CLIENT_SECRET` pelas credenciais reais da sua conta Pluggy somente no
ambiente do servidor. No Cloudflare elas não ficam em `process.env` nem no arquivo versionado: use
secrets criptografados.

```powershell
npx wrangler secret put CLIENT_ID
npx wrangler secret put CLIENT_SECRET
npx wrangler secret put PLUGGY_WEBHOOK_SECRET
npx wrangler secret put PASSWORD_RESET_SECRET
```

Para desenvolvimento local, copie `.dev.vars.example` para `.dev.vars` e substitua os placeholders.
O `.dev.vars` está ignorado pelo Git. Nunca use `VITE_*`, `vars` do Wrangler ou código React para as
credenciais da Pluggy, pois esses valores podem chegar ao navegador ou ao artefato público.

## Validação local e publicação

Na raiz do projeto:

```powershell
npm install
npm run d1:migrate:local
npm run dev:worker
```

Depois de validar registro, autenticação, lançamentos, saldos, transferências, recorrências,
relatórios, importação, exportação, backup/restauração e Pluggy:

```powershell
npm run deploy:cloudflare
```

Configure na Pluggy a URL pública de webhook:

```text
https://useorbe.quaerolab.com.br/api/v1/webhooks/pluggy
```

O webhook grava o evento no D1 e publica na Queue antes de responder `2XX`; a consulta mais lenta à
Pluggy ocorre no consumidor, fora da janela de resposta de cinco segundos.

## Plano gratuito e pontos de atenção

Para um único usuário, os limites gratuitos são confortáveis: Workers oferece 100.000 requisições
por dia; D1 oferece 5 milhões de linhas lidas e 100.000 linhas gravadas por dia, com 5 GB no total e
500 MB por banco; Queues inclui 10.000 operações por dia; e R2 inclui 10 GB de armazenamento.

Os limites vigentes devem ser confirmados antes da distribuição pública:

- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/queues/platform/pricing/
- https://developers.cloudflare.com/r2/pricing/

Ative alertas de uso no painel e só distribua a aplicação depois de completar a homologação. O
plano gratuito possui limite de CPU por requisição; relatórios, importações e restaurações grandes
devem ser reavaliados quando o volume crescer.
