# Ambiente de desenvolvimento

Verificação executada em 31/07/2026 (America/Sao_Paulo).

| Ferramenta     | Resultado            |
| -------------- | -------------------- |
| Sistema        | Windows / PowerShell |
| Node.js        | `v22.22.3`           |
| npm            | `10.9.8`             |
| Corepack       | `0.34.6`             |
| PNPM           | `10.15.0`            |
| Docker         | `29.6.2`             |
| Docker Compose | `v5.3.1`             |
| PostgreSQL CLI | `17.10`              |
| Git            | `2.54.0.windows.1`   |

## Impacto conhecido

O Docker Desktop usa o backend WSL 2 e está operacional. O ambiente dispõe de bancos PostgreSQL
separados para desenvolvimento (`localhost:5432`) e testes (`localhost:5433`), além do PNPM esperado
pelo manifesto do monorepositório. `pg_dump` e `pg_restore` estão instalados no PATH do usuário para
os fluxos de backup físico e restauração.
