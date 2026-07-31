# Testes

| Camada         | Ferramenta               | Cobertura atual                                 |
| -------------- | ------------------------ | ----------------------------------------------- |
| API unitária   | Jest                     | Configuração segura e serialização monetária    |
| API integração | Jest + Supertest         | Health e conexão simulada do banco              |
| Web unitária   | Vitest + Testing Library | Conversão monetária e componentes acessíveis    |
| Navegador      | Playwright               | 5 viewports, login, cadastro e regressão visual |

Comandos: `npm test`, `npm run test:coverage`, `npm run test:integration` e `npm run test:e2e`.

O pipeline sobe um PostgreSQL temporário, aplica migrações e executa formatação, lint, tipos, testes e builds.
O banco de teste usa `TEST_DATABASE_URL` e nunca deve apontar para desenvolvimento ou produção.

Ainda são necessários testes integrados com PostgreSQL real para CRUD, isolamento entre dois usuários,
transferência, concorrência, backup e restauração. Esses testes não puderam rodar localmente sem Docker.

Na execução de 31/07/2026, a cobertura global de statements foi 11,31% na API e 2,65% no frontend.
Os serviços de transações e transferências ficaram em 52,38% e 48,88%; o cliente HTTP do frontend ficou
em 97,72%. A cobertura global é uma limitação conhecida e impede classificar a versão como integralmente
validada.
