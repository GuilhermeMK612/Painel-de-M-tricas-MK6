# Painel de Métricas — Pré-vendas MK6

Painel de métricas de pré-vendas (SDRs) da MK6, publicado no GitHub Pages a partir deste repositório. O dono é o Guilherme, Head de Pré-vendas. Responda e escreva em português do Brasil.

## Regras de trabalho

- Faça exatamente o que for pedido, sem extras nem mudanças por conta própria.
- Não altere o visual nem tire funcionalidades sem pedido explícito.
- Nunca troque números reais por números de exemplo.
- Cada push na branch `main` republica o site no GitHub Pages. Junte as mudanças de um pedido num commit só.
- O repositório é público: não coloque senhas, tokens ou dados pessoais além dos que o painel já mostra.

## Como o projeto funciona

- `index.html` (raiz) carrega `motor/motor.css`, `motor/d3.v7.9.0.min.js` e `motor/motor.js`.
- `painel/` tem o painel em si: `index.html` (fragmento, montado dentro de `#dash-root`), `estilo.css`, `calculos.js`, `painel.js` e `editor.js`.
  - Esses arquivos vieram do painel original feito no Claude (tipo de artifact "Data") e usam a API `dash`: `dash.calc`, `dash.data`, `dash.draw`, `dash.params`, `dash.setParams` e `dash.onData`.
  - Para gravar, usam `claude.use('db')` e depois `db.doc(caminho).set(dados)` ou `.delete()`.
  - Regra de desenho: os scripts só escrevem dentro de elementos `data-draw`. Fora deles, apenas ouvem eventos e mudam class, hidden, disabled, value ou aria-*.
- `motor/motor.js` substitui o motor do Claude.
  - Implementa essa API: recalcula os `dash.calc`, redesenha cada `data-draw` quando muda algum dado que ele leu ou a largura, e cuida dos filtros.
  - Repositório: lido de `config.json` (`owner`, `repo`, `branch`); em branco, descoberto pelo endereço `dono.github.io/repositorio`. Sem repositório identificado, o painel fica somente leitura.
  - Leitura: `dados/periodos.json` e `dados/linhas.json` pela API do GitHub (contents, na branch configurada), para ver sempre a versão mais nova. Se falhar, lê os arquivos do próprio site.
  - Gravação: `db.doc(caminho).set/delete` aplica a mudança na tela na hora e entra numa fila. Após 700 ms sem novas gravações, a fila vira um único commit em `dados/*.json` (API Git Data: ref, tree, commit, PATCH do ref sem force), aplicado sobre a versão mais nova dos arquivos; em conflito, refaz até 3 vezes. Um aviso `.motor-aviso` no canto mostra "Salvando…", "Salvo no GitHub" ou o erro com botão "Tentar de novo".
  - Token: fine-grained do GitHub com Contents: Read and write, pedido com `prompt` e guardado no localStorage, na chave `mk6-painel-token-github`. Token recusado (401) é apagado.
  - Caminhos aceitos: `data/painel/linhas/<id>` → `dados/linhas.json`; `data/painel/periodos/<id>` → `dados/periodos.json`.
  - Se o painel usar uma função do `dash` que ainda não existe aqui, acrescente-a ao motor.
- `dados/` traz os números, um item por objeto, ordenados por `id`, com indentação de 1 espaço:
  - `periodos.json`: `{id: "AAAA-MM-DD_AAAA-MM-DD", periodo_inicio, periodo_fim, caixa_coletado}`;
  - `linhas.json`: `{id: "<periodo>~NN", periodo, pre_vendas, origem, canal, leads, agendamentos, comparecimentos, pitchs, vendas, faturamento, pitch_informado}`;
  - `params.json`: filtros iniciais.
  - `diario.json`: `{id: "AAAA-MM-DD~<pré-vendas>", data, pre_vendas, leads, agendamentos, comparecimentos, pitchs, vendas, faturamento, no_shows, reagendamentos, desmarcadas}` — números do CRM dia a dia por pré-vendas (só os funis e SDRs do painel; faturamento = caixa). Alimenta a comparação com o mês anterior, a evolução diária e o no-show. Somado no mês, bate com as linhas do mês.
  - `metas.json`: `{id: "<periodo>~<pré-vendas ou empresa>", periodo, escopo: "empresa"|"pre_vendas", pre_vendas, metrica: "caixa", alvo}` — metas de caixa do CRM. O ritmo conta dias úteis (segunda a sexta).
  - `diario.json` e `metas.json` são opcionais para o motor: se faltarem, o painel abre sem essas partes.

## Onde ficam os números

- O Guilherme lança e corrige os números pelo próprio site, na seção 09 "Atualizar dados", com o token. Cada salvamento é um commit em `dados/`.
- Antes de mexer em `dados/*.json` por aqui, faça `git pull`: o site grava nesses arquivos e o repositório pode estar à frente. Para correções de números, prefira orientar o uso do editor do site.
- Regras de negócio:
  - Farmer fica fora do funil: a venda e o caixa entram no total, mas não nas taxas.
  - A taxa de conversão é vendas ÷ comparecimentos.
  - "Isca Gratuita" é o canal da origem E-book.

## Testar antes de publicar

- Rode `python3 -m http.server` na raiz e abra `http://localhost:8000`. Fora do `github.io` e com `config.json` em branco, o painel abre somente leitura, com os números de `dados/`.
- Para testar a gravação sem tocar no repositório real, simule a API do GitHub (por exemplo, com `page.route` do Playwright) e preencha `config.json` só no teste.
- Confira no navegador: botões de mês, filtro da visão geral, abas de funil, rankings e, na seção 09, salvar e recarregar.
