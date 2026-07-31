# Design responsivo

## Estratégia

O layout reage à largura disponível com Grid, Flexbox e media queries. Não há detecção por user-agent.

- Até 479 px: coluna única, navegação inferior, ações compactas e transações em cartões.
- 480–767 px: celular amplo com formulários de uma coluna.
- 768–1023 px: sidebar em drawer e grades de duas colunas quando couberem.
- 1024–1439 px: sidebar permanente e dashboard de alta densidade.
- 1440 px ou mais: conteúdo limitado a 1540 px e espaçamento ampliado.

Tabelas viram cartões abaixo de 768 px. Formulários têm controles de pelo menos 42 px, rodapé de ações fixo
no celular e modais não são usados nos fluxos principais. Gráficos usam contêiner responsivo.

## Validação realizada

Playwright executou 10 testes em 320×568, 390×844, 768×1024, 1366×768 e 1920×1080. Foram validados login,
cadastro, ausência de rolagem horizontal, visibilidade e área mínima do botão principal. Imagens de referência
ficam em `apps/web/tests/responsive.spec.ts-snapshots/` com tolerância de 1%.

As demais resoluções solicitadas são cobertas pelos mesmos intervalos CSS, mas não foram executadas neste host.
Zoom de navegador e aumento de fonte exigem uma rodada manual complementar.
