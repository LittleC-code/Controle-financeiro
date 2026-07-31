# Implantação

## Docker Compose

1. Configure `.env` com segredos fortes e URLs de produção.
2. Execute `docker compose -f docker-compose.yml -f docker-compose.production.yml build`.
3. Execute `docker compose -f docker-compose.yml -f docker-compose.production.yml up -d`.
4. Valide `docker compose ps`, logs, `/api/v1/health` e `/api/v1/health/database`.

O Nginx serve o bundle e encaminha `/api/` para a API. O PostgreSQL usa volume persistente. O container da
API aplica apenas migrações já versionadas antes de iniciar.

## Publicação segura

Use TLS no proxy externo, imagens com tag imutável, diretório de backup persistente e criptografado, rotação
de segredos e alertas nos health checks. Mantenha a versão anterior da imagem disponível. Nunca exponha a
porta do PostgreSQL publicamente.
