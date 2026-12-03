// Recebe os avisos (webhooks) da SuperFrete e atualiza o pedido sozinho:
// status de envio, código de rastreio, link da etiqueta e data de envio.
// A assinatura X-ME-Signature (HMAC-SHA256 do corpo com o segredo do webhook) é conferida.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const STATUS_ENVIO: Record<string, string> = {
  released: "a enviar", posted: "enviado", delivered: "entregue", canceled: "a enviar", cancelled: "a enviar",
};

async function hmacHex(segredo: string, corpo: string) {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(corpo));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const ok = (msg = "ok") => new Response(msg, { status: 200 });

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok("SuperFrete webhook LibertyPOS");
  const corpo = await req.text();

  const { data: cfg } = await admin.from("integracoes_config").select("valor").eq("chave", "superfrete_webhook_secret").maybeSingle();
  if (!cfg?.valor) return new Response("webhook não configurado", { status: 503 });
  const assinatura = (req.headers.get("X-ME-Signature") ?? "").trim().toLowerCase();
  if (!assinatura || !iguais(assinatura, await hmacHex(cfg.valor, corpo))) {
    return new Response("assinatura inválida", { status: 401 });
  }

  let evento: any;
  try { evento = JSON.parse(corpo); } catch { return new Response("json inválido", { status: 400 }); }
  const d = evento?.data ?? {};
  const sfId = String(d.order_id ?? d.id ?? "");
  if (!sfId) return ok("sem pedido");

  const { data: pedido } = await admin.from("pedidos").select("id, superfrete_status").eq("superfrete_id", sfId).maybeSingle();
  if (!pedido) return ok("pedido não encontrado");

  const campos: Record<string, unknown> = {};
  if (evento.event === "tracking.updated") {
    if (d.code) campos.codigo_rastreamento = d.code;
  } else {
    const st = String(d.status ?? "");
    if (st) campos.superfrete_status = st === "cancelled" ? "canceled" : st;
    if (STATUS_ENVIO[st]) campos.status_envio = STATUS_ENVIO[st];
    if (d.tracking) campos.codigo_rastreamento = d.tracking;
    if (st === "posted" && d.posted_at) campos.data_envio = String(d.posted_at).slice(0, 10);
    if (st === "canceled" || st === "cancelled") campos.etiqueta_envio_url = null;
    // Eventos podem chegar fora de ordem: não volta um pedido entregue para trás
    if (pedido.superfrete_status === "delivered" && st !== "delivered") return ok("ignorado (já entregue)");
  }

  if (Object.keys(campos).length) {
    const { error } = await admin.from("pedidos").update(campos).eq("id", pedido.id);
    if (error) {
      console.error(error);
      return new Response("erro ao salvar", { status: 500 });
    }
  }
  return ok();
});
