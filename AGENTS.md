# Regras de manutenção da Orbe

## Regra obrigatória de documentação

Nenhuma alteração é considerada concluída sem atualizar a documentação do fluxo afetado.

Esta regra vale para mudanças em:

- telas, rotas e chamadas de API;
- autenticação, autorização e segurança;
- regras financeiras, validações e cálculos;
- tabelas, índices, triggers e migrações;
- Worker, D1, R2, Queues, Pluggy, secrets e domínio;
- execução local, Docker, build, deploy e scripts operacionais;
- testes quando alterarem o comportamento validado.

## Procedimento obrigatório

1. Identifique o fluxo afetado antes de editar o código.
2. Implemente a alteração.
3. Atualize `docs/site-and-cloudflare-flow.md` com a nova tela, rota, regra, tabela, binding ou diagrama de fluxo.
4. Atualize também o documento especializado relacionado, quando existir: `docs/user-guide.md`, `docs/security.md`, `docs/backup-restore.md`, `docs/cloudflare-deployment.md`, `docs/database.md`, `docs/api.md` ou `docs/deployment.md`.
5. Registre a alteração em `CHANGELOG.md`.
6. Revise links, comandos, nomes de bindings e exemplos para garantir que continuam compatíveis com o código.
7. Execute os testes e registre na entrega qualquer validação que não pôde ser executada.

Uma mudança de infraestrutura só está completa quando código, configuração, documentação e procedimento operacional estiverem coerentes. Uma mudança de interface só está completa quando o fluxo do usuário, a rota e a API correspondente estiverem documentados.

Consulte o checklist completo em [docs/change-management.md](docs/change-management.md).
