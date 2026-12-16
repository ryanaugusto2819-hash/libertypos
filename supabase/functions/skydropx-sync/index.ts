// Sincroniza o rastreio da Skydropx (México) com os pedidos do LibertyPOS. Chamada pelo agendador do banco (pg_cron).
// Segredos: SKYDROPX_CLIENT_ID e SKYDROPX_CLIENT_SECRET. Acesso: cabeçalho x-sync-secret (integracoes_config).
// Corpo opcional {"simular": true}: calcula tudo e não grava nada.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { calcular, coletar, dadosDoEnvio, dadosDosEventos, lerEventos, type Pedido } from "./core.ts";

const API = "https://pro.skydropx.com/api/v1";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function token() {
  const client_id = Deno.env.get("SKYDROPX_CLIENT_ID"), client_secret = Deno.env.get("SKYDROPX_CLIENT_SECRET");
  if (!client_id || !client_secret) throw new Error("Faltam SKYDROPX_CLIENT_ID e SKYDROPX_CLIENT_SECRET.");
  const r = await fetch(`${API}/oauth/token`, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ grant_type: "client_credentials", client_id: client_id.trim(), client_secret: client_secret.trim() }),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.access_token) throw new Error(`Login na Skydropx recusado (HTTP ${r.status}).`);
  return d.access_token as string;
}

const MAX_RASTREIOS = 80; // históricos consultados por rodada (os que esperam há mais tempo vão primeiro)

/** Cliente da Skydropx que respeita o limite de cerca de 2 chamadas por segundo. */
async function skydropx() {
  const t = await token();
  let chamadas = 0;
  return async (caminho: string) => {
    for (let tentativa = 0; ; tentativa++) {
      if (chamadas++) await espera(600);
      const r = await fetch(API + caminho, { headers: { Authorization: `Bearer ${t}`, Accept: "application/json" } });
      if (r.status === 429 && tentativa < 5) { await espera(3000); continue; }
      return { status: r.status, dados: await r.json().catch(() => null) as any };
    }
  };
}

async function sincronizar(simular: boolean) {
  const desde = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const pedidos: Pedido[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await admin.from("pedidos")
      .select("id, nome, telefone, cep, codigo_rastreamento, status_envio, data_envio, data_entrada, valor_frete, transportadora, link_rastreio, previsao_entrega, rastreio_consultado_em")
      .eq("pais", "MX").gte("data_entrada", desde).not("status_envio", "in", '("entregue","devolvido","cancelado")')
      .order("data_entrada").order("id").range(i, i + 999);
    if (error) throw new Error(error.message);
    pedidos.push(...(data as Pedido[]));
    if (data.length < 1000) break;
  }
  if (!pedidos.length) return { ok: true, pedidos_abertos: 0, atualizados: 0 };

  const sky = await skydropx();
  const envios = await coletar(async (pagina) => {
    const { status, dados } = await sky(`/shipments?page=${pagina}`);
    if (status !== 200) throw new Error(`Skydropx respondeu HTTP ${status} ao listar envios.`);
    if (!Array.isArray(dados?.data)) throw new Error("Resposta inesperada da Skydropx ao listar envios.");
    return dados;
  }, Date.parse(pedidos[0].data_entrada) - 2 * 864e5);
  if (envios.length && !envios.some((e) => e.status)) throw new Error("A lista da Skydropx veio sem status de rastreio.");

  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const { mudancas, ligados, ambiguos, desconhecidos } = calcular(pedidos, envios, hoje);
  const doStatus = new Map(mudancas.map((m) => [m.id, m.campos]));

  // Primeiro quem mudou de status, depois quem está há mais tempo sem consulta
  const fila = [...ligados].sort((a, b) =>
    Number(!!doStatus.get(b.pedido.id)?.status_envio) - Number(!!doStatus.get(a.pedido.id)?.status_envio) ||
    (a.pedido.rastreio_consultado_em ?? "").localeCompare(b.pedido.rastreio_consultado_em ?? ""));

  let atualizados = 0, rastreios = 0;
  const erros: string[] = [], previa: unknown[] = [];
  for (const [i, { pedido: p, envio: e }] of fila.entries()) {
    const campos: Record<string, unknown> = { ...doStatus.get(p.id), ...dadosDoEnvio(p, e) };
    if (i < MAX_RASTREIOS) {
      const { status, dados } = await sky(`/shipments/tracking?${new URLSearchParams({ tracking_number: e.guia, carrier_name: e.transportadora })}`);
      if (status === 200) {
        rastreios++;
        const { campos: ev, coleta } = dadosDosEventos(lerEventos(dados), e.prazoDias);
        Object.assign(campos, ev);
        if (coleta && campos.data_envio) campos.data_envio = coleta; // dia real da coleta
        campos.rastreio_consultado_em = new Date().toISOString();
      } else if (status !== 404) erros.push(`rastreio ${e.guia}: HTTP ${status}`);
    }
    if (simular) { previa.push({ guia: e.guia, ...campos }); continue; }
    if (!Object.keys(campos).length) continue;
    // Só grava se ninguém mexeu no status do pedido nesse meio-tempo
    const { data, error } = await admin.from("pedidos").update(campos).eq("id", p.id).eq("status_envio", p.status_envio).select("id");
    if (error) erros.push(`${p.id}: ${error.message}`);
    else if (data.length) atualizados++;
  }
  return {
    ok: erros.length === 0, simulacao: simular || undefined, pedidos_abertos: pedidos.length, envios_lidos: envios.length,
    mudaram_de_status: mudancas.length, rastreios_consultados: rastreios, atualizados, previa: simular ? previa : undefined,
    conferir_manualmente: ambiguos, status_nao_mapeados: desconhecidos, erros: erros.slice(0, 20),
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const { data: cfg } = await admin.from("integracoes_config").select("valor").eq("chave", "skydropx_sync_secret").maybeSingle();
  if (!cfg?.valor || !iguais(req.headers.get("x-sync-secret") ?? "", cfg.valor)) return json({ erro: "Não autorizado." }, 401);
  const corpo = await req.json().catch(() => ({}));
  const simular = corpo?.simular === true;

  let resultado: Record<string, unknown>;
  try { resultado = await sincronizar(simular); }
  catch (e) { resultado = { ok: false, erro: e instanceof Error ? e.message : String(e) }; }
  console.log(JSON.stringify(resultado));
  const agora = new Date().toISOString();
  await admin.from("integracoes_config").upsert({
    chave: simular ? "skydropx_ultima_simulacao" : "skydropx_ultima_sync",
    valor: JSON.stringify({ em: agora, ...resultado }), updated_at: agora,
  });
  return json(resultado, resultado.ok ? 200 : 500);
});
