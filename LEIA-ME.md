# Painel de Métricas — Pré-vendas MK6 (site)

Cópia publicada do painel de métricas de pré-vendas que roda no Claude.
O Netlify publica esta pasta como ela está e cria uma função que lê e grava os números.

## Pastas

- `index.html`: página de entrada do site.
- `painel/`: os arquivos do painel, idênticos aos do Claude: `index.html`, `estilo.css`, `calculos.js`, `painel.js` e `editor.js`.
- `dados/`: os números iniciais. Valem até a primeira gravação pelo editor:
  - `periodos.json`: um item por período (`id` = `AAAA-MM-DD_AAAA-MM-DD`, início, fim e caixa coletado);
  - `linhas.json`: uma linha por pré-vendas × origem em cada período (`periodo` aponta para o `id` do período);
  - `params.json`: filtros iniciais (em branco = abre no período mais recente).
- `netlify/functions/dados.mjs`: a função `/api/dados`. Ela entrega os números ao painel e grava o que é salvo na seção "Atualizar dados" no armazenamento do Netlify (Netlify Blobs), mediante a senha `EDITOR_SENHA`.
- `motor/`: faz o painel rodar fora do Claude. `motor.js` cuida dos cálculos, dos desenhos, dos filtros e das gravações, e `motor.css` da fonte e dos componentes básicos. A biblioteca d3 v7.9.0 vem junto, com a licença dela.
- `package.json`: dependência da função (`@netlify/blobs`).
- `netlify.toml`: diz ao Netlify o que publicar e onde fica a função.

## Como atualizar

- **Números:** na seção 08 "Atualizar dados" do site. Salvar pede a senha de edição uma vez por aparelho. A alteração vale na hora para todos e não gera nova publicação. Depois da primeira gravação, os números ficam no armazenamento do Netlify, e os arquivos de `dados/` deixam de ser usados.
- **Visual e funcionalidades:** peça ao Claude. Ele altera `painel/` ou `motor/` no GitHub, e o Netlify republica em cerca de 1 minuto. Os números salvos não se perdem.
- **Senha:** fica na variável de ambiente `EDITOR_SENHA`, em Project configuration > Environment variables. Depois de trocar a senha, faça um novo deploy.
