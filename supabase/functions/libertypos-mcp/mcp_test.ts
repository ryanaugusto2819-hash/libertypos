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
    { id: "c1", nome: "Recebimento de pedidos", tipo: "entrada", ativo: true, conta_no_lucro: true },
    { id: "c2", nome: "Tráfego (anúncios)", tipo: "saida", ativo: true, conta_no_lucro: true },
    { id: "c3", nome: "Frete e envio", tipo: "saida", ativo: true, conta_no_lucro: true },
    { id: "c4", nome: "Retiradas dos sócios", tipo: "saida", ativo: true, conta_no_lucro: false },
  ];
  const lancs: Row[] = [];
  const taxas: Record<string, number> = { MX: 50, BR: 50 };
  const prods: Row[] = [
    { id: "p1", pais: "MX", nome: "MenoVita", descricao: "Emagrecimento", padrao: "emagrecimento", prioridade: 1, estoque: 100, ativo: true },
    { id: "p2", pais: "MX", nome: "VigorMax", descricao: "Caps Adulto", padrao: "capsulas", prioridade: 2, estoque: 50, ativo: true },
  ];
  const leadsDia: Row[] = [];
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
      async pedidos(pais) { return pedidos.filter((p) => p.pais === pais); },
      async taxa(pais) { return taxas[pais]; },
      async salvarTaxa(pais, t) { taxas[pais] = t; },
      async produtos(pais) { return prods.filter((x) => !pais || x.pais === pais); },
      async atualizarEstoque(id, n, origem) { const x = prods.find((y) => y.id === id); if (!x) return null; x.estoque = n; x.estoque_atualizado_por = origem; return x; },
      async salvarLeads(l) {
        const i = leadsDia.findIndex((x) => x.data === l.data && x.produto_id === l.produto_id);
        if (i >= 0) leadsDia[i] = l; else leadsDia.push(l);
      },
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
  return { db, pedidos, logs, geradas, canceladas, lancs, taxas, prods, leadsDia };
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
  igual(lista.corpo.result.tools.length, 23, "quantidade de ferramentas");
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

Deno.test("financeiro: lançar, não duplicar, resumo com lucro estimado e real, listar, atualizar e excluir", async () => {
  const { db, lancs, pedidos } = bancoFalso();
  const call = async (name: string, args: Row) =>
    (await chamar(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).corpo.result;
  const P = (i: number) => `00000000-0000-0000-0000-9${String(i).padStart(11, "0")}`;
  // 50.000 MXN faturados em dez/26 (um cancelado não conta), 1 pedido do Brasil
  pedidos.push(
    { id: P(1), nome: "Ana", valor: 30000, pais: "MX", data_entrada: "2026-12-05", data_pagamento: "2026-12-10", status_pagamento: "pago", status_envio: "entregue" },
    { id: P(2), nome: "Beto", valor: 20000, pais: "MX", data_entrada: "2026-12-06", data_pagamento: null, status_pagamento: "pendente", status_envio: "enviado" },
    { id: P(3), nome: "Caio", valor: 9999, pais: "MX", data_entrada: "2026-12-07", data_pagamento: null, status_pagamento: "pendente", status_envio: "cancelado" },
    { id: P(4), nome: "Duda", valor: 500, pais: "BR", data_entrada: "2026-12-07", data_pagamento: null, status_pagamento: "pendente", status_envio: "enviado" },
  );

  igual((await call("listar_categorias_financeiras", {})).structuredContent.categorias.length, 4, "categorias");
  igual((await call("criar_lancamento", { tipo: "saida", descricao: "x", valor: 1 })).isError, true, "país é obrigatório");

  const a = await call("criar_lancamento", { tipo: "saida", pais: "MX", descricao: "Meta", valor: 4000, categoria: "trafego", plataforma: "Meta Ads", data: "2026-12-05", referencia_externa: "meta-1" });
  igual([a.structuredContent.lancamento.categoria, a.structuredContent.lancamento.plataforma, a.structuredContent.lancamento.moeda], ["Tráfego (anúncios)", "Meta Ads", "MXN"], "saída com categoria e plataforma");
  const b = await call("criar_lancamento", { tipo: "saida", pais: "MX", descricao: "Meta", valor: 5000, categoria: "trafego", plataforma: "Meta Ads", data: "2026-12-05", referencia_externa: "meta-1" });
  igual([b.structuredContent.atualizado, lancs.length, lancs[0].valor], [true, 1, 5000], "mesma referência atualiza");

  await call("criar_lancamento", { tipo: "saida", pais: "MX", descricao: "Skydropx", valor: 10000, categoria: "Frete", plataforma: "Skydropx", data: "2026-12-08" });
  await call("criar_lancamento", { tipo: "saida", pais: "MX", descricao: "Retirada", valor: 2000, categoria: "Retiradas", data: "2026-12-09" });
  const e = await call("criar_lancamento", { tipo: "entrada", pais: "MX", descricao: "OXXO Ana", valor: 30000, pedido_id: P(1), data: "2026-12-10" });
  igual([e.structuredContent.lancamento.categoria, e.structuredContent.lancamento.pedido.nome], ["Recebimento de pedidos", "Ana"], "entrada ligada ao pedido");

  igual((await call("criar_lancamento", { tipo: "entrada", pais: "MX", descricao: "x", valor: 1, pedido_id: P(4) })).isError, true, "pedido de outro país");
  igual((await call("criar_lancamento", { tipo: "entrada", pais: "MX", descricao: "x", valor: 1, plataforma: "XPag" })).isError, true, "plataforma só em saída");
  igual((await call("criar_lancamento", { tipo: "saida", pais: "MX", descricao: "x", valor: 1, categoria: "inexistente" })).isError, true, "categoria inválida");
  igual(lancs.length, 4, "não criou os inválidos");

  const r = (await call("resumo_financeiro", { pais: "MX", data_inicio: "2026-12-01", data_fim: "2026-12-31" })).structuredContent;
  igual([r.caixa.entrou, r.caixa.saiu, r.caixa.saldo], [30000, 17000, 13000], "caixa");
  igual([r.faturamento.valor, r.faturamento.pedidos, r.recebimento_estimado], [50000, 2, 25000], "faturamento sem o cancelado e estimativa 50%");
  igual([r.custos, r.retiradas, r.lucro_estimado.valor, r.lucro_real.valor], [15000, 2000, 10000, 15000], "lucro estimado e real (retirada fora)");
  igual([r.trafego.valor, r.trafego.roas, r.conferencia_pedidos_pagos_no_periodo], [5000, 10, 30000], "tráfego, ROAS e conferência");

  await call("definir_taxa_recebimento", { pais: "MX", taxa: 40 });
  const r2 = (await call("resumo_financeiro", { pais: "MX", data_inicio: "2026-12-01", data_fim: "2026-12-31" })).structuredContent;
  igual([r2.recebimento_estimado, r2.lucro_estimado.valor], [20000, 5000], "nova taxa: 50.000 × 40% − 15.000");

  const saidas = (await call("listar_lancamentos", { pais: "MX", tipo: "saida", plataforma: "meta ads" })).structuredContent;
  igual([saidas.total, saidas.totais.saidas], [1, 5000], "filtro por plataforma");
  const fid = saidas.lancamentos[0].id;
  const at = (await call("atualizar_lancamento", { id: fid, plataforma: "TikTok Ads", valor: 6000 })).structuredContent;
  igual([at.lancamento.plataforma, at.lancamento.valor], ["TikTok Ads", 6000], "atualizou");

  igual((await call("excluir_lancamento", { id: fid })).structuredContent.excluido, true, "excluiu");
  igual((await call("excluir_lancamento", { id: fid })).isError, true, "excluir de novo dá erro");
  igual((await call("criar_categoria_financeira", { nome: "recebimento de pedidos", tipo: "entrada" })).structuredContent.criada, false, "não duplica categoria");
});

Deno.test("produtos: estoque com a enviar, ajuste, leads e produto no gasto", async () => {
  const { db, pedidos, prods, leadsDia, lancs } = bancoFalso();
  const call = async (name: string, args: Row) =>
    (await chamar(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).corpo.result;
  pedidos.push(
    { id: "a1", nome: "A", valor: 1500, pais: "MX", produto: "Cápsulas - 3 frascos de 60 cápsulas", quantidade: 3, status_envio: "a enviar", status_pagamento: "pendente", data_entrada: "2026-12-29" },
    { id: "a2", nome: "B", valor: 1000, pais: "MX", produto: "Cápsulas de emagrecimento - 1 frasco", quantidade: 1, status_envio: "não enviado", status_pagamento: "pendente", data_entrada: "2026-12-29" },
    { id: "a3", nome: "C", valor: 1500, pais: "MX", produto: "Cápsulas - 1 frasco de 60 cápsulas", quantidade: 1, status_envio: "enviado", status_pagamento: "pendente", data_entrada: "2026-12-28" },
  );
  const lista = (await call("listar_produtos", { pais: "MX" })).structuredContent.produtos;
  const vigor = lista.find((x: Row) => x.nome === "VigorMax"), meno = lista.find((x: Row) => x.nome === "MenoVita");
  igual([vigor.a_enviar_unidades, vigor.disponivel, meno.a_enviar_unidades, meno.disponivel], [3, 47, 1, 99], "emagrecimento não conta como VigorMax");

  igual((await call("atualizar_estoque", { pais: "MX", produto: "vigormax", ajuste: 500 })).structuredContent.estoque, 550, "ajuste soma");
  igual((await call("atualizar_estoque", { pais: "MX", produto: "VigorMax", estoque: 10 })).structuredContent.estoque, 10, "novo total");
  igual((await call("atualizar_estoque", { pais: "MX", produto: "VigorMax", ajuste: -50 })).isError, true, "não fica negativo");
  igual((await call("atualizar_estoque", { pais: "MX", produto: "VigorMax" })).isError, true, "precisa de estoque ou ajuste");
  igual(prods[1].estoque, 10, "gravou");
  const lote = (await call("atualizar_estoque", { pais: "MX", itens: [{ produto: "VigorMax", estoque: 300 }, { produto: "MenoVita", estoque: 120 }] })).structuredContent;
  igual([lote.atualizados.length, prods[0].estoque, prods[1].estoque, prods[1].estoque_atualizado_por], [2, 120, 300, "bot"], "vários de uma vez");
  igual((await call("atualizar_estoque", { pais: "MX", itens: [{ produto: "VigorMax", estoque: 1 }, { produto: "Nada", estoque: 1 }] })).isError, true, "item inválido");
  igual(prods[1].estoque, 300, "lote inválido não grava nada");

  await call("registrar_leads", { pais: "MX", produto: "MenoVita", data: "2026-12-29", leads: 40 });
  await call("registrar_leads", { pais: "MX", produto: "MenoVita", data: "2026-12-29", leads: 45 });
  igual([leadsDia.length, leadsDia[0].leads], [1, 45], "mesmo dia substitui");
  igual((await call("registrar_leads", { pais: "MX", produto: "Nada", leads: 1 })).isError, true, "produto inexistente");

  const g = await call("criar_lancamento", { tipo: "saida", pais: "MX", descricao: "Meta MenoVita", valor: 800, categoria: "trafego", plataforma: "Meta Ads", produto: "MenoVita" });
  igual([g.structuredContent.lancamento.produto_id, lancs[0].produto_id], ["p1", "p1"], "gasto ligado ao produto");
  igual((await call("criar_lancamento", { tipo: "entrada", pais: "MX", descricao: "x", valor: 1, produto: "MenoVita" })).isError, true, "produto só em saída");
  const at = await call("atualizar_lancamento", { id: lancs[0].id, produto: "" });
  igual(at.structuredContent.lancamento.produto_id, null, "tira o produto");
});
