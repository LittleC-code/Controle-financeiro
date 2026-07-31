# Backup e restauração

Há dois níveis de proteção:

1. Backup por usuário na interface/API: gera JSON privado com checksum e restaura os dados daquele usuário em
   transação.
2. Backup operacional do PostgreSQL: `scripts/backup-database.ps1`/`.sh` usa `pg_dump` e gera SHA-256.

Restauração operacional exige confirmação explícita e aceita somente arquivos dentro de `backups/`. O checksum
é validado antes de `pg_restore --single-transaction`. Crie um backup novo antes de cada migração e teste a
restauração em um banco isolado.
