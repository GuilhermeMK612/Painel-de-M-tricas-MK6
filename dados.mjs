/*
 * Dados do Painel de Métricas MK6 (Netlify Function).
 *
 * GET  /api/dados  → devolve { periodos, linhas } salvos no armazenamento do Netlify (Netlify Blobs).
 *                    Enquanto nada foi salvo pelo editor, devolve os arquivos iniciais de /dados.
 * POST /api/dados  → grava uma alteração feita na seção "Atualizar dados" do painel.
 *                    Exige a senha definida na variável de ambiente EDITOR_SENHA do Netlify.
 *                    Corpo: { "acao": "set" | "delete", "caminho": "data/painel/linhas/<id>", "dados": {…} }
 */
import { getStore } from "@netlify/blobs";
import { timingSafeEqual } from "node:crypto";

const COLECOES = {
  "data/painel/linhas": "linhas",
  "data/painel/periodos": "periodos",
};
const ARQUIVOS_INICIAIS = {
  linhas: "/dados/linhas.json",
  periodos: "/dados/periodos.json",
};
const TAMANHO_MAXIMO = 20000;

function resposta(corpo, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function senhaConfere(recebida, correta) {
  const a = Buffer.from(String(recebida || ""), "utf8");
  const b = Buffer.from(String(correta), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

function porId(a, b) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

async function carregar(loja, nome, req) {
  const salvo = await loja.get(nome, { type: "json" });
  if (Array.isArray(salvo)) return salvo;
  const r = await fetch(new URL(ARQUIVOS_INICIAIS[nome], req.url));
  if (!r.ok) throw new Error(`Arquivo inicial ${ARQUIVOS_INICIAIS[nome]}: ${r.status}`);
  return r.json();
}

export default async (req) => {
  const loja = getStore({ name: "painel-metricas", consistency: "strong" });

  if (req.method === "GET") {
    const [periodos, linhas] = await Promise.all([carregar(loja, "periodos", req), carregar(loja, "linhas", req)]);
    return resposta({ periodos, linhas });
  }

  if (req.method !== "POST") return resposta({ erro: "Método não permitido." }, 405);

  const senha = process.env.EDITOR_SENHA;
  if (!senha) return resposta({ erro: "A senha de edição (EDITOR_SENHA) não foi configurada no Netlify." }, 403);
  if (!senhaConfere(req.headers.get("x-senha"), senha)) return resposta({ erro: "Senha incorreta." }, 401);

  const texto = await req.text();
  if (texto.length > TAMANHO_MAXIMO) return resposta({ erro: "Pedido grande demais." }, 413);
  let pedido;
  try { pedido = JSON.parse(texto); } catch { return resposta({ erro: "Pedido inválido." }, 400); }

  const { acao, caminho, dados } = pedido || {};
  const corte = typeof caminho === "string" ? caminho.lastIndexOf("/") : -1;
  const nome = corte > 0 ? COLECOES[caminho.slice(0, corte)] : undefined;
  const id = corte > 0 ? caminho.slice(corte + 1) : "";
  if (!nome || !id || id.length > 200) return resposta({ erro: "Caminho inválido." }, 400);
  if (acao !== "set" && acao !== "delete") return resposta({ erro: "Ação inválida." }, 400);
  if (acao === "set" && (!dados || typeof dados !== "object" || Array.isArray(dados))) return resposta({ erro: "Dados inválidos." }, 400);

  const lista = await carregar(loja, nome, req);
  const resto = lista.filter((d) => d && d.id !== id);
  const nova = acao === "delete" ? resto : resto.concat([{ ...dados, id }]);
  nova.sort(porId);
  await loja.setJSON(nome, nova);
  return resposta({ ok: true });
};

export const config = { path: "/api/dados" };
