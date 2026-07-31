# Segurança

## Controles implementados

- Argon2id para senha e resposta da API sem `passwordHash`.
- Cookie de sessão `HttpOnly`, `SameSite=Strict`, caminho limitado à API e `Secure` em produção.
- Tokens de sessão e recuperação armazenados somente como hash SHA-256.
- Expiração, renovação e encerramento de todas as sessões.
- Verificação de origem nas mutações, CORS restrito, Helmet e rate limiting.
- DTOs com whitelist e rejeição de propriedades desconhecidas.
- Autorização por propriedade em todos os serviços.
- Prisma com parâmetros preparados contra injeção SQL.
- React escapa descrições por padrão; não há renderização de HTML de usuário.
- Limite de 10 MB e validação de estrutura nas importações.
- Backups fora da área pública, com path traversal bloqueado e checksum SHA-256.
- Logs estruturados sem senha, cookie ou conteúdo financeiro.

## Publicação

Use HTTPS, segredos aleatórios de pelo menos 32 bytes, origem exata no CORS, usuário PostgreSQL sem privilégios
administrativos e diretório de backup criptografado. Integre um provedor de e-mail antes de ativar a entrega
de recuperação de senha. A confirmação de e-mail está preparada no fluxo, mas não possui provedor nesta versão.

Uma auditoria em 31/07/2026 identificou avisos de desenvolvimento em ferramentas de lint/teste e um aviso de
React Router ligado ao modo RSC. A Orbe é uma SPA e não usa RSC, actions ou SSR, reduzindo a aplicabilidade;
o pacote deve ser atualizado quando uma versão estável corrigida for publicada.
