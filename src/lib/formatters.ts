import { StatusPagamento, StatusEnvio, StatusCobranca } from "@/types/pedido";

const COTACAO_UYU_BRL = 7.98; // 1 BRL = 7.98 UYU
const COTACAO_ARS_BRL = 268.56; // 1 BRL = 268.56 ARS
export const COTACAO_MXN_BRL = 3.38; // 1 BRL ≈ 3.38 MXN (nov/2026)
const COTACAO_ARS_USD = 0.00083; // 1 ARS ≈ 0.00083 USD

let _activePais: string = "UY";

export function setActivePais(pais: string) {
  _activePais = pais;
}

export function formatCurrency(value: number): string {
  let valueBRL: number;
  if (_activePais === "AR") {
    valueBRL = value / COTACAO_ARS_BRL;
  } else if (_activePais === "MX") {
    valueBRL = value / COTACAO_MXN_BRL;
  } else if (_activePais === "BR") {
    valueBRL = value;
  } else {
    valueBRL = value / COTACAO_UYU_BRL;
  }
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valueBRL);
}

export function formatARS(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatBRLFromARS(valueARS: number): string {
  const valueBRL = valueARS / COTACAO_ARS_BRL;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valueBRL);
}

export function formatUSD(valueARS: number): string {
  const valueUSD = valueARS * COTACAO_ARS_USD;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valueUSD);
}

export function arsToUsd(valueARS: number): number {
  return valueARS * COTACAO_ARS_USD;
}

export function parseLocalDate(date: string): Date {
  // If the date is just YYYY-MM-DD, parse as local noon to avoid timezone shift
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return new Date(date + "T12:00:00-03:00");
  }
  // If it's an ISO string without timezone, treat as São Paulo time
  if (/^\d{4}-\d{2}-\d{2}T[\d:]+$/.test(date)) {
    return new Date(date + "-03:00");
  }
  return new Date(date);
}

/**
 * Returns the current date/time in São Paulo timezone
 */
export function nowInSaoPaulo(): Date {
  const spFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = spFormatter.formatToParts(new Date());
  const get = (type: string) => parts.find(p => p.type === type)?.value || "0";
  return new Date(`${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}-03:00`);
}

/**
 * Returns today's date string (YYYY-MM-DD) in São Paulo timezone
 */
/** Fuso de cada operação: o dia do pedido é o dia no país da venda. */
export const FUSO_PAIS: Record<string, string> = { MX: "America/Mexico_City", BR: "America/Sao_Paulo" };

/** Data de hoje (AAAA-MM-DD) no país: México no horário do México, Brasil no de Brasília. */
export function hojeDoPais(pais?: string | null): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: FUSO_PAIS[pais ?? ""] ?? "America/Sao_Paulo" });
}

export function todayInSaoPaulo(): string {
  // sv-SE locale always returns "YYYY-MM-DD" — same format used when saving data_pagamento
  return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}

export function formatDate(date: string | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(parseLocalDate(date));
}

export const statusPagamentoConfig: Record<StatusPagamento, { label: string; className: string }> = {
  pago: { label: "Pago", className: "status-paid" },
  pendente: { label: "Pendente", className: "status-pending" },
  inadimplente: { label: "Inadimplente", className: "status-overdue" },
};

export const statusEnvioConfig: Record<StatusEnvio, { label: string; className: string }> = {
  "não enviado": { label: "Não Enviado", className: "status-overdue" },
  enviado: { label: "Enviado", className: "status-sent" },
  "a retirar": { label: "A Retirar", className: "status-pending" },
  retirado: { label: "Retirado", className: "status-paid" },
  // BR (LogZZ) statuses
  "a enviar": { label: "Não Enviado", className: "status-overdue" },
  "saldo de expedição insuficiente": { label: "Saldo Insuficiente", className: "status-overdue" },
  "em separação": { label: "Em Separação", className: "status-pending" },
  "entregue": { label: "Entregue", className: "status-paid" },
  "em devolução": { label: "Em Devolução", className: "status-pending" },
  "devolvido": { label: "Devolvido", className: "status-overdue" },
  "sem estoque": { label: "Sem Estoque", className: "status-overdue" },
  "aguardando retirada": { label: "Aguardando Retirada", className: "status-pending" },
  "problema no envio": { label: "Problema no Envio", className: "status-overdue" },
  "cancelado": { label: "Cancelado", className: "status-overdue" },
};

export const statusEnvioUY: StatusEnvio[] = ["não enviado", "enviado", "a retirar", "retirado", "devolvido", "cancelado"];
// México: preenchidos pela sincronização da Skydropx (função skydropx-sync)
export const statusEnvioMX: StatusEnvio[] = ["não enviado", "a enviar", "enviado", "a retirar", "entregue", "problema no envio", "em devolução", "devolvido", "cancelado"];
export const statusEnvioBR: StatusEnvio[] = ["a enviar", "saldo de expedição insuficiente", "em separação", "enviado", "entregue", "em devolução", "devolvido", "sem estoque", "aguardando retirada", "problema no envio", "cancelado"];

export function formasPagamentoDoPais(pais: string): { value: string; label: string }[] {
  return pais === "MX"
    ? [{ value: "oxxo", label: "OXXO" }, { value: "spei", label: "SPEI" }]
    : [{ value: "pix", label: "PIX" }, { value: "cartao", label: "Cartão" }, { value: "boleto", label: "Boleto" }];
}

// Pedidos criados pela IA trazem texto livre; nesse caso o seletor mostra "Selecionar" em vez de ficar em branco
export function formaPagamentoSelecionada(forma: string | undefined, pais: string): string {
  const v = (forma ?? "").trim().toLowerCase();
  return formasPagamentoDoPais(pais).some((f) => f.value === v) ? v : "";
}

export function statusEnvioDoPais(pais: string): StatusEnvio[] {
  return pais === "BR" ? statusEnvioBR : pais === "MX" ? statusEnvioMX : statusEnvioUY;
}

// No México "a enviar" quer dizer que a guia já existe e falta a transportadora coletar
export function labelStatusEnvio(status: StatusEnvio, pais: string): string {
  if (pais === "MX" && status === "a enviar") return "Guia Criada";
  return statusEnvioConfig[status]?.label ?? status;
}

// A previsão passou e o pedido ainda não foi entregue, retirado, devolvido nem cancelado
export function entregaAtrasada(p: { previsao_entrega?: string | null; status_envio: StatusEnvio; pais?: string | null }): boolean {
  return !!p.previsao_entrega && p.previsao_entrega < hojeDoPais(p.pais) &&
    !["entregue", "retirado", "a retirar", "aguardando retirada", "em devolução", "devolvido", "cancelado"].includes(p.status_envio);
}

export function formatDateTime(date: string | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
  }).format(new Date(date));
}

export const statusCobrancaConfig: Record<StatusCobranca, { label: string; className: string }> = {
  pendente: { label: "Pendente", className: "status-pending" },
  "pre enviado": { label: "Pré Enviado", className: "status-sent" },
  "funil enviado": { label: "Funil Enviado", className: "status-sent" },
  "funil a retirar": { label: "Funil A Retirar", className: "status-pending" },
  "funil retirado": { label: "Funil Retirado", className: "status-paid" },
  "1-follow (a retirar)": { label: "1-Follow (A Retirar)", className: "status-pending" },
  "2-follow (a retirar)": { label: "2-Follow (A Retirar)", className: "status-pending" },
  "3-follow (a retirar)": { label: "3-Follow (A Retirar)", className: "status-pending" },
  "4-follow (a retirar)": { label: "4-Follow (A Retirar)", className: "status-pending" },
  "1-recobrança (a retirar)": { label: "1-Recobrança (A Retirar)", className: "status-overdue" },
  "2-recobrança (a retirar)": { label: "2-Recobrança (A Retirar)", className: "status-overdue" },
  "3-recobrança (a retirar)": { label: "3-Recobrança (A Retirar)", className: "status-overdue" },
  "1-follow (retirado)": { label: "1-Follow (Retirado)", className: "status-paid" },
  "2-follow (retirado)": { label: "2-Follow (Retirado)", className: "status-paid" },
  "3-follow (retirado)": { label: "3-Follow (Retirado)", className: "status-paid" },
  "4-follow (retirado)": { label: "4-Follow (Retirado)", className: "status-paid" },
  "1-recobrança (retirado)": { label: "1-Recobrança (Retirado)", className: "status-overdue" },
  "2-recobrança (retirado)": { label: "2-Recobrança (Retirado)", className: "status-overdue" },
  "pedido pre enviado": { label: "Pedido Pré Enviado", className: "status-sent" },
  "pedido enviado": { label: "Pedido Enviado", className: "status-sent" },
  "pedido entregue": { label: "Pedido Entregue", className: "status-paid" },
};

// Keep backward compat alias
export const statusConfig = statusPagamentoConfig;

export function formatMXN(value: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

// Valor de um pedido: em pesos para o México, nas regras atuais para os outros países
export function formatValorPedido(value: number, pais?: string): string {
  return pais === "MX" ? formatMXN(value) : formatCurrency(value);
}
