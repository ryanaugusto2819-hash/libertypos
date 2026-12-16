// Regras puras da sincronização Skydropx -> LibertyPOS (sem rede e sem banco, para poder testar).
export type Envio = {
  id: string; guia: string; transportadora: string; status: string; cancelado: boolean;
  criado: string; nome: string; telefone: string; cep: string;
  link: string; custo: number; prazoDias: number | null;
};
export type Pedido = {
  id: string; nome: string; telefone: string; cep: string; codigo_rastreamento: string | null;
  status_envio: string; data_envio: string | null; data_entrada: string;
  valor_frete?: number | null; transportadora?: string | null; link_rastreio?: string | null;
  previsao_entrega?: string | null; rastreio_consultado_em?: string | null;
};
export type Mudanca = { id: string; antes: Pedido; campos: Record<string, string> };

// Status da Skydropx -> status do LibertyPOS. Status fora da lista não mexe no pedido (só aparece no relatório).
export const MAPA: Record<string, string> = {
  created: "a enviar",
  picked_up: "enviado", in_transit: "enviado", last_mile: "enviado", out_for_delivery: "enviado", delivery_attempt: "enviado",
  delivered: "entregue",
  in_return: "em devolução",
};
// De quais status o robô pode sair. Assim um status mais avançado, ou posto à mão, nunca volta para trás.
const PODE_SAIR_DE: Record<string, string[]> = {
  "a enviar": ["não enviado"],
  "enviado": ["não enviado", "a enviar", "em separação"],
  "entregue": ["não enviado", "a enviar", "em separação", "enviado", "a retirar", "aguardando retirada"],
  "em devolução": ["não enviado", "a enviar", "em separação", "enviado", "a retirar", "aguardando retirada"],
};

const nomeN = (s?: string | null) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const foneN = (s?: string | null) => (s ?? "").replace(/\D/g, "").slice(-10);
const cepN = (s?: string | null) => (s ?? "").replace(/\D/g, "");

/** Converte uma página de GET /shipments (JSON:API com `included`) em envios simples. */
export function lerEnvios(pagina: any): Envio[] {
  const inc = new Map<string, any>((pagina?.included ?? []).map((i: any) => [`${i.type}:${i.id}`, i.attributes ?? {}]));
  const um = (rel: any) => { const r = Array.isArray(rel?.data) ? rel.data[0] : rel?.data; return r ? inc.get(`${r.type}:${r.id}`) ?? {} : {}; };
  return (pagina?.data ?? []).map((s: any) => {
    const a = s.attributes ?? {}, pac = um(s.relationships?.packages), para = um(s.relationships?.address_to);
    return {
      id: s.id, guia: String(a.master_tracking_number ?? pac.tracking_number ?? "").trim(),
      transportadora: a.carrier_name ?? "", status: pac.tracking_status ?? "",
      cancelado: /^cancel/.test(a.workflow_status ?? "") || /^cancel/.test(pac.tracking_status ?? ""),
      criado: a.created_at ?? "", nome: para.name ?? "", telefone: para.phone ?? "", cep: para.postal_code ?? "",
      link: /^https?:\/\//.test(pac.tracking_url_provider ?? "") ? pac.tracking_url_provider : "",
      custo: Number(a.total) || 0, prazoDias: Number(a.estimated_delivery_days) || null,
    };
  });
}

/** Mesmo CEP e, além disso, mesmo telefone ou mesmo nome. */
function mesmaPessoa(p: Pedido, e: Envio) {
  if (!cepN(p.cep) || cepN(p.cep) !== cepN(e.cep)) return false;
  const f = foneN(p.telefone);
  return (f.length === 10 && f === foneN(e.telefone)) || (!!nomeN(p.nome) && nomeN(p.nome) === nomeN(e.nome));
}

export function calcular(pedidos: Pedido[], todos: Envio[], hoje: string) {
  const envios = todos.filter((e) => !e.cancelado && e.guia);
  const usadas = new Set(pedidos.map((p) => (p.codigo_rastreamento ?? "").trim()).filter(Boolean));
  const mudancas: Mudanca[] = [], ambiguos: string[] = [], desconhecidos = new Set<string>();
  const ligados: { pedido: Pedido; envio: Envio }[] = [];
  const semCodigo = pedidos.filter((p) => !(p.codigo_rastreamento ?? "").trim());
  const livres = envios.filter((e) => !usadas.has(e.guia));

  for (const p of pedidos) {
    const cod = (p.codigo_rastreamento ?? "").trim();
    const campos: Record<string, string> = {};
    let e: Envio | undefined;
    if (cod) e = envios.find((x) => x.guia === cod);
    else {
      // Envio criado até 1 dia antes do pedido (fuso) em diante
      const min = Date.parse(p.data_entrada) - 864e5;
      const cand = livres.filter((x) => mesmaPessoa(p, x) && Date.parse(x.criado) >= min);
      // Só liga quando é um para um: cliente com dois pedidos ou dois envios fica para conferência manual
      if (cand.length === 1 && semCodigo.filter((q) => mesmaPessoa(q, cand[0])).length === 1) {
        e = cand[0];
        campos.codigo_rastreamento = e.guia;
      } else if (cand.length) ambiguos.push(p.id);
    }
    if (!e) continue;
    ligados.push({ pedido: p, envio: e });
    const novo = MAPA[e.status];
    if (!novo) { if (e.status) desconhecidos.add(e.status); }
    else if (PODE_SAIR_DE[novo].includes(p.status_envio)) {
      campos.status_envio = novo;
      if ((novo === "enviado") && !p.data_envio) campos.data_envio = hoje;
    }
    if (Object.keys(campos).length) mudancas.push({ id: p.id, antes: p, campos });
  }
  return { mudancas, ligados, ambiguos, desconhecidos: [...desconhecidos] };
}

/** Lê as páginas começando pelos envios mais novos, seja qual for a ordem da API, e para quando a página inteira é antiga. */
export async function coletar(ler: (pagina: number) => Promise<any>, limite: number): Promise<Envio[]> {
  const datas = (l: Envio[]) => l.map((e) => Date.parse(e.criado));
  const primeira = await ler(1);
  const envios = lerEnvios(primeira);
  const total = Number(primeira.meta?.total_pages ?? 1);
  if (total <= 1) {
    if (primeira.meta?.next_page) throw new Error("A Skydropx não informou o total de páginas.");
    return envios;
  }
  const d1 = datas(envios);
  const crescente = d1[0] < d1[d1.length - 1];
  if (!crescente && Math.max(...d1) < limite) return envios;
  const paginas = Array.from({ length: total - 1 }, (_, i) => (crescente ? total - i : i + 2));
  for (const n of paginas) {
    const lote = lerEnvios(await ler(n));
    envios.push(...lote);
    if (lote.length && Math.max(...datas(lote)) < limite) break;
  }
  return [...new Map(envios.map((e) => [e.id, e])).values()];
}

export type Evento = { texto: string; local: string; em: string; status: string };
const NOMES: Record<string, string> = { fedex: "FedEx", dhl: "DHL", paquetexpress: "Paquetexpress", afimex: "Afimex", estafeta: "Estafeta", ampm: "AMPM" };

/** Dados do envio que não dependem do histórico. Só devolve o que mudou; não troca um frete já preenchido. */
export function dadosDoEnvio(p: Pedido, e: Envio) {
  const c: Record<string, unknown> = {};
  const nome = NOMES[e.transportadora] ?? e.transportadora;
  if (nome && nome !== p.transportadora) c.transportadora = nome;
  if (e.link && e.link !== p.link_rastreio) c.link_rastreio = e.link;
  if (e.custo > 0 && !Number(p.valor_frete)) c.valor_frete = e.custo;
  return c;
}

/** Eventos do rastreio, do mais novo para o mais antigo. Datas sem fuso vêm em UTC. */
export function lerEventos(resposta: any): Evento[] {
  return (Array.isArray(resposta?.data) ? resposta.data : []).map((i: any) => {
    const a = i.attributes ?? i;
    const d = String(a.date ?? "");
    const t = Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(d) ? d : `${d}Z`);
    return { texto: String(a.description ?? "").trim(), local: String(a.location ?? "").trim(), em: Number.isNaN(t) ? "" : new Date(t).toISOString(), status: String(a.status ?? "") };
  }).filter((x: Evento) => x.em).sort((a: Evento, b: Evento) => b.em.localeCompare(a.em));
}

const diaMX = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

/** Última movimentação, dia da coleta e previsão (coleta + prazo do serviço, em dias corridos). */
export function dadosDosEventos(eventos: Evento[], prazoDias: number | null) {
  const c: Record<string, unknown> = {};
  let coleta: string | null = null;
  if (eventos.length) {
    const u = eventos[0];
    c.ultima_movimentacao = [u.texto, u.local].filter(Boolean).join(" - ").slice(0, 300);
    c.ultima_movimentacao_em = u.em;
    const primeiro = eventos.filter((x) => x.status && x.status !== "created").pop();
    if (primeiro) {
      coleta = diaMX(primeiro.em);
      if (prazoDias) c.previsao_entrega = new Date(Date.parse(coleta) + prazoDias * 864e5).toISOString().slice(0, 10);
    }
  }
  return { campos: c, coleta };
}
