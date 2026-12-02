# Painel de Métricas — Pré-vendas MK6 (site)

Cópia publicada do painel de métricas de pré-vendas que roda no Claude.
O site fica no GitHub Pages e os números ficam nos arquivos `dados/` deste repositório.
Quem salva pela seção 09 "Atualizar dados" grava direto nesses arquivos, sem publicar HTML novo.

## Pastas

- `index.html`: página de entrada do site.
- `painel/`: os arquivos do painel, idênticos aos do Claude: `index.html`, `estilo.css`, `calculos.js`, `painel.js` e `editor.js`.
- `dados/`: os números.
  - `periodos.json`: um item por período (`id` = `AAAA-MM-DD_AAAA-MM-DD`, início, fim e caixa coletado);
  - `linhas.json`: uma linha por pré-vendas × origem em cada período (`periodo` aponta para o `id` do período);
  - `params.json`: filtros iniciais (em branco = abre no período mais recente).
- `motor/`: faz o painel rodar fora do Claude. `motor.js` cuida dos cálculos, dos desenhos, dos filtros e das gravações no GitHub, e `motor.css` da fonte e dos componentes básicos. A biblioteca d3 v7.9.0 vem junto, com a licença dela.
- `config.json`: repositório onde o painel grava. Em branco, ele descobre sozinho pelo endereço do GitHub Pages (`dono.github.io/repositorio`). Preencha `owner` e `repo` só se usar outro endereço, e `branch` se não for `main`.
- `.nojekyll`: faz o GitHub Pages publicar os arquivos como estão.

## Como colocar no ar (uma vez)

1. Suba todos os arquivos num repositório do GitHub, na branch `main`.
2. No repositório: Settings > Pages > Build and deployment > Source: **Deploy from a branch**, branch **main**, pasta **/ (root)**. Salve.
3. Em cerca de 1 minuto o site fica em `https://<seu-usuário>.github.io/<nome-do-repositório>/`.

## Token para salvar (uma vez por aparelho)

1. No GitHub: foto do perfil > Settings > Developer settings > Personal access tokens > **Fine-grained tokens** > Generate new token.
2. Repository access: **Only select repositories** e escolha o repositório do painel.
3. Permissions > Repository permissions > **Contents: Read and write**. Não precisa de mais nada.
4. Gere e copie o token. Na primeira vez que salvar no site, ele pede o token; cole ali. Ele fica guardado só naquele navegador.
5. Quem não tem token só visualiza.

## Como atualizar

- **Números:** na seção 09 "Atualizar dados" do site. Ao salvar, o painel recalcula na hora e um aviso no canto confirma "Salvo no GitHub". Cada salvamento vira um commit em `dados/`. Quem abrir ou recarregar o site já vê os números novos.
- **Se aparecer "Não foi salvo no GitHub":** as alterações continuam na tela; confira o token e clique em "Tentar de novo".
- **Visual e funcionalidades:** peça ao Claude. Ele altera `painel/` ou `motor/` no GitHub, e o GitHub Pages republica em cerca de 1 minuto. Os números não se perdem.
- **Histórico:** todo salvamento fica no histórico de commits do repositório, então dá para ver e desfazer qualquer alteração.
