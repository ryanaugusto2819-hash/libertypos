// Produtos comerciais (VigorMax, MenoVita...): nome, estoque e como reconhecer o produto no texto do pedido.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Produto {
  id: string;
  pais: "BR" | "MX";
  nome: string;
  descricao: string | null;
  padrao: string;
  prioridade: number;
  estoque: number;
  ativo: boolean;
}

// tabela nova, ainda fora dos tipos gerados do Supabase
const db = supabase as any;

export const normal = (s?: string | null) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export async function carregarProdutos(pais: string): Promise<Produto[]> {
  const { data, error } = await db.from("produtos").select("*").eq("pais", pais).order("prioridade").order("nome");
  if (error) throw error;
  return (data ?? []).map((p: any) => ({ ...p, estoque: Number(p.estoque) || 0 }));
}

export async function salvarEstoque(id: string, estoque: number) {
  const { error } = await db.from("produtos").update({ estoque, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export function useProdutos(pais: string) {
  return useQuery({ queryKey: ["produtos", pais], queryFn: () => carregarProdutos(pais), staleTime: 5 * 60_000 });
}

/** Produto do pedido: o primeiro (por prioridade) cujo trecho aparece no nome do pedido. */
export function produtoDoPedido(textoProduto: string | null | undefined, produtos: Produto[]): Produto | null {
  const t = normal(textoProduto);
  if (!t) return null;
  return produtos.find((p) => p.ativo && t.includes(normal(p.padrao))) ?? null;
}

/** Nome do produto sem a variação: o comercial, se cadastrado; senão o texto antes de " - " ("Gel - 3 frascos" → "Gel"). */
export function nomeBase(texto: string | null | undefined, produtos: Produto[]): string {
  const p = produtoDoPedido(texto, produtos);
  if (p) return p.nome;
  return (texto ?? "").split(" - ")[0].trim() || "Não informado";
}

/** Quantidade de frascos/unidades do pedido. */
export function unidadesDoPedido(p: { quantidade?: number | null; produto?: string | null }): number {
  const q = Number(p.quantidade) || 0;
  if (q > 0) return q;
  const m = normal(p.produto).match(/(\d+)\s*frasco/);
  return m ? Number(m[1]) : 1;
}

/** Variação do pedido ("3 frascos") tirada do texto original. */
export function variacaoDoPedido(texto: string | null | undefined): string | null {
  const m = (texto ?? "").match(/(\d+)\s*frascos?/i);
  return m ? `${m[1]} frasco${m[1] === "1" ? "" : "s"}` : null;
}

/** Nome para mostrar: "VigorMax · 3 frascos" (ou o texto original se não for de um produto cadastrado). */
export function nomeComercial(texto: string | null | undefined, produtos: Produto[]): string {
  const p = produtoDoPedido(texto, produtos);
  if (!p) return texto || "Não informado";
  const v = variacaoDoPedido(texto);
  return v ? `${p.nome} · ${v}` : p.nome;
}
