# Backend

A API NestJS aplica `ValidationPipe` com lista permitida, filtro global de erros, serialização explícita de
`BigInt`, Helmet, CORS restrito e rate limiting. Swagger gera a documentação OpenAPI em `/api/docs`.

Sessões são tokens aleatórios opacos. Somente o hash fica no banco; o token fica em cookie `HttpOnly`.
Senhas usam Argon2id. O guard global carrega o usuário autenticado e todos os serviços usam esse identificador,
nunca um `userId` fornecido pelo corpo ou pela URL.

Criação/edição de lançamentos ajusta saldo somente quando o status é realizado. Exclusão lógica reverte o
efeito e restauração reaplica. Transferências debitam e creditam na mesma transação. Edição de lançamentos e
transferências usa versão otimista.
