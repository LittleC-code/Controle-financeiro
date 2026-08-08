# Regra de evolução e documentação

## Objetivo

Manter o código, o fluxo do produto e a arquitetura de infraestrutura sempre sincronizados. A documentação não é uma etapa opcional posterior: faz parte da implementação de toda mudança.

## Regra

Toda alteração no repositório deve atualizar o documento ou os documentos que explicam o comportamento alterado. Se a alteração criar ou modificar um fluxo, ele também deve ser incluído em [site-and-cloudflare-flow.md](site-and-cloudflare-flow.md).

Além da documentação técnica, toda alteração deve ter um registro em [CHANGELOG.md](../CHANGELOG.md), mesmo quando o registro for apenas “refatoração sem mudança funcional”.

## O que deve ser documentado

| Tipo de alteração                              | Registro obrigatório                                                                                                          |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Nova tela ou mudança visual com impacto de uso | rota, objetivo, passos do usuário e API em `site-and-cloudflare-flow.md`; orientação em `user-guide.md` quando aplicável      |
| Nova rota ou mudança de contrato               | tabela de API, autenticação, payload e efeitos no D1 em `site-and-cloudflare-flow.md` e `api.md`                              |
| Nova regra financeira                          | regra, status, cálculo, efeitos no saldo e validações em `site-and-cloudflare-flow.md`                                        |
| Nova tabela, coluna, índice ou trigger         | modelo, relacionamento, migração e impacto operacional em `site-and-cloudflare-flow.md` e `database.md`                       |
| D1, R2, Queue, Worker, Pluggy ou domínio       | binding, fluxo de dados, comando de operação, secret e rollback em `site-and-cloudflare-flow.md` e `cloudflare-deployment.md` |
| Segurança ou autenticação                      | ameaça mitigada, cookie/token, expiração e teste em `site-and-cloudflare-flow.md` e `security.md`                             |
| Importação, exportação ou backup               | formato, limite, checksum, restauração e compatibilidade em `site-and-cloudflare-flow.md` e `backup-restore.md`               |
| Execução local, Docker, build ou deploy        | comando, pré-requisito e validação em `deployment.md`, `environment.md` ou `cloudflare-deployment.md`                         |
| Teste que protege um fluxo novo ou alterado    | cenário coberto e comando de execução em `testing.md` e `CHANGELOG.md`                                                        |

## Checklist antes de concluir uma alteração

- [ ] O fluxo funcional afetado foi identificado.
- [ ] `docs/site-and-cloudflare-flow.md` foi atualizado quando o fluxo, a rota, o dado ou a infraestrutura mudou.
- [ ] O documento especializado correspondente foi atualizado.
- [ ] `CHANGELOG.md` recebeu uma entrada.
- [ ] Nomes de tabelas, bindings, filas, endpoints e comandos conferem com o código atual.
- [ ] O caminho feliz foi descrito.
- [ ] Erros, limitações e efeitos de rollback foram descritos quando relevantes.
- [ ] Typecheck, testes, build ou validação operacional foram executados.
- [ ] A entrega informa claramente qualquer validação que ficou pendente.

## Como registrar um novo fluxo

Use esta sequência no documento principal:

1. nome da funcionalidade;
2. rota da tela;
3. ação do usuário;
4. chamada da API;
5. validações e autorização;
6. tabelas D1 alteradas;
7. objetos R2 ou mensagens Queue envolvidas;
8. resposta esperada;
9. comportamento em erro;
10. teste ou comando de validação.

Para alterações que não mudam o comportamento, registre explicitamente a ausência de impacto funcional no changelog e não crie uma seção falsa no manual do usuário.

## Responsabilidade na entrega

O autor da alteração é responsável pela consistência entre código e documentação. Uma revisão deve rejeitar uma mudança funcional que não atualize o fluxo, a API, o modelo de dados ou a operação correspondente.
