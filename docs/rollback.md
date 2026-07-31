# Rollback

## Código e deploy

1. Interrompa a promoção da nova imagem.
2. Preserve logs e crie backup do banco.
3. Reative a tag imutável anterior.
4. Rode health check, login, leitura e criação de lançamento.
5. Registre o incidente e crie teste de regressão.

## Banco

Migrações aplicadas não são editadas. Para mudanças compatíveis, adicione a coluna nova, migre dados, altere o
código e remova a coluna antiga somente em versão posterior. Se uma migração falhar dentro da transação, ela é
revertida. Restaure o dump apenas quando a versão anterior do aplicativo exigir o schema anterior.

Não use `git reset --hard` como procedimento de recuperação. Preserve alterações úteis em commit ou stash e
trabalhe em branch `recovery/<etapa>`.
