// Métricas por produto, taxas de recebimento, prazos, estoque, transportadoras e estados.
import { type Produto, produtoDoPedido, unidadesDoPedido } from "@/lib/produtos";
import { type PedidoDash, type Periodo, cancelado, diasEntre, dia, noPeriodo, pago } from "./metrics";

export const ENTREGUE = ["entregue", "retirado"];
export const DEVOLUCAO = ["em devolução", "devolvido"];
export const PROBLEMA = ["problema no envio"];
/** Ainda no estoque físico: o pedido não saiu com a transportadora. */
export const A_ENVIAR = ["não enviado", "a enviar", "em separação", "saldo de expedição insuficiente", "sem estoque"];
const NAO_SAIU = [...A_ENVIAR, "cancelado"];

export const saiu = (p: PedidoDash) => !NAO_SAIU.includes(p.status_envio);

/** Gasto de tráfego já filtrado (categoria Tráfego) e leads por dia. */
export interface GastoAds { data: string; valor: number; produto_id: string | null }
export interface LeadDia { data: string; produto_id: string; leads: number }

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Taxa de recebimento: pagos ÷ pedidos que já chegaram ao fim da entrega.
 * Geral = entregues + devolução + problema no envio; Entregues = entregues + devolvidos.
 * Pedido pago entra na base mesmo se o status de envio não tiver sido atualizado.
 */
export function taxasRecebimento(lista: PedidoDash[]) {
  const ok = lista.filter((p) => !cancelado(p));
  const baseGeral = ok.filter((p) => pago(p) || [...ENTREGUE, ...DEVOLUCAO, ...PROBLEMA].includes(p.status_envio));
  const baseEnt = ok.filter((p) => pago(p) || [...ENTREGUE, ...DEVOLUCAO].includes(p.status_envio));
  const pagosG = baseGeral.filter(pago).length, pagosE = baseEnt.filter(pago).length;
  return {
    geral: baseGeral.length ? (pagosG / baseGeral.length) * 100 : null,
    entregues: baseEnt.length ? (pagosE / baseEnt.length) * 100 : null,
    baseGeral: baseGeral.length, baseEntregues: baseEnt.length, pagos: pagosG,
  };
}

/** Dia (no México) em que o rastreio mostrou a entrega. */
function diaEntrega(p: PedidoDash): string | null {
  const em = (p as any).ultima_movimentacao_em as string | null | undefined;
  if (!ENTREGUE.includes(p.status_envio) || !em) return null;
  return new Date(em).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
}

/** Prazos médios em dias: envio (pedido → saiu), entrega estimada pela Skydropx e entrega real. */
export function prazos(lista: PedidoDash[]) {
  const envio: number[] = [], estimado: number[] = [], real: number[] = [];
  for (const p of lista) {
    if (cancelado(p)) continue;
    const ent = dia(p.data_entrada), env = dia(p.data_envio), prev = dia((p as any).previsao_entrega);
    if (ent && env && env >= ent) envio.push(diasEntre(ent, env));
    if (env && prev && prev >= env) estimado.push(diasEntre(env, prev));
    const entrega = diaEntrega(p);
    if (env && entrega && entrega >= env) real.push(diasEntre(env, entrega));
  }
  return { envio: media(envio), estimado: media(estimado), real: media(real), nEnvio: envio.length, nEstimado: estimado.length, nReal: real.length };
}

export interface MetricaProduto {
  id: string;
  nome: string;
  descricao: string | null;
  faturamento: number;
  pedidos: number;
  unidades: number;
  ticket: number;
  gastoAds: number | null;
  cpa: number | null;
  leads: number | null;
  conversao: number | null;
  taxaRecebimento: number | null;
  serie: Map<string, number>;
}

export function porProduto(
  periodoLista: PedidoDash[], produtos: Produto[], gastos: GastoAds[], leads: LeadDia[], periodo: Periodo,
): { itens: MetricaProduto[]; gastoSemProduto: number; gastoTotal: number } {
  const mapa = new Map<string, MetricaProduto>();
  const item = (id: string, nome: string, descricao: string | null) => {
    let it = mapa.get(id);
    if (!it) {
      it = { id, nome, descricao, faturamento: 0, pedidos: 0, unidades: 0, ticket: 0, gastoAds: null, cpa: null, leads: null, conversao: null, taxaRecebimento: null, serie: new Map() };
      mapa.set(id, it);
    }
    return it;
  };
  for (const pr of produtos.filter((x) => x.ativo)) item(pr.id, pr.nome, pr.descricao);
  const listaPorProduto = new Map<string, PedidoDash[]>();
  for (const p of periodoLista) {
    const pr = produtoDoPedido(p.produto, produtos);
    const id = pr?.id ?? `txt:${p.produto || "Não informado"}`;
    if (!listaPorProduto.has(id)) listaPorProduto.set(id, []);
    listaPorProduto.get(id)!.push(p);
    if (cancelado(p)) continue;
    const it = item(id, pr?.nome ?? (p.produto || "Não informado"), pr?.descricao ?? null);
    const v = Number(p.valor) || 0;
    it.faturamento += v;
    it.pedidos += 1;
    it.unidades += unidadesDoPedido(p);
    const d = dia(p.data_entrada);
    if (d) it.serie.set(d, (it.serie.get(d) ?? 0) + v);
  }
  let gastoSemProduto = 0, gastoTotal = 0;
  for (const g of gastos) {
    if (!noPeriodo(g.data, periodo)) continue;
    gastoTotal += g.valor;
    const it = g.produto_id ? mapa.get(g.produto_id) : undefined;
    if (it) it.gastoAds = (it.gastoAds ?? 0) + g.valor;
    else gastoSemProduto += g.valor;
  }
  for (const l of leads) {
    if (!noPeriodo(l.data, periodo)) continue;
    const it = mapa.get(l.produto_id);
    if (it) it.leads = (it.leads ?? 0) + l.leads;
  }
  for (const it of mapa.values()) {
    it.ticket = it.pedidos ? it.faturamento / it.pedidos : 0;
    it.cpa = it.gastoAds !== null && it.pedidos ? it.gastoAds / it.pedidos : null;
    it.conversao = it.leads ? (it.pedidos / it.leads) * 100 : null;
    it.taxaRecebimento = taxasRecebimento(listaPorProduto.get(it.id) ?? []).geral;
  }
  const itens = [...mapa.values()]
    .filter((it) => it.pedidos > 0 || !it.id.startsWith("txt:"))
    .sort((a, b) => b.faturamento - a.faturamento);
  return { itens, gastoSemProduto, gastoTotal };
}

/** Estoque de cada produto e quanto já está prometido para pedidos que ainda vão sair. */
export function estoque(todos: PedidoDash[], produtos: Produto[]) {
  return produtos.filter((p) => p.ativo).map((pr) => {
    const aEnviar = todos.filter((p) => A_ENVIAR.includes(p.status_envio) && produtoDoPedido(p.produto, produtos)?.id === pr.id);
    const unidades = aEnviar.reduce((s, p) => s + unidadesDoPedido(p), 0);
    return { produto: pr, estoque: pr.estoque, aEnviarPedidos: aEnviar.length, aEnviarUnidades: unidades, disponivel: pr.estoque - unidades };
  });
}

export interface LinhaTransp {
  nome: string; enviados: number; entregues: number; devolucao: number; problema: number; emTransito: number;
  eficiencia: number | null; prazoReal: number | null;
}

export function transportadoras(lista: PedidoDash[]): LinhaTransp[] {
  const m = new Map<string, PedidoDash[]>();
  for (const p of lista) {
    if (!saiu(p)) continue;
    const k = ((p as any).transportadora as string | null)?.trim() || "Sem transportadora";
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(p);
  }
  return [...m.entries()].map(([nome, ps]) => {
    const entregues = ps.filter((p) => ENTREGUE.includes(p.status_envio)).length;
    const devolucao = ps.filter((p) => DEVOLUCAO.includes(p.status_envio)).length;
    const problema = ps.filter((p) => PROBLEMA.includes(p.status_envio)).length;
    const fim = entregues + devolucao + problema;
    return {
      nome, enviados: ps.length, entregues, devolucao, problema, emTransito: ps.length - fim,
      eficiencia: fim ? (entregues / fim) * 100 : null, prazoReal: prazos(ps).real,
    };
  }).sort((a, b) => b.enviados - a.enviados);
}

export interface LinhaEstado {
  nome: string; pedidos: number; faturamento: number; enviados: number;
  inadimplentes: number; problema: number; taxaInad: number | null; taxaProblema: number | null;
}

/** Por estado: vendas, enviados, inadimplência e problema na entrega (÷ enviados para o estado). */
export function estados(lista: PedidoDash[]): LinhaEstado[] {
  const m = new Map<string, LinhaEstado>();
  for (const p of lista) {
    if (cancelado(p)) continue;
    const k = (p.departamento || "").trim() || "Não informado";
    const it = m.get(k) ?? { nome: k, pedidos: 0, faturamento: 0, enviados: 0, inadimplentes: 0, problema: 0, taxaInad: null, taxaProblema: null };
    it.pedidos += 1;
    it.faturamento += Number(p.valor) || 0;
    if (saiu(p)) {
      it.enviados += 1;
      if (p.status_pagamento === "inadimplente") it.inadimplentes += 1;
      if (PROBLEMA.includes(p.status_envio)) it.problema += 1;
    }
    m.set(k, it);
  }
  for (const it of m.values()) {
    it.taxaInad = it.enviados ? (it.inadimplentes / it.enviados) * 100 : null;
    it.taxaProblema = it.enviados ? (it.problema / it.enviados) * 100 : null;
  }
  return [...m.values()].sort((a, b) => b.faturamento - a.faturamento);
}

export const pctTxt = (n: number | null | undefined, casas = 0) =>
  n === null || n === undefined ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas })}%`;
export const diasTxt = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dia${n === 1 ? "" : "s"}`;
