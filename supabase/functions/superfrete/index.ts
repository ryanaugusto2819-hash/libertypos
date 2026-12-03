// Função superfrete: integra o painel LibertyPOS com a API da SuperFrete.
// Ações (body JSON { acao, ... }): saldo, cotar, gerar_etiqueta, pagar, atualizar, cancelar, configurar_webhook.
// Só admins podem usar. A lógica fica em sf_core.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as sf from "./sf_core.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const { data: { user } } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    if (!user) return json({ error: "Não autorizado" }, 401);
    const { data: ehAdmin } = await admin.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (!ehAdmin) return json({ error: "Só administradores podem usar a SuperFrete." }, 403);

    const body = await req.json().catch(() => ({}));
    switch (body.acao) {
      case "saldo": return json(await sf.saldo());
      case "cotar": return json({ cotacoes: await sf.cotar(await sf.carregaPedido(body.pedido_id)) });
      case "gerar_etiqueta":
        return json(await sf.gerarEtiqueta(await sf.carregaPedido(body.pedido_id), String(body.servico ?? "")));
      case "pagar": return json(await sf.pagarPendente(await sf.carregaPedido(body.pedido_id)));
      case "atualizar": return json(await sf.atualizar(await sf.carregaPedido(body.pedido_id)));
      case "cancelar": return json(await sf.cancelar(await sf.carregaPedido(body.pedido_id), body.motivo));
      case "configurar_webhook": return json(await sf.configurarWebhook());
      default: return json({ error: "Ação inválida." }, 400);
    }
  } catch (e) {
    if (e instanceof sf.Erro) return json({ error: e.message, detalhe: e.detalhe }, e.status);
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Erro inesperado" }, 500);
  }
});
