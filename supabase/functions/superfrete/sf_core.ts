// Núcleo da integração SuperFrete do LibertyPOS (usado pela função "superfrete" e pelo MCP "libertypos-mcp").
// ATENÇÃO: este arquivo existe idêntico em superfrete/sf_core.ts e libertypos-mcp/sf_core.ts
// (o deploy de cada função leva só a própria pasta). Edite os dois juntos.
// O token fica na chave secreta SUPERFRETE_TOKEN.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const API = "https://api.superfrete.com/api/v0";
const UA = "LibertyPOS (suporte@libertypos.vercel.app)";
const SERVICOS = "1,2,17,3,31,33"; // PAC, SEDEX, Mini Envios, Jadlog, Loggi, J&T


const UF: Record<string, string> = {
  "acre": "AC", "alagoas": "AL", "amapa": "AP", "amazonas": "AM", "bahia": "BA", "ceara": "CE",
  "distrito federal": "DF", "espirito santo": "ES", "goias": "GO", "maranhao": "MA", "mato grosso": "MT",
  "mato grosso do sul": "MS", "minas gerais": "MG", "para": "PA", "paraiba": "PB", "parana": "PR",
  "pernambuco": "PE", "piaui": "PI", "rio de janeiro": "RJ", "rio grande do norte": "RN",
  "rio grande do sul": "RS", "rondonia": "RO", "roraima": "RR", "santa catarina": "SC",
  "sao paulo": "SP", "sergipe": "SE", "tocantins": "TO",
};

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

export class Erro extends Error {
  constructor(msg: string, public status = 400, public detalhe?: unknown) { super(msg); }
}


const soDigitos = (s?: string | null) => (s ?? "").replace(/\D/g, "");
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const corta = (s: string | null | undefined, n: number) => (s ?? "").trim().slice(0, n);

function uf(estado?: string | null) {
  const e = (estado ?? "").trim();
  if (/^[A-Za-z]{2}$/.test(e)) return e.toUpperCase();
  const sigla = UF[semAcento(e)];
  if (!sigla) throw new Erro(`Estado inválido: "${e}"`);
  return sigla;
}

async function sf(caminho: string, init: RequestInit = {}) {
  const token = Deno.env.get("SUPERFRETE_TOKEN");
  if (!token) throw new Erro("Token da SuperFrete não configurado (SUPERFRETE_TOKEN).", 500);
  const r = await fetch(API + caminho, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": UA,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const texto = await r.text();
  let dados: unknown = texto;
  try { dados = JSON.parse(texto); } catch { /* resposta não-JSON */ }
  if (!r.ok) {
    const d = dados as Record<string, unknown>;
    const msg = (d && typeof d === "object" && (d.message || d.error)) || `Erro ${r.status} na SuperFrete`;
    throw new Erro(String(msg), r.status === 401 ? 502 : r.status >= 500 ? 502 : 400, dados);
  }
  return dados as any;
}

export async function origem() {
  const [user, ends] = await Promise.all([sf("/user"), sf("/user/addresses")]);
  const lista = (ends?.data ?? []) as any[];
  const end = lista.find((a) => a.is_default) ?? lista[0];
  if (!end) throw new Erro("Cadastre um endereço de origem na sua conta da SuperFrete.");
  return { user, end };
}

export async function carregaPedido(id: string) {
  if (!id) throw new Erro("pedido_id é obrigatório.");
  const { data, error } = await admin.from("pedidos").select("*").eq("id", id).maybeSingle();
  if (error) throw new Erro(error.message, 500);
  if (!data) throw new Erro("Pedido não encontrado.", 404);
  if (data.pais !== "BR") throw new Erro("A SuperFrete só envia pedidos do Brasil.");
  return data as Record<string, any>;
}

async function produtosDoPedido(p: Record<string, any>) {
  const { data, error } = await admin.from("produtos_frete").select("*").eq("produto", p.produto).maybeSingle();
  if (error) throw new Erro(error.message, 500);
  if (!data) {
    throw new Erro(`Cadastre as medidas do produto "${p.produto}" em Configurações > Medidas dos produtos.`, 422);
  }
  const qtd = Math.max(1, Number(p.quantidade) || 1);
  return {
    medidas: data,
    qtd,
    // Caixa sempre a mesma, independente da quantidade do pedido
    products: [{
      quantity: 1,
      height: Number(data.altura), width: Number(data.largura),
      length: Number(data.comprimento), weight: Number(data.peso),
    }],
  };
}

export async function cotar(p: Record<string, any>, servicos = SERVICOS) {
  const cepDestino = soDigitos(p.cep);
  if (cepDestino.length !== 8) throw new Erro("O pedido não tem um CEP válido.");
  const { end } = await origem();
  const { products } = await produtosDoPedido(p);
  const r = await sf("/calculator", {
    method: "POST",
    body: JSON.stringify({
      from: { postal_code: soDigitos(end.postal_code) },
      to: { postal_code: cepDestino },
      services: servicos,
      products,
    }),
  });
  return (r as any[]).map((q) => ({
    servico: String(q.id), nome: q.name, empresa: q.company?.name, logo: q.company?.picture,
    preco: q.price != null ? Number(q.price) : null,
    prazo: q.delivery_time ?? null, prazo_min: q.delivery_range?.min ?? null, prazo_max: q.delivery_range?.max ?? null,
    pacote: q.packages?.[0] ?? null,
    erro: q.error ?? (q.has_error ? "Indisponível" : null),
  }));
}

const STATUS_ENVIO: Record<string, string> = {
  released: "a enviar", posted: "enviado", delivered: "entregue", canceled: "a enviar",
};

export async function salvar(id: string, campos: Record<string, unknown>) {
  const { error } = await admin.from("pedidos").update(campos).eq("id", id);
  if (error) throw new Erro(error.message, 500);
}

export async function pagar(p: Record<string, any>) {
  const r = await sf("/checkout", { method: "POST", body: JSON.stringify({ orders: [p.superfrete_id] }) });
  const o = r?.purchase?.orders?.[0] ?? {};
  const campos: Record<string, unknown> = {
    superfrete_status: "released",
    status_envio: "a enviar",
    etiqueta_envio_url: o.print?.url ?? p.etiqueta_envio_url,
  };
  if (o.price != null) campos.valor_frete = Number(o.price);
  if (o.tracking) campos.codigo_rastreamento = o.tracking;
  await salvar(p.id, campos);
  return { ...campos, superfrete_id: p.superfrete_id };
}

export async function atualizar(p: Record<string, any>) {
  if (!p.superfrete_id) throw new Erro("Este pedido ainda não tem etiqueta na SuperFrete.");
  const o = await sf(`/order/info/${encodeURIComponent(p.superfrete_id)}`);
  const campos: Record<string, unknown> = { superfrete_status: o.status };
  if (o.tracking) campos.codigo_rastreamento = o.tracking;
  if (o.print?.url) campos.etiqueta_envio_url = o.print.url;
  if (STATUS_ENVIO[o.status]) campos.status_envio = STATUS_ENVIO[o.status];
  if (o.status === "posted" && o.posted_at) campos.data_envio = String(o.posted_at).slice(0, 10);
  await salvar(p.id, campos);
  return campos;
}

export async function gerarEtiqueta(p: Record<string, any>, servico: string) {
  if (!servico) throw new Erro("Escolha o serviço de frete.");
  if (p.superfrete_id && p.superfrete_status !== "canceled") {
    throw new Erro("Este pedido já tem uma etiqueta na SuperFrete. Cancele a atual para gerar outra.", 409);
  }
  for (const [campo, nome] of [["cep", "CEP"], ["rua", "rua"], ["bairro", "bairro"], ["cidade", "cidade"], ["departamento", "estado"]]) {
    if (!String(p[campo] ?? "").trim()) throw new Erro(`O pedido está sem ${nome}.`);
  }
  if (String(p.nome ?? "").trim().split(/\s+/).length < 2) throw new Erro("O nome do cliente precisa ter nome e sobrenome.");

  // Recalcula o frete no servidor para pegar a caixa certa do serviço escolhido
  const cot = (await cotar(p, servico)).find((q) => q.servico === String(servico));
  if (!cot || cot.erro || !cot.pacote) throw new Erro(`Serviço indisponível para este CEP: ${cot?.erro ?? "sem cotação"}`);

  const { user, end } = await origem();
  const { medidas, qtd } = await produtosDoPedido(p);
  const doc = soDigitos(p.cedula);
  const fone = soDigitos(p.telefone).replace(/^55(?=\d{10,11}$)/, "");

  const corpo: Record<string, unknown> = {
    from: {
      name: corta(`${user.firstname ?? ""} ${user.lastname ?? ""}`, 32),
      address: end.address, number: corta(end.number, 10), complement: corta(end.complement, 20),
      district: end.district, city: end.city, state_abbr: uf(end.state), postal_code: soDigitos(end.postal_code),
      email: user.email ?? undefined,
    },
    to: {
      name: corta(p.nome, 32),
      address: p.rua, number: corta(p.numero || "S/N", 10), complement: corta(p.complemento, 20),
      district: p.bairro, city: p.cidade, state_abbr: uf(p.departamento), postal_code: soDigitos(p.cep),
      ...(p.email ? { email: p.email } : {}),
      ...(fone.length >= 10 && fone.length <= 11 ? { phone: fone } : {}),
      ...(doc.length === 11 || doc.length === 14 ? { document: doc } : {}),
    },
    service: Number(servico),
    volumes: {
      height: Number(cot.pacote.dimensions?.height), width: Number(cot.pacote.dimensions?.width),
      length: Number(cot.pacote.dimensions?.length), weight: Number(cot.pacote.weight),
    },
    options: { receipt: false, own_hand: false, insurance_value: null, use_insurance_value: false },
    platform: "LibertyPOS",
  };
  // Declaração de conteúdo só quando houver CPF/CNPJ (exigido pelos Correios nesse caso)
  if ((doc.length === 11 || doc.length === 14) && medidas.valor_declarado) {
    corpo.products = [{ name: corta(p.produto, 60), quantity: qtd, unitary_value: Number(medidas.valor_declarado) }];
  }

  const criado = await sf("/cart", { method: "POST", body: JSON.stringify(corpo) });
  await salvar(p.id, {
    superfrete_id: criado.id, superfrete_servico: `${cot.empresa ?? ""} ${cot.nome}`.trim(),
    superfrete_status: "pending", valor_frete: Number(criado.price ?? cot.preco),
  });

  try {
    return await pagar({ ...p, superfrete_id: criado.id });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Erro(`Etiqueta criada, mas não foi paga: ${msg}. Recarregue o saldo e clique em "Pagar etiqueta".`, 402);
  }
}

export async function configurarWebhook() {
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/superfrete-webhook`;
  const { data: cfg } = await admin.from("integracoes_config").select("valor").eq("chave", "superfrete_webhook_secret").maybeSingle();
  const lista = (await sf("/webhook")) as any[];
  const existente = (lista ?? []).find((w) => w.url === url);
  if (existente && cfg) return { ok: true, ja_existia: true, id: existente.id };
  if (existente) await sf(`/webhook/${existente.id}`, { method: "DELETE" });
  const w = await sf("/webhook", {
    method: "POST",
    body: JSON.stringify({
      name: "LibertyPOS", url,
      events: ["order.released", "order.generated", "order.posted", "order.delivered", "order.cancelled", "tracking.updated"],
    }),
  });
  const { error } = await admin.from("integracoes_config").upsert({
    chave: "superfrete_webhook_secret", valor: w.secret_token, updated_at: new Date().toISOString(),
  });
  if (error) throw new Erro(error.message, 500);
  return { ok: true, id: w.id };
}


/** Saldo da carteira e endereço de origem. */
export async function saldo() {
  const { user: u, end } = await origem();
  return { saldo: Number(u.balance ?? 0), conta: `${u.firstname ?? ""} ${u.lastname ?? ""}`.trim(), origem: end };
}

/** Cancela a etiqueta do pedido (o valor volta para o saldo da SuperFrete). */
export async function cancelar(p: Record<string, any>, motivo?: string) {
  if (!p.superfrete_id || p.superfrete_status === "canceled") throw new Erro("Este pedido não tem etiqueta ativa.");
  await sf("/order/cancel", {
    method: "POST",
    body: JSON.stringify({ order: { id: p.superfrete_id, description: corta(motivo || "Cancelado pelo painel", 200) } }),
  });
  await salvar(p.id, { superfrete_status: "canceled", status_envio: "a enviar", etiqueta_envio_url: null });
  return { ok: true };
}

/** Paga uma etiqueta que ficou pendente. */
export async function pagarPendente(p: Record<string, any>) {
  if (!p.superfrete_id) throw new Erro("Este pedido não tem etiqueta para pagar.");
  if (p.superfrete_status !== "pending") throw new Erro("Esta etiqueta já foi paga ou cancelada.", 409);
  return await pagar(p);
}
