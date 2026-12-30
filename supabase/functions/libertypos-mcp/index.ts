// Ponto de entrada da função libertypos-mcp: liga o servidor MCP (mcp.ts) ao banco do Supabase.
// Autenticação: chave secreta MCP_API_KEY no cabeçalho Authorization: Bearer <chave> (ou x-api-key).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { type Db, type Row, tratarRequisicao } from "./mcp.ts";
import * as sf from "./sf_core.ts";

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

function falhou(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

const db: Db = {
  async listarPedidos(f) {
    let q = supabase.from("pedidos").select("*", { count: "exact" });
    if (f.busca) q = q.or(`nome.ilike.%${f.busca}%,telefone.ilike.%${f.busca}%,cedula.ilike.%${f.busca}%`);
    if (f.pais) q = q.eq("pais", f.pais);
    if (f.status_pagamento) q = q.eq("status_pagamento", f.status_pagamento);
    if (f.status_envio) q = q.eq("status_envio", f.status_envio);
    if (f.status_cobranca) q = q.eq("status_cobranca", f.status_cobranca);
    if (f.data_inicio) q = q.gte("data_entrada", f.data_inicio);
    if (f.data_fim) q = q.lte("data_entrada", f.data_fim);
    const inicio = (f.pagina - 1) * f.limite;
    const { data, error, count } = await q
      .order("data_entrada", { ascending: false })
      .order("created_at", { ascending: false })
      .range(inicio, inicio + f.limite - 1);
    falhou(error);
    return { itens: (data ?? []) as Row[], total: count ?? 0 };
  },

  async obterPedido(id) {
    const { data, error } = await supabase.from("pedidos").select("*").eq("id", id).maybeSingle();
    falhou(error);
    return data as Row | null;
  },

  async pedidosParaResumo(f) {
    const linhas: Row[] = [];
    for (let inicio = 0; inicio < 10000; inicio += 1000) {
      let q = supabase.from("pedidos").select("valor, valor_frete, pais, status_pagamento, status_envio, status_cobranca");
      if (f.pais) q = q.eq("pais", f.pais);
      if (f.data_inicio) q = q.gte("data_entrada", f.data_inicio);
      if (f.data_fim) q = q.lte("data_entrada", f.data_fim);
      const { data, error } = await q.order("created_at", { ascending: false }).range(inicio, inicio + 999);
      falhou(error);
      linhas.push(...((data ?? []) as Row[]));
      if (!data || data.length < 1000) break;
    }
    return linhas;
  },

  async pedidoPorTelefone(telefone, pais) {
    const { data, error } = await supabase
      .from("pedidos").select("*").eq("telefone", telefone).eq("pais", pais).limit(1).maybeSingle();
    falhou(error);
    return data as Row | null;
  },

  async adminUserId() {
    const { data, error } = await supabase.from("user_roles").select("user_id").eq("role", "admin").limit(1);
    falhou(error);
    return (data?.[0]?.user_id as string) ?? null;
  },

  async criarPedido(dados) {
    const { data, error } = await supabase.from("pedidos").insert(dados).select("*").single();
    falhou(error);
    return data as Row;
  },

  async atualizarPedido(id, dados) {
    const { data, error } = await supabase.from("pedidos").update(dados).eq("id", id).select("*").maybeSingle();
    falhou(error);
    return data as Row | null;
  },

  async listarSaques(f) {
    let q = supabase.from("saques").select("id, user_id, valor, status, data_solicitacao, data_pagamento, observacoes");
    if (f.status) q = q.eq("status", f.status);
    const { data, error } = await q.order("data_solicitacao", { ascending: false }).limit(f.limite);
    falhou(error);
    return (data ?? []) as Row[];
  },

  async listarLogsWebhook(f) {
    let q = supabase
      .from("webhook_logs")
      .select("created_at, webhook_type, success, status_recebido, status_mapeado, pedido_nome, matched_by, error_message");
    if (f.apenas_erros) q = q.eq("success", false);
    const { data, error } = await q.order("created_at", { ascending: false }).limit(f.limite);
    falhou(error);
    return (data ?? []) as Row[];
  },

  async registrar(log) {
    const { error } = await supabase.from("mcp_logs").insert({
      ferramenta: log.ferramenta,
      argumentos: log.argumentos,
      sucesso: log.sucesso,
      erro: log.erro ?? null,
    });
    if (error) console.error("Falha ao registrar chamada MCP:", error.message);
  },

  frete: {
    saldo: () => sf.saldo(),
    cotar: async (id) => (await sf.cotar(await sf.carregaPedido(id))) as Row[],
    gerarEtiqueta: async (id, servico) => (await sf.gerarEtiqueta(await sf.carregaPedido(id), servico)) as Row,
    cancelar: async (id, motivo) => (await sf.cancelar(await sf.carregaPedido(id), motivo)) as Row,
    atualizar: async (id) => (await sf.atualizar(await sf.carregaPedido(id))) as Row,
  },

  fin: {
    async categorias() {
      const { data, error } = await supabase.from("fin_categorias").select("*").order("tipo").order("ordem").order("nome");
      falhou(error);
      return (data ?? []) as Row[];
    },
    async criarCategoria(dados) {
      const { data, error } = await supabase.from("fin_categorias").insert(dados).select("*").single();
      falhou(error);
      return data as Row;
    },
    async lancamentos(f) {
      const todos: Row[] = [];
      for (let de = 0; de < 50_000; de += 1000) {
        let q = supabase.from("fin_lancamentos").select("*");
        if (f.pais === "GERAL") q = q.is("pais", null);
        else if (f.pais) q = q.eq("pais", f.pais);
        const { data, error } = await q.order("data", { ascending: false }).range(de, de + 999);
        falhou(error);
        todos.push(...((data ?? []) as Row[]));
        if (!data || data.length < 1000) break;
      }
      return todos;
    },
    async obterLancamento(id) {
      const { data, error } = await supabase.from("fin_lancamentos").select("*").eq("id", id).maybeSingle();
      falhou(error);
      return data as Row | null;
    },
    async lancamentoPorRef(origem, ref) {
      const { data, error } = await supabase.from("fin_lancamentos").select("*").eq("origem", origem).eq("origem_ref", ref).maybeSingle();
      falhou(error);
      return data as Row | null;
    },
    async criarLancamento(dados) {
      const { data, error } = await supabase.from("fin_lancamentos").insert(dados).select("*").single();
      falhou(error);
      return data as Row;
    },
    async atualizarLancamento(id, dados) {
      const { data, error } = await supabase.from("fin_lancamentos").update(dados).eq("id", id).select("*").maybeSingle();
      falhou(error);
      return data as Row | null;
    },
    async excluirLancamento(id) {
      const { data, error } = await supabase.from("fin_lancamentos").delete().eq("id", id).select("id");
      falhou(error);
      return (data ?? []).length > 0;
    },
    async pedidos(pais) {
      const todos: Row[] = [];
      for (let de = 0; de < 100_000; de += 1000) {
        const { data, error } = await supabase.from("pedidos")
          .select("id, nome, valor, pais, produto, quantidade, data_entrada, data_pagamento, status_pagamento, status_envio")
          .eq("pais", pais).order("created_at", { ascending: false }).range(de, de + 999);
        falhou(error);
        todos.push(...((data ?? []) as Row[]));
        if (!data || data.length < 1000) break;
      }
      return todos;
    },
    async taxa(pais) {
      const { data, error } = await supabase.from("fin_config").select("taxa_recebimento").eq("pais", pais).maybeSingle();
      falhou(error);
      return data ? Number(data.taxa_recebimento) : 50;
    },
    async produtos(pais) {
      let q = supabase.from("produtos").select("*");
      if (pais) q = q.eq("pais", pais);
      const { data, error } = await q.order("prioridade").order("nome");
      falhou(error);
      return (data ?? []) as Row[];
    },
    async atualizarEstoque(id, estoque, origem) {
      const agora = new Date().toISOString();
      const { data, error } = await supabase.from("produtos")
        .update({ estoque, estoque_atualizado_em: agora, estoque_atualizado_por: origem ?? "bot", updated_at: agora })
        .eq("id", id).select("*").maybeSingle();
      falhou(error);
      return data as Row | null;
    },
    async salvarLeads(l) {
      const { error } = await supabase.from("leads_diarios").upsert({ ...l, updated_at: new Date().toISOString() });
      falhou(error);
    },
    async salvarTaxa(pais, taxa) {
      const { error } = await supabase.from("fin_config").upsert({ pais, taxa_recebimento: taxa, updated_at: new Date().toISOString() });
      falhou(error);
    },
  },
};

Deno.serve((req) => tratarRequisicao(req, db, Deno.env.get("MCP_API_KEY")));
