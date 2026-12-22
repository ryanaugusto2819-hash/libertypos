// Cálculos do Dashboard (Vendas e Recebimentos). Tudo em datas "AAAA-MM-DD" no fuso de São Paulo.
import type { Pedido } from "@/types/pedido";

export type PedidoDash = Pedido & { created_at?: string | null };

export interface Periodo {
  inicio: string; // AAAA-MM-DD, inclusive
  fim: string; // AAAA-MM-DD, inclusive
}

/** Soma n dias a uma data AAAA-MM-DD (n pode ser negativo). */
export function somaDias(data: string, n: number): string {
  const [y, m, d] = data.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function diasEntre(a: string, b: string): number {
  const ms = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) -
    Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  return Math.round(ms / 86_400_000);
}

/** Período anterior com o mesmo número de dias, logo antes do atual. */
export function periodoAnterior(p: Periodo): Periodo {
  const n = diasEntre(p.inicio, p.fim) + 1;
  return { inicio: somaDias(p.inicio, -n), fim: somaDias(p.inicio, -1) };
}

/** Só a parte AAAA-MM-DD de uma data vinda do banco (DATE ou TIMESTAMP). */
export function dia(v?: string | null): string | null {
  if (!v) return null;
  return String(v).slice(0, 10);
}

export const noPeriodo = (d: string | null, p: Periodo | null) => !!d && (!p || (d >= p.inicio && d <= p.fim));

/** Data de recebimento: data_pagamento; se o pedido está pago sem data, usa a de entrada. */
export const dataRecebimento = (p: Pedido) => dia(p.data_pagamento) ?? dia(p.data_entrada);

export const cancelado = (p: Pedido) => p.status_envio === "cancelado";
export const pago = (p: Pedido) => p.status_pagamento === "pago";

export const soma = (lista: Pedido[], f: (p: Pedido) => number = (p) => Number(p.valor) || 0) =>
  lista.reduce((s, p) => s + f(p), 0);

/** Variação percentual; null quando não há base de comparação. */
export function variacao(atual: number, anterior: number): number | null {
  if (!anterior) return atual ? null : 0;
  return ((atual - anterior) / anterior) * 100;
}

/** Agrupa e soma por chave, devolvendo do maior para o menor. */
export function agrupar(
  lista: Pedido[],
  chave: (p: Pedido) => string,
  valor: (p: Pedido) => number = (p) => Number(p.valor) || 0,
) {
  const m = new Map<string, { nome: string; valor: number; qtd: number }>();
  for (const p of lista) {
    const k = chave(p) || "Não informado";
    const it = m.get(k) ?? { nome: k, valor: 0, qtd: 0 };
    it.valor += valor(p);
    it.qtd += 1;
    m.set(k, it);
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor || b.qtd - a.qtd);
}

/** Mantém os n primeiros e junta o resto em "Outros". */
export function topN<T extends { nome: string; valor: number; qtd: number }>(itens: T[], n: number) {
  if (itens.length <= n) return itens;
  const resto = itens.slice(n - 1);
  return [
    ...itens.slice(0, n - 1),
    { nome: "Outros", valor: resto.reduce((s, i) => s + i.valor, 0), qtd: resto.reduce((s, i) => s + i.qtd, 0) } as T,
  ];
}

/** Série diária contínua (dias sem venda aparecem com zero). */
export function serieDiaria(
  lista: Pedido[],
  periodo: Periodo,
  dataDe: (p: Pedido) => string | null,
  valor: (p: Pedido) => number = (p) => Number(p.valor) || 0,
) {
  const mapa = new Map<string, { valor: number; qtd: number }>();
  for (const p of lista) {
    const d = dataDe(p);
    if (!d) continue;
    const it = mapa.get(d) ?? { valor: 0, qtd: 0 };
    it.valor += valor(p);
    it.qtd += 1;
    mapa.set(d, it);
  }
  const out: { dia: string; rotulo: string; valor: number; qtd: number }[] = [];
  for (let d = periodo.inicio; d <= periodo.fim; d = somaDias(d, 1)) {
    const it = mapa.get(d) ?? { valor: 0, qtd: 0 };
    out.push({ dia: d, rotulo: `${d.slice(8, 10)}/${d.slice(5, 7)}`, ...it });
    if (out.length > 400) break;
  }
  return out;
}

/** Hora (0–23) de criação do pedido no fuso de São Paulo. */
export function horaSP(iso?: string | null): number | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return null;
  return Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(dt)) % 24;
}

/** Nome curto e padronizado da forma de pagamento (os textos do banco variam). */
export function formaPagamento(f?: string | null): string {
  const s = (f ?? "").toLowerCase();
  if (!s.trim()) return "Não informado";
  if (s.includes("oxxo")) return "OXXO";
  if (s.includes("spei")) return "SPEI";
  if (s.includes("contra entrega") || s.includes("contraentrega")) return "Contra entrega";
  if (s.includes("pix")) return s.includes("após") ? "Pix (após receber)" : "Pix";
  if (s.includes("boleto")) return s.includes("após") ? "Boleto (após receber)" : "Boleto";
  if (s.includes("cart")) return "Cartão";
  return f!.trim().slice(0, 24);
}

/** Faixas de idade (dias desde a entrada) das pendências. */
export const FAIXAS_IDADE = [
  { nome: "0–3 dias", min: 0, max: 3 },
  { nome: "4–7 dias", min: 4, max: 7 },
  { nome: "8–15 dias", min: 8, max: 15 },
  { nome: "16–30 dias", min: 16, max: 30 },
  { nome: "+30 dias", min: 31, max: Infinity },
];
