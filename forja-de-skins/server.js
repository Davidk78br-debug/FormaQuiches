// Servidor da Forja de Skins: entrega a página e repassa os pedidos ao Claude.
// A chave da API fica só aqui no servidor (variável ANTHROPIC_API_KEY).
//
//   npm install
//   ANTHROPIC_API_KEY=sk-ant-... npm start
//   abra http://localhost:3000

import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { buildPrompt, MAX_BASE, MAX_IDEIA } from "./public/prompt.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, "public");
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.SKIN_MODEL || "claude-opus-5-5";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

let client = null;
function getClient() {
  // Criado só no primeiro pedido, para a página abrir mesmo sem chave configurada.
  client ??= new Anthropic();
  return client;
}

function sendJson(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(data));
}

async function readJson(req, limit = 64 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error("Pedido grande demais."), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw Object.assign(new Error("JSON inválido."), { status: 400 });
  }
}

// Traduz os erros do SDK para mensagens que fazem sentido na tela.
function describeError(err) {
  if (err instanceof Anthropic.AuthenticationError) return { status: 500, code: "chave", message: "A chave da API é inválida. Confira ANTHROPIC_API_KEY." };
  if (err instanceof Anthropic.PermissionDeniedError) return { status: 500, code: "chave", message: "Esta chave da API não tem acesso ao modelo." };
  if (err instanceof Anthropic.RateLimitError) return { status: 429, code: "limite", message: "Limite de uso da API atingido. Tente de novo em instantes." };
  if (err instanceof Anthropic.BadRequestError) return { status: 400, code: "falha", message: "A API recusou o pedido: " + err.message };
  if (err instanceof Anthropic.APIConnectionError) return { status: 502, code: "conexao", message: "Sem conexão com a API do Claude." };
  if (err instanceof Anthropic.APIError) return { status: 502, code: "falha", message: `Erro da API (${err.status ?? "?"}).` };
  if (/api key|apiKey|authentication/i.test(String(err?.message))) {
    return { status: 500, code: "chave", message: "Configure a variável ANTHROPIC_API_KEY antes de iniciar o servidor." };
  }
  return { status: 500, code: "falha", message: "Algo deu errado ao gerar a skin." };
}

// POST /api/gerar  { ideia, base?, qualidade? }
// Responde com o texto da skin em streaming (text/plain), no formato de prompt.js.
// Erros depois que o texto começou chegam como uma linha "!!ERRO:<código>:<mensagem>".
async function gerar(req, res) {
  const body = await readJson(req);
  const ideia = String(body.ideia ?? "").trim().slice(0, MAX_IDEIA);
  const base = typeof body.base === "string" ? body.base.slice(0, MAX_BASE) : "";
  const alta = body.qualidade === "alta";
  if (!ideia) return sendJson(res, 400, { code: "vazio", erro: "Descreva a skin que você quer." });

  let api;
  try {
    api = getClient();
  } catch (err) {
    const e = describeError(err);
    return sendJson(res, e.status, { code: e.code, erro: e.message });
  }

  const { system, user } = buildPrompt({ ideia, base });
  const stream = api.beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    // Opus 5.5 pensa sempre (adaptive); o esforço controla quanto.
    output_config: { effort: alta ? "high" : "medium" },
    // Se o modelo principal recusar, a API tenta um modelo de reserva na mesma chamada.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: [{ role: "user", content: user }],
  });

  // Se a pessoa fechar a página ou apertar "Parar", interrompe a geração.
  res.on("close", () => {
    if (!res.writableFinished) stream.abort();
  });

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    res.writeHead(200, {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    });
  };
  stream.on("text", (delta) => {
    start();
    res.write(delta);
  });

  try {
    const msg = await stream.finalMessage();
    start();
    if (msg.stop_reason === "refusal") res.write("\n!!ERRO:recusado:O pedido foi recusado. Tente descrever de outro jeito.\n");
    else if (msg.stop_reason === "max_tokens") res.write("\n!!ERRO:cortado:A resposta ficou longa demais e foi cortada.\n");
    res.end();
  } catch (err) {
    if (err instanceof Anthropic.APIUserAbortError || res.destroyed) return;
    const e = describeError(err);
    console.error("[gerar]", err?.message || err);
    if (!started) sendJson(res, e.status, { code: e.code, erro: e.message });
    else res.end(`\n!!ERRO:${e.code}:${e.message}\n`);
  }
}

// A página é escrita só com o conteúdo (como os Artifacts do Claude);
// aqui ela ganha o esqueleto HTML completo.
async function servePage(res) {
  const content = await readFile(path.join(PUBLIC, "index.html"), "utf8");
  const html = content.trimStart().toLowerCase().startsWith("<!doctype")
    ? content
    : `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style></head><body>\n${content}\n</body></html>`;
  res.writeHead(200, { "content-type": TYPES[".html"], "cache-control": "no-cache" });
  res.end(html);
}

async function serveStatic(res, urlPath) {
  const file = path.normalize(path.join(PUBLIC, decodeURIComponent(urlPath)));
  if (!file.startsWith(PUBLIC + path.sep)) return sendJson(res, 403, { erro: "Proibido." });
  try {
    const data = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
    res.end(data);
  } catch {
    sendJson(res, 404, { erro: "Não encontrado." });
  }
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  try {
    if (req.method === "POST" && pathname === "/api/gerar") return await gerar(req, res);
    if (req.method !== "GET" && req.method !== "HEAD") return sendJson(res, 405, { erro: "Método não permitido." });
    if (pathname === "/" || pathname === "/index.html") return await servePage(res);
    return await serveStatic(res, pathname);
  } catch (err) {
    if (!res.headersSent) sendJson(res, err.status || 500, { code: "falha", erro: err.status ? err.message : "Erro interno." });
    else res.end();
  }
});

server.listen(PORT, () => {
  console.log(`Forja de Skins em http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.log("Aviso: ANTHROPIC_API_KEY não está definida; a geração com IA vai falhar até você configurá-la.");
  }
});
