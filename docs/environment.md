# Ambiente de desenvolvimento

Verificação executada em 31/07/2026 (America/Sao_Paulo).

| Ferramenta     | Resultado                                                              |
| -------------- | ---------------------------------------------------------------------- |
| Sistema        | Windows / PowerShell                                                   |
| Node.js        | `v22.22.3`                                                             |
| npm            | `10.9.8`                                                               |
| Corepack       | `0.34.6`                                                               |
| PNPM           | Não disponível; tentativa via Corepack bloqueada pela cadeia TLS local |
| Docker         | Não instalado ou fora do `PATH`                                        |
| Docker Compose | Não instalado ou fora do `PATH`                                        |
| Git            | `2.54.0.windows.1`                                                     |

## Impacto conhecido

O código, a configuração e os testes que não dependem de contêineres podem ser executados neste
ambiente. A subida do PostgreSQL por Docker, migrações contra um banco real e a validação integrada
dos três serviços exigem Docker Desktop (ou Docker Engine + Compose). O projeto mantém compatibilidade
com PNPM Workspaces; durante a preparação local, comandos equivalentes do npm podem ser usados porque
o PNPM não está disponível.
