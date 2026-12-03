import { supabase } from "@/integrations/supabase/client";

export interface CotacaoFrete {
  servico: string;
  nome: string;
  empresa?: string;
  logo?: string;
  preco: number | null;
  prazo: number | null;
  prazo_min: number | null;
  prazo_max: number | null;
  erro: string | null;
}

export interface ProdutoFrete {
  id?: string;
  produto: string;
  altura: number;
  largura: number;
  comprimento: number;
  peso: number;
  valor_declarado: number | null;
}

/** Chama a função superfrete no backend. Lança erro com a mensagem amigável vinda do servidor. */
export async function superfrete<T = any>(acao: string, dados: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("superfrete", { body: { acao, ...dados } });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as any).context;
      if (ctx && typeof ctx.json === "function") {
        const corpo = await ctx.json();
        if (corpo?.error) msg = corpo.error;
      }
    } catch { /* mantém a mensagem padrão */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const SUPERFRETE_STATUS: Record<string, { label: string; cor: string }> = {
  pending: { label: "Etiqueta não paga", cor: "38 92% 52%" },
  released: { label: "Etiqueta paga", cor: "258 90% 66%" },
  posted: { label: "Postado", cor: "200 85% 55%" },
  delivered: { label: "Entregue", cor: "152 69% 50%" },
  canceled: { label: "Cancelada", cor: "0 84% 60%" },
};
