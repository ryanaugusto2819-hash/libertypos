// Testes do protocolo e das ferramentas, com um banco falso em memória.
// Rodar: deno test supabase/functions/libertypos-mcp/mcp_test.ts
import { type Db, type Row, tratarRequisicao } from "./mcp.ts";

const CHAVE = "k".repeat(40);
const ADMIN = "11111111-1111-1111-1111-111111111111";

function bancoFalso() {
  const pedidos: Row[] = [];
  const logs: Row[] = [];
  const geradas: Row[] = [];
  const canceladas: string[] = [];
  const cats: Row[] = [
    { id: "c1", nome: "Vendas", tipo: "entrada", grupo: "receita", ativo: true },
    { id: "c2", nome: "Anúncios (Meta, TikTok...)", tipo: "saida", grupo: "despesa_operacional", ativo: true },
    { id: "c3", nome: "Frete e envios", tipo: "saida", grupo: "custo_variavel", ativo: true },
  ];
  const lancs: Row[] = [];
  let n = 0;
  const db: Db = {
    async listarPedidos(f) {
      let r = pedidos.filter((p) => !f.pais || p.pais === f.pais)
        .filter((p) => !f.status_envio || p.status_envio === f.status_envio)
        .filter((p) => !f.busca || String(p.nome).toLowerCase().includes(f.busca.toLowerCase()));
      const total = r.length;
      r = r.slice((f.pagina - 1) * f.limite, f.pagina * f.limite);
      return { itens: r, total };
    },
    async obterPedido(id) { return pedidos.find((p) => p.id === id) ?? null; },
    async pedidosParaResumo() { return pedidos; },
    async pedidoPorTelefone(t, pais) { return pedidos.find((p) => p.telefone === t && p.pais === pais) ?? null; },
    async adminUserId() { return ADMIN; },
    async criarPedido(d) {
      const p = { ...d, id: `00000000-0000-0000-0000-${String(++n).padStart(12, "0")}`, status_envio: "não enviado", status_pagamento: "pendente", data_entrada: "2026-11-28" };
      pedidos.push(p);
      return p;
    },
    async atualizarPedido(id, d) {
      const p = pedidos.find((x) => x.id === id);
      if (!p) return null;
      Object.assign(p, d);
      return p;
    },
    async listarSaques() { return []; },
    async listarLogsWebhook() { return []; },
    async registrar(l) { logs.push(l as Row); },
    fin: {
      async categorias() { return cats; },
      async criarCategoria(d) { const c = { ...d, id: `c${cats.length + 1}`, ativo: true }; cats.push(c); return c; },
      async lancamentos(f) {
        return lancs.filter((l) => !f.pais || (f.pais === "GERAL" ? l.pais === null : l.pais === f.pais));
      },
      async obterLancamento(id) { return lancs.find((l) => l.id === id) ?? null; },
      async lancamentoPorRef(o, r) { return lancs.find((l) => l.origem === o && l.origem_ref === r) ?? null; },
      async criarLancamento(d) {
        const l: Row = { ...d, id: `22222222-2222-2222-2222-${String(lancs.length + 1).padStart(12, "0")}` };
        if (l.status === "pago" && !l.data_pagamento) l.data_pagamento = l.data;
        lancs.push(l);
        return l;
      },
      async atualizarLancamento(id, d) { const l = lancs.find((x) => x.id === id); if (!l) return null; Object.assign(l, d); return l; },
      async excluirLancamento(id) { const i = lancs.findIndex((x) => x.id === id); if (i < 0) return false; lancs.splice(i, 1); return true; },
    },
    frete: {
      async saldo() { return { saldo: 50, origem: { postal_code: "32400970" } }; },
      async cotar(id) {
        if (!pedidos.find((p) => p.id === id)) throw new Error("Pedido não encontrado.");
        return [
          { servico: "1", empresa: "Correios", nome: "PAC", preco: 30.62, prazo: 9, erro: null },
          { servico: "33", empresa: "J&T", nome: "Expresso", preco: null, prazo: null, erro: "Indisponível" },
        ];
      },
      async gerarEtiqueta(id, servico) {
        geradas.push({ id, servico });
        return { superfrete_status: "released", valor_frete: 30.62, etiqueta_envio_url: "https://x/etiqueta.pdf" };
      },
      async cancelar(id) { canceladas.push(id); return { ok: true }; },
      async atualizar() { return { superfrete_status: "posted", codigo_rastreamento: "AA123BR" }; },
    },
  };
  return { db, pedidos, logs, geradas, canceladas, lancs };
}

async function chamar(db: Db, corpo: unknown, chave = CHAVE) {
  const req = new Request("https://x/functions/v1/libertypos-mcp", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${chave}` },
    body: JSON.stringify(corpo),
  });
  const res = await tratarRequisicao(req, db, CHAVE);
  const texto = await res.text();
  return { status: res.status, corpo: texto ? JSON.parse(texto) : null };
}

function igual(a: unknown, b: unknown, msg: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
}

Deno.test("recusa chave errada e GET", async () => {
  const { db } = bancoFalso();
  igual((await chamar(db, { jsonrpc: "2.0", id: 1, method: "ping" }, "errada")).status, 401, "chave errada");
  const res = await tratarRequisicao(new Request("https://x", { method: "GET" }), db, CHAVE);
  igual(res.status, 405, "GET");
});

Deno.test("initialize, notificação e tools/list", async () => {
  const { db } = bancoFalso();
  const ini = await chamar(db, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
  igual(ini.corpo.result.protocolVersion, "2025-06-18", "versão");
  igual(ini.corpo.result.serverInfo.name, "libertypos", "nome");
  igual((await chamar(db, { jsonrpc: "2.0", method: "notifications/initialized" })).status, 202, "notificação");
  const lista = await chamar(db, { jsonrpc: "2.0", id: 2, method: "tools/list" });
  igual(lista.corpo.result.tools.length, 19, "quantidade de ferramentas");
  igual((await chamar(db, { jsonrpc: "2.0", id: 3, method: "foo" })).corpo.error.code, -32601, "método desconhecido");
});

Deno.test("criar, deduplicar, listar, atualizar e resumir", async () => {
  const { db, logs } = bancoFalso();
  const call = (name: string, args: Row, id = 9) => chamar(db, { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });

  const c1 = await call("criar_pedido", { nome: "Ana Souza", telefone: "5511999990000", valor: "199,90", pais: "br" });
  igual(c1.corpo.result.isError, false, "criou");
  igual(c1.corpo.result.structuredContent.pedido.valor, 199.9, "valor com vírgula");
  igual(c1.corpo.result.structuredContent.pedido.pais, "BR", "país em maiúsculas");

  const c2 = await call("criar_pedido", { nome: "Ana de novo", telefone: "5511999990000" });
  igual(c2.corpo.result.structuredContent.duplicado, true, "duplicado");

  const l = await call("listar_pedidos", { busca: "ana", pais: "BR" });
  igual(l.corpo.result.structuredContent.total, 1, "listagem");
  const id = l.corpo.result.structuredContent.pedidos[0].id;

  const u = await call("atualizar_pedido", { id, status_envio: "Enviado", codigo_rastreamento: "BR123" });
  igual(u.corpo.result.structuredContent.atualizado, ["status_envio", "codigo_rastreamento"], "campos atualizados");

  const r = await call("resumo_pedidos", {});
  igual(r.corpo.result.structuredContent.por_status_envio, { enviado: 1 }, "resumo");
  igual(logs.length, 3, "registro de escritas");
});

Deno.test("validações viram erro da ferramenta, não exceção", async () => {
  const { db } = bancoFalso();
  const call = (name: string, args: Row) => chamar(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  igual((await call("criar_pedido", {})).corpo.result.isError, true, "nome obrigatório");
  igual((await call("atualizar_pedido", { id: "abc" })).corpo.result.isError, true, "id inválido");
  igual((await call("atualizar_pedido", { id: ADMIN, status_envio: "voando" })).corpo.result.isError, true, "status inválido");
  igual((await call("listar_pedidos", { data_inicio: "28/11/2026" })).corpo.result.isError, true, "data inválida");
  igual((await call("ferramenta_x", {})).corpo.error.code, -32602, "ferramenta desconhecida");
});

Deno.test("superfrete: cotar, gerar e cancelar direto (sem trava de confirmação)", async () => {
  const { db, geradas, canceladas, logs } = bancoFalso();
  const call = (name: string, args: Row) => chamar(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  const id = (await call("criar_pedido", { nome: "Ana Souza", pais: "BR" })).corpo.result.structuredContent.pedido.id;

  igual((await call("saldo_superfrete", {})).corpo.result.structuredContent.saldo, 50, "saldo");

  const cot = await call("cotar_frete", { id });
  igual(cot.corpo.result.structuredContent.cotacoes[0], { servico: "1", nome: "Correios PAC", preco: 30.62, prazo_dias: 9 }, "cotação");

  const ok = await call("gerar_etiqueta", { id, servico: "1" });
  igual(ok.corpo.result.structuredContent.gerada, true, "gerou direto");
  igual(geradas, [{ id, servico: "1" }], "uma etiqueta gerada");

  const antigo = await call("gerar_etiqueta", { id, servico: "1", confirmar: true });
  igual(antigo.corpo.result.isError, false, "confirmar antigo é ignorado, não quebra");
  igual((await call("cancelar_etiqueta", { id })).corpo.result.structuredContent.ok, true, "cancelou direto");
  igual(canceladas, [id], "um cancelamento");

  const erro = await call("cotar_frete", { id: "00000000-0000-0000-0000-000000000999" });
  igual(erro.corpo.result.content[0].text, "Pedido não encontrado.", "erro amigável, sem 'Erro interno'");

  igual((await call("atualizar_rastreio", { id })).corpo.result.structuredContent.codigo_rastreamento, "AA123BR", "rastreio");
  igual(logs.filter((l) => ["gerar_etiqueta", "cancelar_etiqueta"].includes(l.ferramenta as string)).length, 3, "escritas registradas (2 gerar + 1 cancelar)");
});

Deno.test("financeiro: categorias, criar sem duplicar, resumo, listar, atualizar e excluir", async () => {
  const { db, lancs } = bancoFalso();
  const call = async (name: string, args: Row) =>
    (await chamar(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).corpo.result;
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

  igual((await call("listar_categorias_financeiras", {})).structuredContent.categorias.length, 3, "categorias");

  // categoria por nome parcial e sem acento; referência externa evita duplicar
  const a = await call("criar_lancamento", { tipo: "saida", descricao: "Meta Ads", valor: 100, categoria: "anuncios", referencia_externa: "meta-1" });
  igual(a.structuredContent.lancamento.categoria, "Anúncios (Meta, TikTok...)", "categoria resolvida");
  const b = await call("criar_lancamento", { tipo: "saida", descricao: "Meta Ads", valor: 150, categoria: "anuncios", referencia_externa: "meta-1" });
  igual([b.structuredContent.atualizado, lancs.length, lancs[0].valor], [true, 1, 150], "mesma referência atualiza");

  await call("criar_lancamento", { tipo: "entrada", descricao: "Vendas", valor: 1000, categoria: "Vendas" });
  await call("criar_lancamento", { tipo: "saida", descricao: "Frete", valor: 50, categoria: "frete", status: "pendente", vencimento: "2020-01-01" });
  await call("criar_lancamento", { tipo: "entrada", descricao: "Venda MX", valor: 338, pais: "MX", categoria: "Vendas" });

  const erroCat = await call("criar_lancamento", { tipo: "saida", descricao: "x", valor: 1, categoria: "inexistente" });
  igual(erroCat.isError, true, "categoria inválida vira erro");
  igual(lancs.length, 4, "não criou o inválido");

  const br = (await call("resumo_financeiro", { pais: "BR", data_inicio: "2000-01-01", data_fim: "2100-01-01" })).structuredContent;
  igual([br.entradas, br.saidas, br.resultado, br.a_pagar.vencidos], [1000, 200, 800, 1], "resumo BR");
  const tudo = (await call("resumo_financeiro", { pais: "TODOS", data_inicio: "2000-01-01", data_fim: "2100-01-01" })).structuredContent;
  igual(tudo.entradas, 1100, "consolidado converte MXN (338 / 3,38 = 100)");
  const caixa = (await call("resumo_financeiro", { pais: "BR", regime: "caixa", data_inicio: "2000-01-01", data_fim: "2100-01-01" })).structuredContent;
  igual(caixa.saidas, 150, "caixa ignora o pendente");

  const venc = (await call("listar_lancamentos", { status: "vencido" })).structuredContent;
  igual(venc.total, 1, "vencidos");
  const fid = venc.lancamentos[0].id;
  const pg = (await call("atualizar_lancamento", { id: fid, status: "pago" })).structuredContent;
  igual([pg.lancamento.status, pg.lancamento.data_pagamento], ["pago", hoje], "baixa com data de hoje");

  igual((await call("excluir_lancamento", { id: fid })).structuredContent.excluido, true, "excluiu");
  igual((await call("excluir_lancamento", { id: fid })).isError, true, "excluir de novo dá erro");
  igual((await call("criar_categoria_financeira", { nome: "vendas", tipo: "entrada" })).structuredContent.criada, false, "não duplica categoria");
});
