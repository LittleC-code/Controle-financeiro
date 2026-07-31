#!/usr/bin/env sh
set -eu

PROJECT_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
OUTPUT_DIRECTORY=${1:-"$PROJECT_ROOT/backups"}
: "${DATABASE_URL:?DATABASE_URL não foi definida}"

case "$(cd -- "$OUTPUT_DIRECTORY" 2>/dev/null && pwd || true)" in
  "$PROJECT_ROOT"/*) ;;
  "") mkdir -p -- "$OUTPUT_DIRECTORY" ;;
  *) echo 'O diretório de backup deve permanecer dentro do projeto.' >&2; exit 1 ;;
esac

mkdir -p -- "$OUTPUT_DIRECTORY"
TIMESTAMP=$(date +%Y%m%d-%H%M%S)
BACKUP_PATH="$OUTPUT_DIRECTORY/database-$TIMESTAMP.dump"
pg_dump --dbname="$DATABASE_URL" --format=custom --file="$BACKUP_PATH"
sha256sum "$BACKUP_PATH" > "$BACKUP_PATH.sha256"
printf 'Backup criado: %s\n' "$BACKUP_PATH"

