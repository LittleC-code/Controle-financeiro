# Frontend

O frontend usa React, Vite e TypeScript estrito. React Router organiza as páginas; TanStack Query mantém
cache efêmero e sincroniza dados do servidor; React Hook Form e Zod validam formulários. Recharts renderiza
os gráficos e Lucide fornece ícones acessíveis.

O layout autenticado possui sidebar permanente no desktop, drawer em tablet e barra inferior no celular.
Tema e ocultação de valores são preferências locais não sensíveis. Não há dados financeiros simulados na
aplicação: estados vazios são exibidos até a API retornar registros.

A PWA usa atualização sob controle do usuário e cacheia somente arquivos estáticos. Chamadas autenticadas,
tokens, relatórios e dados financeiros não possuem regra de runtime cache.
