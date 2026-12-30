// Núcleo do Financeiro: tipos, leitura/gravação no Supabase e os cálculos de caixa, faturamento e lucro.
import { supabase } from "@/integrations/supabase/client";
import { somaDias, type Periodo } from "@/components/dashboard/metrics";

export type TipoLanc = "entrada" | "saida";
export type Pais = "BR" | "MX";
export type Moeda = "BRL" | "MXN";

export interface Categoria {
  id: string;
  nome: string;
  tipo: TipoLanc;
  ativo: boolean;
  ordem: number;
  conta_no_lucro: boolean;
}

export interface Lancamento {
  id: string;
  tipo: TipoLanc;
  descricao: string;
  valor: number;
  moeda: Moeda;
  pais: Pais | null;
  categoria_id: string | null;
  data: string;
  plataforma: string | null;
  pedido_id: string | null;
  produto_id: string | null;
  observacoes: string | null;
  origem: string;
  created_at: string;
}

/** O mínimo do pedido que o Financeiro usa. */
export interface PedidoFin {
  id: string;
  nome: string;
  produto: string;
  valor: number;
  data_entrada: string;
  data_pagamento: string | null;
  status_pagamento: string;
  status_envio: string;
}

export const MOEDA: Record<Pais, Moeda> = { BR: "BRL", MX: "MXN" };

/** Sugestões de plataforma para as saídas (o campo aceita qualquer texto). */
export const PLATAFORMAS = [
  "Meta Ads", "TikTok Ads", "Google Ads", "XPag", "Mercado Pago", "Skydropx", "SuperFrete", "Correios",
  "LEONA", "OpenAI", "Supabase", "Vercel", "Fornecedor", "Banco", "Outra",
];

// fin_* ainda não estão nos tipos gerados do Supabase
const db = supabase as any;

export async function carregarCategorias(): Promise<Categoria[]> {
  const { data, error } = await db.from("fin_categorias").select("id,nome,tipo,ativo,ordem,conta_no_lucro").order("ordem").order("nome");
  if (error) throw error;
  return data ?? [];
}

export async function carregarLancamentos(pais: Pais): Promise<Lancamento[]> {
  const todos: Lancamento[] = [];
  for (let de = 0; de < 50_000; de += 1000) {
    const { data, error } = await db.from("fin_lancamentos")
      .select("id,tipo,descricao,valor,moeda,pais,categoria_id,data,plataforma,pedido_id,produto_id,observacoes,origem,created_at")
      .eq("pais", pais).order("data", { ascending: false }).order("created_at", { ascending: false }).range(de, de + 999);
    if (error) throw error;
    todos.push(...(data ?? []).map((l: any) => ({ ...l, valor: Number(l.valor) || 0 })));
    if (!data || data.length < 1000) break;
  }
  return todos;
}

export async function carregarPedidos(pais: Pais): Promise<PedidoFin[]> {
  const todos: PedidoFin[] = [];
  for (let de = 0; de < 100_000; de += 1000) {
    const { data, error } = await db.from("pedidos")
      .select("id,nome,produto,valor,data_entrada,data_pagamento,status_pagamento,status_envio")
      .eq("pais", pais).order("data_entrada", { ascending: false }).range(de, de + 999);
    if (error) throw error;
    todos.push(...(data ?? []).map((p: any) => ({ ...p, valor: Number(p.valor) || 0 })));
    if (!data || data.length < 1000) break;
  }
  return todos;
}

export async function carregarTaxa(pais: Pais): Promise<number> {
  const { data } = await db.from("fin_config").select("taxa_recebimento").eq("pais", pais).maybeSingle();
  return data ? Number(data.taxa_recebimento) : 50;
}

export async function salvarTaxa(pais: Pais, taxa: number) {
  const { error } = await db.from("fin_config").upsert({ pais, taxa_recebimento: taxa, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function salvarLancamento(l: Partial<Lancamento> & { id?: string }) {
  const { id, created_at, ...dados } = l as any;
  const q = id ? db.from("fin_lancamentos").update(dados).eq("id", id) : db.from("fin_lancamentos").insert({ ...dados, status: "pago" });
  const { error } = await q;
  if (error) throw error;
}

export async function excluirLancamento(id: string) {
  const { error } = await db.from("fin_lancamentos").delete().eq("id", id);
  if (error) throw error;
}

export async function salvarCategoria(c: Partial<Categoria> & { id?: string }) {
  const { id, ...dados } = c as any;
  const q = id
    ? db.from("fin_categorias").update(dados).eq("id", id)
    : db.from("fin_categorias").insert({ grupo: c.tipo === "entrada" ? "receita" : "outros", ...dados });
  const { error } = await q;
  if (error) throw error;
}

// ---------- Formatação ----------

export function formatarMoeda(n: number, moeda: Moeda) {
  return moeda === "MXN"
    ? new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(n)
    : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 }).format(n);
}

/** Valor curto para eixos de gráfico: $12,5k / R$1,2M. */
export function moedaCurta(n: number, moeda: Moeda) {
  const s = moeda === "MXN" ? "$" : "R$";
  const a = Math.abs(n), sinal = n < 0 ? "-" : "";
  if (a >= 1_000_000) return `${sinal}${s}${(a / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (a >= 1_000) return `${sinal}${s}${(a / 1_000).toFixed(a >= 10_000 ? 0 : 1).replace(".", ",")}k`;
  return `${sinal}${s}${Math.round(a)}`;
}

/** Entradas, saídas e saldo acumulado por dia do período. */
export function fluxoDiario(lancs: Lancamento[], p: Periodo) {
  const mapa = new Map<string, { entradas: number; saidas: number }>();
  for (const l of lancs) {
    if (!noPeriodo(l.data, p)) continue;
    const it = mapa.get(l.data) ?? { entradas: 0, saidas: 0 };
    if (l.tipo === "entrada") it.entradas += l.valor; else it.saidas += l.valor;
    mapa.set(l.data, it);
  }
  const out: { rotulo: string; entradas: number; saidas: number; saldo: number }[] = [];
  let acumulado = 0;
  for (let d = p.inicio; d <= p.fim && out.length < 400; d = somaDias(d, 1)) {
    const it = mapa.get(d) ?? { entradas: 0, saidas: 0 };
    acumulado += it.entradas - it.saidas;
    out.push({ rotulo: `${d.slice(8, 10)}/${d.slice(5, 7)}`, entradas: it.entradas, saidas: it.saidas, saldo: acumulado });
  }
  return out;
}

export const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

export const dataBR = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");

export const noPeriodo = (d: string | null, p: Periodo) => !!d && d >= p.inicio && d <= p.fim;

// ---------- Cálculos ----------

/** Pedido que conta como venda: tudo, menos cancelado. */
export const contaComoVenda = (p: PedidoFin) => p.status_envio !== "cancelado";

export interface LinhaCategoria { id: string | null; nome: string; valor: number; conta_no_lucro: boolean }

export interface Resumo {
  entradas: number;
  saidas: number;
  saldo: number;
  faturamento: number;
  pedidos: number;
  ticketMedio: number;
  taxa: number;
  recebimentoEstimado: number;
  custos: number;            // saídas que contam no lucro (sem retiradas)
  retiradas: number;         // saídas que não contam no lucro
  lucroEstimado: number;
  lucroReal: number;
  margemEstimada: number | null;
  margemReal: number | null;
  saidasPorCategoria: LinhaCategoria[];
  trafego: number;
  custoTrafegoPorPedido: number | null;
  roas: number | null;       // faturamento / tráfego
  recebidoNosPedidos: number; // pedidos marcados como pagos no período (conferência)
}

export function calcularResumo(lancs: Lancamento[], pedidos: PedidoFin[], cats: Categoria[], p: Periodo, taxa: number): Resumo {
  const cat = new Map(cats.map((c) => [c.id, c]));
  const doPeriodo = lancs.filter((l) => noPeriodo(l.data, p));
  const entradas = doPeriodo.filter((l) => l.tipo === "entrada").reduce((s, l) => s + l.valor, 0);
  const saidasL = doPeriodo.filter((l) => l.tipo === "saida");
  const saidas = saidasL.reduce((s, l) => s + l.valor, 0);

  const porCat = new Map<string, LinhaCategoria>();
  for (const l of saidasL) {
    const c = l.categoria_id ? cat.get(l.categoria_id) : undefined;
    const k = c?.id ?? "sem";
    const it = porCat.get(k) ?? { id: c?.id ?? null, nome: c?.nome ?? "Sem categoria", valor: 0, conta_no_lucro: c?.conta_no_lucro ?? true };
    it.valor += l.valor;
    porCat.set(k, it);
  }
  const saidasPorCategoria = [...porCat.values()].sort((a, b) => b.valor - a.valor);
  const retiradas = saidasPorCategoria.filter((c) => !c.conta_no_lucro).reduce((s, c) => s + c.valor, 0);
  const custos = saidas - retiradas;
  const trafego = saidasPorCategoria.filter((c) => /tr[aá]fego|an[uú]ncio/i.test(c.nome)).reduce((s, c) => s + c.valor, 0);

  const vendas = pedidos.filter((x) => contaComoVenda(x) && noPeriodo(x.data_entrada, p));
  const faturamento = vendas.reduce((s, x) => s + x.valor, 0);
  const recebimentoEstimado = faturamento * (taxa / 100);
  const lucroEstimado = recebimentoEstimado - custos;
  const lucroReal = entradas - custos;
  const recebidoNosPedidos = pedidos
    .filter((x) => x.status_pagamento === "pago" && noPeriodo(x.data_pagamento, p))
    .reduce((s, x) => s + x.valor, 0);

  return {
    entradas, saidas, saldo: entradas - saidas,
    faturamento, pedidos: vendas.length, ticketMedio: vendas.length ? faturamento / vendas.length : 0,
    taxa, recebimentoEstimado, custos, retiradas, lucroEstimado, lucroReal,
    margemEstimada: recebimentoEstimado > 0 ? (lucroEstimado / recebimentoEstimado) * 100 : null,
    margemReal: entradas > 0 ? (lucroReal / entradas) * 100 : null,
    saidasPorCategoria, trafego,
    custoTrafegoPorPedido: vendas.length && trafego ? trafego / vendas.length : null,
    roas: trafego ? faturamento / trafego : null,
    recebidoNosPedidos,
  };
}

/**
 * Taxa de recebimento real dos últimos 90 dias, ignorando os 21 dias mais recentes
 * (pedido novo ainda não teve tempo de ser pago). Serve para calibrar a taxa estimada.
 */
export function taxaRealHistorica(pedidos: PedidoFin[], hoje: string) {
  const ini = somaDias(hoje, -111), fim = somaDias(hoje, -21);
  const base = pedidos.filter((x) => contaComoVenda(x) && x.data_entrada >= ini && x.data_entrada <= fim);
  const total = base.reduce((s, x) => s + x.valor, 0);
  if (base.length < 20 || !total) return null;
  const pago = base.filter((x) => x.status_pagamento === "pago").reduce((s, x) => s + x.valor, 0);
  return { taxa: (pago / total) * 100, pedidos: base.length, inicio: ini, fim };
}

/** CSV com separador ;, para abrir direto no Excel em português. */
export function paraCSV(linhas: (string | number | null | undefined)[][]) {
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return v.toFixed(2).replace(".", ",");
    const s = String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + linhas.map((l) => l.map(esc).join(";")).join("\n");
}

export function baixarArquivo(nome: string, conteudo: string, tipo = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
