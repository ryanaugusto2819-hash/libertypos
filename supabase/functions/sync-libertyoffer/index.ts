// Puxa do LibertyOffer o gasto da Meta e os leads da LEONA por oferta e dia, e grava no LibertyPOS:
// gasto -> saída "Tráfego (anúncios)" no Financeiro (uma por produto e dia, sem duplicar)
// leads -> leads_diarios (taxa de conversão do Dashboard)
// Chamada pelo agendamento (cabeçalho x-sync-secret) ou por um administrador logado (botão no painel).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const LO_URL = "https://nujzmiumjjgsccztivmv.supabase.co";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const somaDias = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const cfg = async (chave: string) =>
    (await db.from("integracoes_config").select("valor").eq("chave", chave).maybeSingle()).data?.valor as string | undefined;

  // Quem pode chamar: o agendamento (segredo) ou um administrador
  const segredo = req.headers.get("x-sync-secret");
  let autorizado = !!segredo && segredo === (await cfg("libertyoffer_sync_secret"));
  if (!autorizado) {
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = token ? await db.auth.getUser(token) : { data: { user: null } };
    if (u?.user) {
      const { data: r } = await db.from("user_roles").select("role").eq("user_id", u.user.id).eq("role", "admin").maybeSingle();
      autorizado = !!r;
    }
  }
  if (!autorizado) return json({ error: "Não autorizado" }, 401);

  let corpo: { dias?: number } = {};
  try { corpo = await req.json(); } catch { /* sem corpo */ }
  const dias = Math.min(Math.max(Number(corpo.dias) || 45, 1), 365);
  const ate = hojeSP(), de = somaDias(ate, -(dias - 1));

  const chave = await cfg("libertyoffer_chave");
  const publica = await cfg("libertyoffer_chave_publica"); // chave pública (publishable) do projeto LibertyOffer
  if (!chave || !publica) return json({ error: "Integração com o LibertyOffer não configurada" }, 500);

  const r = await fetch(`${LO_URL}/rest/v1/rpc/metricas_para_libertypos`, {
    method: "POST",
    headers: { apikey: publica, Authorization: `Bearer ${publica}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_chave: chave, p_de: de, p_ate: ate }),
  });
  if (!r.ok) return json({ error: `LibertyOffer respondeu ${r.status}`, detalhe: (await r.text()).slice(0, 300) }, 502);
  const linhas = (await r.json()) as { offer_id: string; oferta: string; moeda: string; data: string; gasto: number | null; leads: number; leads_meta: number; pedidos: number }[];

  const { data: produtos } = await db.from("produtos").select("id,nome,pais,libertyoffer_ofertas").eq("ativo", true);
  const { data: cat } = await db.from("fin_categorias").select("id").eq("tipo", "saida").ilike("nome", "tr%fego%").limit(1).maybeSingle();
  if (!cat) return json({ error: "Categoria de Tráfego não encontrada no Financeiro" }, 500);

  // Soma por produto e dia (um produto pode ter mais de uma oferta)
  // Leads: os da LEONA; se a LEONA não registrou (ou registrou menos leads que vendas), as conversas iniciadas da Meta
  const porDia = new Map<string, { produto: any; data: string; gasto: number; leads: number; leadsMeta: number; ofertas: Set<string>; semCambio: boolean }>();
  const semProduto = new Set<string>();
  for (const l of linhas) {
    const p = (produtos ?? []).find((x: any) => (x.libertyoffer_ofertas ?? []).includes(l.offer_id));
    if (!p) { semProduto.add(l.oferta); continue; }
    const k = `${p.id}:${l.data}`;
    const it = porDia.get(k) ?? { produto: p, data: l.data, gasto: 0, leads: 0, leadsMeta: 0, ofertas: new Set<string>(), semCambio: false };
    if (l.gasto === null) it.semCambio = true; else it.gasto += Number(l.gasto) || 0;
    const leona = Number(l.leads) || 0, meta = Number(l.leads_meta) || 0, vendas = Number(l.pedidos) || 0;
    it.leads += leona > 0 && leona >= vendas ? leona : Math.max(leona, meta);
    if (!(leona > 0 && leona >= vendas) && meta > leona) it.leadsMeta += 1;
    it.ofertas.add(l.oferta);
    porDia.set(k, it);
  }

  const moedaPais: Record<string, string> = { MX: "MXN", BR: "BRL" };
  const gastos = [...porDia.values()].filter((d) => d.gasto > 0).map((d) => ({
    tipo: "saida", status: "pago", pais: d.produto.pais, moeda: moedaPais[d.produto.pais],
    categoria_id: cat.id, produto_id: d.produto.id, plataforma: "Meta Ads", data: d.data,
    valor: Math.round(d.gasto * 100) / 100,
    descricao: `Meta Ads · ${d.produto.nome} (${[...d.ofertas].join(", ")})`,
    observacoes: "Importado do LibertyOffer", origem: "libertyoffer", origem_ref: `${d.produto.id}:${d.data}`,
  }));
  const leads = [...porDia.values()].map((d) => ({
    data: d.data, pais: d.produto.pais, produto_id: d.produto.id, leads: d.leads, updated_at: new Date().toISOString(),
  }));

  if (gastos.length) {
    const { error } = await db.from("fin_lancamentos").upsert(gastos, { onConflict: "origem,origem_ref" });
    if (error) return json({ error: `Falha ao gravar gastos: ${error.message}` }, 500);
  }
  if (leads.length) {
    const { error } = await db.from("leads_diarios").upsert(leads, { onConflict: "data,pais,produto_id" });
    if (error) return json({ error: `Falha ao gravar leads: ${error.message}` }, 500);
  }
  const resumo = {
    periodo: { de, ate }, dias_com_dados: porDia.size, gastos_gravados: gastos.length,
    gasto_total: Math.round(gastos.reduce((s, g) => s + g.valor, 0) * 100) / 100,
    leads_total: leads.reduce((s, l) => s + l.leads, 0),
    dias_com_leads_da_meta: [...porDia.values()].filter((d) => d.leadsMeta > 0).map((d) => `${d.produto.nome} ${d.data}`),
    sem_cambio: [...porDia.values()].filter((d) => d.semCambio).map((d) => `${d.produto.nome} ${d.data}`),
    ofertas_sem_produto: [...semProduto],
  };
  // De quando são os dados no LibertyOffer (último "atualizar métricas" de lá)
  let dadosDe: string | null = null;
  try {
    const t = await fetch(`${LO_URL}/rest/v1/rpc/metricas_libertypos_atualizado_em`, {
      method: "POST",
      headers: { apikey: publica, Authorization: `Bearer ${publica}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_chave: chave }),
    });
    if (t.ok) dadosDe = (await t.json()) as string | null;
  } catch { /* sem a data, segue */ }
  const agora = new Date().toISOString();
  await db.from("sincronizacoes").upsert({ fonte: "libertyoffer", sincronizado_em: agora, dados_de: dadosDe, detalhe: resumo, updated_at: agora });
  return json({ ok: true, ...resumo });
});
