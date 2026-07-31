#!/usr/bin/env sh
set -eu

PROJECT_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BACKUP_PATH=${1:?Informe o arquivo de backup}
CONFIRMATION=${2:-}
: "${DATABASE_URL:?DATABASE_URL não foi definida}"

if [ "$CONFIRMATION" != '--confirm-restore' ]; then
  echo 'Use --confirm-restore para confirmar a substituição do banco.' >&2
  exit 1
fi

BACKUP_ABSOLUTE=$(CDPATH= cd -- "$(dirname -- "$BACKUP_PATH")" && pwd)/$(basename -- "$BACKUP_PATH")
case "$BACKUP_ABSOLUTE" in
  "$PROJECT_ROOT/backups/"*) ;;
  *) echo 'Somente backups em backups/ podem ser restaurados.' >&2; exit 1 ;;
esac

sha256sum --check "$BACKUP_ABSOLUTE.sha256"
pg_restore --dbname="$DATABASE_URL" --clean --if-exists --single-transaction "$BACKUP_ABSOLUTE"
printf 'Restauração concluída e checksum validado.\n'

