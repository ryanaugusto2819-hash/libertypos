// Núcleo do Financeiro: tipos, leitura/gravação no Supabase, filtros, conversão de moeda e agrupamentos.
import { supabase } from "@/integrations/supabase/client";
import { somaDias, type Periodo } from "@/components/dashboard/metrics";

export type TipoLanc = "entrada" | "saida";
export type StatusLanc = "pago" | "pendente";
export type Grupo = "receita" | "custo_variavel" | "despesa_operacional" | "impostos" | "investimentos" | "outros";
export type Visao = "BR" | "MX" | "TODOS"; // TODOS = consolidado em R$
export type Regime = "competencia" | "caixa";

export interface Categoria {
  id: string;
  nome: string;
  tipo: TipoLanc;
  grupo: Grupo;
  cor: string | null;
  ativo: boolean;
  ordem: number;
}

export interface Lancamento {
  id: string;
  tipo: TipoLanc;
  descricao: string;
  valor: number;
  moeda: "BRL" | "MXN";
  pais: "BR" | "MX" | null;
  categoria_id: string | null;
  data: string;
  vencimento: string | null;
  data_pagamento: string | null;
  status: StatusLanc;
  forma_pagamento: string | null;
  contraparte: string | null;
  observacoes: string | null;
  origem: string;
  origem_ref: string | null;
  created_at: string;
}

export type NovoLancamento = Omit<Lancamento, "id" | "created_at" | "origem" | "origem_ref"> & { origem?: string };

export const GRUPOS: Record<Grupo, { nome: string; ordem: number; sinal: 1 | -1 }> = {
  receita: { nome: "Receitas", ordem: 1, sinal: 1 },
  custo_variavel: { nome: "Custos variáveis", ordem: 2, sinal: -1 },
  despesa_operacional: { nome: "Despesas operacionais", ordem: 3, sinal: -1 },
  impostos: { nome: "Impostos", ordem: 4, sinal: -1 },
  investimentos: { nome: "Investimentos", ordem: 5, sinal: -1 },
  outros: { nome: "Outros", ordem: 6, sinal: -1 },
};

/** 1 BRL ≈ 3,38 MXN (mesma cotação usada no resto do painel). */
export const COTACAO_MXN_BRL = 3.38;

// fin_* ainda não estão nos tipos gerados do Supabase
const db = supabase as any;

export async function carregarCategorias(): Promise<Categoria[]> {
  const { data, error } = await db.from("fin_categorias").select("*").order("tipo").order("ordem").order("nome");
  if (error) throw error;
  return data ?? [];
}

export async function carregarLancamentos(): Promise<Lancamento[]> {
  const todos: Lancamento[] = [];
  for (let de = 0; de < 50_000; de += 1000) {
    const { data, error } = await db.from("fin_lancamentos").select("*").order("data", { ascending: false }).range(de, de + 999);
    if (error) throw error;
    todos.push(...(data ?? []).map((l: any) => ({ ...l, valor: Number(l.valor) || 0 })));
    if (!data || data.length < 1000) break;
  }
  return todos;
}

export async function salvarLancamento(l: Partial<Lancamento> & { id?: string }) {
  const { id, created_at, ...dados } = l as any;
  const q = id ? db.from("fin_lancamentos").update(dados).eq("id", id) : db.from("fin_lancamentos").insert(dados);
  const { error } = await q;
  if (error) throw error;
}

export async function excluirLancamento(id: string) {
  const { error } = await db.from("fin_lancamentos").delete().eq("id", id);
  if (error) throw error;
}

export async function salvarCategoria(c: Partial<Categoria> & { id?: string }) {
  const { id, ...dados } = c as any;
  const q = id ? db.from("fin_categorias").update(dados).eq("id", id) : db.from("fin_categorias").insert(dados);
  const { error } = await q;
  if (error) throw error;
}

export async function excluirCategoria(id: string) {
  const { error } = await db.from("fin_categorias").delete().eq("id", id);
  if (error) throw error;
}

// ---------- Moeda ----------

/** Valor do lançamento na moeda da visão (consolidado converte MXN para R$). */
export function valorNaVisao(l: Lancamento, visao: Visao): number {
  if (visao === "TODOS" && l.moeda === "MXN") return l.valor / COTACAO_MXN_BRL;
  return l.valor;
}

export function moedaDaVisao(visao: Visao): "BRL" | "MXN" {
  return visao === "MX" ? "MXN" : "BRL";
}

export function formatarMoeda(n: number, moeda: "BRL" | "MXN") {
  return moeda === "MXN"
    ? new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(n)
    : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 }).format(n);
}

export function formatarCurto(n: number, moeda: "BRL" | "MXN") {
  const s = moeda === "MXN" ? "$" : "R$";
  const a = Math.abs(n);
  const sinal = n < 0 ? "-" : "";
  if (a >= 1_000_000) return `${sinal}${s}${(a / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (a >= 1_000) return `${sinal}${s}${(a / 1_000).toFixed(a >= 10_000 ? 0 : 1).replace(".", ",")}k`;
  return `${sinal}${s}${Math.round(a)}`;
}

// ---------- Filtros ----------

/** Lançamentos que pertencem à visão: no Brasil/México entram os do país; no consolidado, todos. */
export function daVisao(l: Lancamento, visao: Visao) {
  if (visao === "TODOS") return true;
  if (l.pais) return l.pais === visao;
  return moedaDaVisao(visao) === l.moeda; // lançamento geral: entra pela moeda
}

/** Data que conta no regime: competência = data do lançamento; caixa = data do pagamento (só pagos). */
export function dataNoRegime(l: Lancamento, regime: Regime): string | null {
  return regime === "caixa" ? (l.status === "pago" ? l.data_pagamento ?? l.data : null) : l.data;
}

export function noPeriodo(d: string | null, p: Periodo) {
  return !!d && d >= p.inicio && d <= p.fim;
}

export const hojeSP = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** Lançamento pendente com vencimento (ou data) já passado. */
export function vencido(l: Lancamento, hoje: string) {
  return l.status === "pendente" && (l.vencimento ?? l.data) < hoje;
}

// ---------- Agrupamentos ----------

export function mesDe(d: string) {
  return d.slice(0, 7);
}

export const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const rotuloMes = (m: string) => `${NOMES_MES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;

/** Lista dos meses (AAAA-MM) cobertos pelo período. */
export function mesesDoPeriodo(p: Periodo): string[] {
  const out: string[] = [];
  let m = mesDe(p.inicio);
  const fim = mesDe(p.fim);
  while (m <= fim && out.length < 60) {
    out.push(m);
    const [y, mm] = m.split("-").map(Number);
    m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, "0")}`;
  }
  return out;
}

/** Série por dia (até 62 dias) ou por mês, com entradas e saídas. */
export function serieFluxo(lista: Lancamento[], p: Periodo, regime: Regime, visao: Visao) {
  const dias = Math.round((Date.parse(p.fim) - Date.parse(p.inicio)) / 86_400_000) + 1;
  const porDia = dias <= 62;
  const chaves: string[] = [];
  if (porDia) for (let d = p.inicio; d <= p.fim; d = somaDias(d, 1)) chaves.push(d);
  else chaves.push(...mesesDoPeriodo(p));
  const mapa = new Map(chaves.map((k) => [k, { chave: k, entradas: 0, saidas: 0 }]));
  for (const l of lista) {
    const d = dataNoRegime(l, regime);
    if (!d) continue;
    const it = mapa.get(porDia ? d : mesDe(d));
    if (!it) continue;
    if (l.tipo === "entrada") it.entradas += valorNaVisao(l, visao);
    else it.saidas += valorNaVisao(l, visao);
  }
  let acumulado = 0;
  return [...mapa.values()].map((it) => {
    acumulado += it.entradas - it.saidas;
    return {
      ...it,
      resultado: it.entradas - it.saidas,
      acumulado,
      rotulo: porDia ? `${it.chave.slice(8, 10)}/${it.chave.slice(5, 7)}` : rotuloMes(it.chave),
    };
  });
}

/** Converte lançamentos em CSV (separador ;, para abrir direto no Excel em português). */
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
