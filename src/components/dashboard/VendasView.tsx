// Dashboard de Vendas: o que entrou no período (pela data de entrada do pedido).
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  ShoppingBag, DollarSign, Receipt, Boxes, Send, XCircle, Package, Coins, Megaphone, Target, Percent, MousePointerClick, Info,
} from "lucide-react";
import { labelStatusEnvio } from "@/lib/formatters";
import type { Produto, Sincronizacao } from "@/lib/produtos";
import { UltimaAtualizacao } from "./EstoqueCards";
import {
  type PedidoDash, type Periodo, agrupar, cancelado, dia, horaSP, serieDiaria, soma, variacao,
} from "./metrics";
import { type GastoAds, type LeadDia, type MetricaProduto, estados, pctTxt, porProduto } from "./analise";
import { Alternador, ChartCard, Dica, PRIMARIA, Ranking, SERIE, StatCard, Vazio, eixo, grade } from "./ui";

const ENVIADO = ["enviado", "entregue", "retirado", "a retirar", "aguardando retirada", "problema no envio", "em devolução", "devolvido"];
const CUSTO_UNIDADE_BR = 13; // R$ por unidade (custo do produto)

interface Props {
  atual: PedidoDash[]; // pedidos do período, inclusive cancelados
  anterior: PedidoDash[]; // período anterior, inclusive cancelados
  periodo: Periodo;
  pais: string;
  moeda: (n: number) => string;
  moedaCurta: (n: number) => string;
  emReais?: (n: number) => string | null; // equivalente em R$ (México)
  produtos: Produto[];
  gastos: GastoAds[];
  leads: LeadDia[];
  isAdmin: boolean;
  sincLibertyOffer?: Sincronizacao;
  onSincronizado?: () => void;
}

export function VendasView({ atual, anterior, periodo, pais, moeda, moedaCurta, emReais, produtos, gastos, leads, isAdmin, sincLibertyOffer, onSincronizado }: Props) {
  const [sincronizando, setSincronizando] = useState(false);
  const sincronizar = async () => {
    setSincronizando(true);
    try {
      const { data, error } = await supabase.functions.invoke("sync-libertyoffer", { body: {} });
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? "Falha na sincronização");
      toast.success(`Atualizado: ${data.gastos_gravados} dias de gasto e ${data.leads_total} leads`);
      onSincronizado?.();
    } catch (e: any) {
      toast.error(e.message ?? "Falha ao atualizar");
    } finally {
      setSincronizando(false);
    }
  };
  const [modo, setModo] = useState<"valor" | "qtd">("valor");

  const v = useMemo(() => {
    const ok = atual.filter((p) => !cancelado(p));
    const okAnt = anterior.filter((p) => !cancelado(p));
    const fat = soma(ok), fatAnt = soma(okAnt);
    const un = soma(ok, (p) => Number(p.quantidade) || 0), unAnt = soma(okAnt, (p) => Number(p.quantidade) || 0);
    const ticket = ok.length ? fat / ok.length : 0;
    const ticketAnt = okAnt.length ? fatAnt / okAnt.length : 0;
    const exp = ok.filter((p) => ENVIADO.includes(p.status_envio)).length;
    const expAnt = okAnt.filter((p) => ENVIADO.includes(p.status_envio)).length;
    const canc = atual.length - ok.length, cancAnt = anterior.length - okAnt.length;

    const horas = Array.from({ length: 24 }, (_, h) => ({ hora: `${String(h).padStart(2, "0")}h`, qtd: 0, valor: 0 }));
    let semHora = 0;
    for (const p of ok) {
      const h = horaSP(p.created_at);
      if (h === null) { semHora++; continue; }
      horas[h].qtd += 1;
      horas[h].valor += Number(p.valor) || 0;
    }
    const pico = horas.reduce((a, b) => (b.qtd > a.qtd ? b : a), horas[0]);

    const prod = porProduto(atual, produtos, gastos, leads, periodo);
    // Série diária empilhada por produto
    const serieProd = serieDiaria(ok, periodo, (p) => dia(p.data_entrada)).map((d) => {
      const linha: Record<string, string | number> = { rotulo: d.rotulo };
      for (const it of prod.itens) linha[it.nome] = it.serie.get(d.dia) ?? 0;
      return linha;
    });
    const envio = agrupar(atual, (p) => labelStatusEnvio(p.status_envio, pais), () => 1)
      .map((s) => ({ ...s, valor: s.qtd }));

    return {
      ok, okAnt: okAnt.length, fat, fatAnt, un, unAnt, ticket, ticketAnt, canc, cancAnt,
      taxaExp: ok.length ? (exp / ok.length) * 100 : 0,
      taxaExpAnt: okAnt.length ? (expAnt / okAnt.length) * 100 : 0,
      serie: serieDiaria(ok, periodo, (p) => dia(p.data_entrada)),
      horas, semHora, pico, prod, serieProd, envio,
      estados: estados(atual),
      frete: soma(ok, (p) => Number(p.valor_frete) || 0),
    };
  }, [atual, anterior, periodo, pais, produtos, gastos, leads]);

  const diasComVenda = v.serie.filter((d) => d.qtd > 0).length;
  const melhorDia = v.serie.reduce((a, b) => (b.valor > a.valor ? b : a), v.serie[0] ?? { rotulo: "-", valor: 0, qtd: 0 });
  const corProduto = (i: number) => SERIE[i % SERIE.length];
  const comAds = v.prod.itens.filter((p) => p.cpa !== null);

  return (
    <div className="space-y-3">
      {/* Indicadores */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard destaque titulo="Faturamento" valor={moeda(v.fat)} icone={DollarSign} cor="152 69% 45%"
          detalhe={emReais?.(v.fat) ?? undefined} delta={variacao(v.fat, v.fatAnt)}
          dica="Soma do valor dos pedidos do período (sem cancelados)" />
        <StatCard titulo="Pedidos" valor={String(v.ok.length)} icone={ShoppingBag}
          delta={variacao(v.ok.length, v.okAnt)} />
        <StatCard titulo="Ticket médio" valor={moeda(v.ticket)} icone={Receipt} cor="200 85% 55%"
          delta={variacao(v.ticket, v.ticketAnt)} dica="Faturamento ÷ número de pedidos" />
        <StatCard titulo="Unidades vendidas" valor={String(v.un)} icone={Boxes} cor="38 92% 52%" delta={variacao(v.un, v.unAnt)} />
        <StatCard titulo="Taxa de expedição" valor={`${v.taxaExp.toFixed(0)}%`} icone={Send} cor="168 76% 45%"
          delta={variacao(v.taxaExp, v.taxaExpAnt)} dica="Pedidos que já saíram com a transportadora ÷ pedidos do período" />
        <StatCard titulo="Cancelados" valor={String(v.canc)} icone={XCircle} cor="0 84% 60%" menorEhMelhor
          delta={variacao(v.canc, v.cancAnt)} detalhe={atual.length ? `${((v.canc / atual.length) * 100).toFixed(0)}% dos pedidos` : undefined} />
      </div>

      {isAdmin && v.prod.itens.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Produtos</p>
          <span className="text-[10px] text-muted-foreground">Gasto em ads, CPA e conversão vêm do LibertyOffer (não são em tempo real):</span>
          <UltimaAtualizacao rotulo="Dados de" em={sincLibertyOffer?.dados_de ?? sincLibertyOffer?.sincronizado_em} limiteHoras={26} />
          {sincLibertyOffer?.sincronizado_em && <span className="text-[10px] text-muted-foreground">· conferido {sincLibertyOffer && new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(sincLibertyOffer.sincronizado_em))}</span>}
          <button onClick={sincronizar} disabled={sincronizando}
            className="ml-auto inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border bg-background/50 text-[11px] font-semibold hover:bg-muted disabled:opacity-60"
            title="Traz agora do LibertyOffer o gasto da Meta e os leads mais recentes">
            <RefreshCw className={`h-3.5 w-3.5 ${sincronizando ? "animate-spin" : ""}`} /> {sincronizando ? "Atualizando..." : "Atualizar agora"}
          </button>
        </div>
      )}

      {/* Card de cada produto */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {v.prod.itens.map((it, i) => <CardProduto key={it.id} it={it} cor={corProduto(i)} moeda={moeda} isAdmin={isAdmin} />)}
      </div>
      {isAdmin && v.prod.gastoSemProduto > 0 && (
        <div className="panel p-3 flex gap-2 text-[11px] text-muted-foreground">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <p>{moeda(v.prod.gastoSemProduto)} de tráfego do período não está ligado a nenhum produto, então fica fora do CPA. No Financeiro, escolha o produto na saída de tráfego.</p>
        </div>
      )}

      {/* Dashboard dos produtos */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Faturamento por produto" subtitulo="Por dia, no período">
          {diasComVenda ? (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={v.serieProd} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid {...grade} />
                  <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis tick={eixo} tickLine={false} axisLine={false} width={56} tickFormatter={moedaCurta} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }} content={<Dica formatar={(n: number) => moeda(n)} />} />
                  <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 11 }}
                    formatter={(x: string) => <span style={{ color: "hsl(var(--muted-foreground))" }}>{x}</span>} />
                  {v.prod.itens.map((it, i) => (
                    <Bar key={it.id} dataKey={it.nome} stackId="p" fill={corProduto(i)} stroke="hsl(var(--card))" strokeWidth={1}
                      maxBarSize={26} radius={i === v.prod.itens.length - 1 ? [4, 4, 0, 0] : 0} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio />}
        </ChartCard>

        <div className="flex flex-col gap-3">
          <ChartCard titulo="Estoque vendido por produto" subtitulo="Unidades (frascos) · pedidos">
            <Ranking formatar={(n) => `${n} un`} cor="var(--chart-4)"
              itens={v.prod.itens.filter((p) => p.pedidos).map((p) => ({ nome: p.nome, valor: p.unidades, qtd: p.pedidos }))} />
          </ChartCard>
          {isAdmin && comAds.length > 0 && (
            <ChartCard titulo="Ticket médio x CPA" subtitulo="Quanto cada pedido traz e quanto custou em anúncios">
              <div className="h-[150px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comAds.map((p) => ({ nome: p.nome, Ticket: p.ticket, CPA: p.cpa }))} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barGap={3}>
                    <CartesianGrid {...grade} />
                    <XAxis dataKey="nome" tick={eixo} tickLine={false} axisLine={false} />
                    <YAxis tick={eixo} tickLine={false} axisLine={false} width={48} tickFormatter={moedaCurta} />
                    <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }} content={<Dica formatar={(n: number) => moeda(n)} />} />
                    <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 11 }}
                      formatter={(x: string) => <span style={{ color: "hsl(var(--muted-foreground))" }}>{x}</span>} />
                    <Bar dataKey="Ticket" fill={SERIE[0]} radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="CPA" fill={SERIE[1]} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          )}
        </div>
      </div>

      {/* Linha do tempo + horário */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Vendas por dia"
          subtitulo={diasComVenda ? `Melhor dia: ${melhorDia.rotulo} · ${moeda(melhorDia.valor)} (${melhorDia.qtd} pedidos)` : "Histórico do período"}
          acoes={<Alternador<"valor" | "qtd"> valor={modo} onChange={setModo} opcoes={[["valor", "Valor"], ["qtd", "Qtd"]]} />}>
          {diasComVenda ? (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={v.serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gVendas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PRIMARIA} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={PRIMARIA} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...grade} />
                  <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis tick={eixo} tickLine={false} axisLine={false} width={modo === "valor" ? 56 : 28}
                    allowDecimals={false} tickFormatter={(n) => (modo === "valor" ? moedaCurta(n) : String(n))} />
                  <Tooltip cursor={{ stroke: "hsl(var(--border))" }}
                    content={<Dica formatar={(n: number) => (modo === "valor" ? moeda(n) : `${n} pedidos`)} />} />
                  <Area type="monotone" dataKey={modo} name={modo === "valor" ? "Faturamento" : "Pedidos"}
                    stroke={PRIMARIA} strokeWidth={2} fill="url(#gVendas)" activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--card))" }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio />}
        </ChartCard>

        <ChartCard titulo="Vendas por horário"
          subtitulo={v.pico.qtd ? `Pico às ${v.pico.hora} (horário de Brasília)` : "Hora em que o pedido entrou"}>
          {v.ok.length - v.semHora > 0 ? (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={v.horas} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid {...grade} />
                  <XAxis dataKey="hora" tick={eixo} tickLine={false} axisLine={false} interval={3} />
                  <YAxis tick={eixo} tickLine={false} axisLine={false} width={24} allowDecimals={false} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }} content={<Dica formatar={(n: number) => `${n} pedidos`} />} />
                  <Bar dataKey="qtd" name="Pedidos" radius={[4, 4, 0, 0]} maxBarSize={14}>
                    {v.horas.map((h) => <Cell key={h.hora} fill={h.hora === v.pico.hora ? "hsl(var(--warning))" : PRIMARIA} fillOpacity={h.hora === v.pico.hora ? 1 : 0.55} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio />}
        </ChartCard>
      </div>

      {/* Vendas por estado */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-3">
        <ChartCard className="xl:col-span-3" titulo="Vendas por estado" subtitulo="Faturamento dos 12 estados que mais compram">
          {v.estados.length ? (
            <div style={{ height: Math.max(200, Math.min(12, v.estados.length) * 26) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={v.estados.slice(0, 12).map((e) => ({ ...e, dicaTitulo: `${e.nome} · ${e.pedidos} pedidos` }))}
                  layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barCategoryGap={5}>
                  <CartesianGrid {...grade} horizontal={false} vertical />
                  <XAxis type="number" tick={eixo} tickLine={false} axisLine={false} tickFormatter={moedaCurta} />
                  <YAxis type="category" dataKey="nome" tick={eixo} tickLine={false} axisLine={false} width={120} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }} content={<Dica formatar={(n: number) => moeda(n)} />} />
                  <Bar dataKey="faturamento" name="Faturamento" fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio />}
        </ChartCard>

        <ChartCard className="xl:col-span-2" titulo="Ranking de estados" subtitulo="Pedidos, faturamento e participação">
          {v.estados.length ? (
            <div className="overflow-auto max-h-[340px] -mx-1">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-card">
                  <tr className="text-muted-foreground text-left">
                    <th className="font-semibold px-1 pb-2">Estado</th>
                    <th className="font-semibold px-1 pb-2 text-right">Pedidos</th>
                    <th className="font-semibold px-1 pb-2 text-right">Faturamento</th>
                    <th className="font-semibold px-1 pb-2 text-right">%</th>
                    <th className="font-semibold px-1 pb-2 text-right">Ticket</th>
                  </tr>
                </thead>
                <tbody>
                  {v.estados.map((e) => (
                    <tr key={e.nome} className="border-t border-border/60">
                      <td className="px-1 py-1.5 font-medium text-card-foreground truncate max-w-[130px]">{e.nome}</td>
                      <td className="px-1 py-1.5 text-right tabular-nums">{e.pedidos}</td>
                      <td className="px-1 py-1.5 text-right tabular-nums font-semibold text-card-foreground">{moeda(e.faturamento)}</td>
                      <td className="px-1 py-1.5 text-right tabular-nums text-muted-foreground">{v.fat ? ((e.faturamento / v.fat) * 100).toFixed(1) : "0"}%</td>
                      <td className="px-1 py-1.5 text-right tabular-nums text-muted-foreground">{moeda(e.pedidos ? e.faturamento / e.pedidos : 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Vazio />}
        </ChartCard>
      </div>

      {/* Status de envio + custos */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Status de envio" subtitulo="Situação logística dos pedidos do período">
          {v.envio.length ? (
            <div className="grid sm:grid-cols-[180px_1fr] gap-4 items-center">
              <div className="relative h-[170px] w-[170px] mx-auto">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={v.envio} dataKey="qtd" nameKey="nome" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="hsl(var(--card))" strokeWidth={2}>
                      {v.envio.map((s, i) => <Cell key={s.nome} fill={corStatus(i)} />)}
                    </Pie>
                    <Tooltip content={<Dica formatar={(n: number) => `${n} pedidos`} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] text-muted-foreground">Pedidos</span>
                  <span className="text-sm font-bold text-card-foreground tabular-nums">{atual.length}</span>
                </div>
              </div>
              <ul className="space-y-2">
                {v.envio.map((s, i) => (
                  <li key={s.nome} className="flex items-center gap-3 text-xs">
                    <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: corStatus(i) }} />
                    <span className="flex-1 truncate text-card-foreground">{s.nome}</span>
                    <div className="w-28 h-1.5 rounded-full bg-muted overflow-hidden hidden sm:block">
                      <div className="h-full rounded-full" style={{ width: `${(s.qtd / atual.length) * 100}%`, background: corStatus(i) }} />
                    </div>
                    <span className="w-16 text-right tabular-nums font-semibold text-card-foreground">
                      {s.qtd} <span className="text-muted-foreground font-normal">{((s.qtd / atual.length) * 100).toFixed(0)}%</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <Vazio />}
        </ChartCard>

        <ChartCard titulo="Custos e margem" subtitulo={pais === "BR" ? "Estimativa do período" : "Frete do período"}>
          <dl className="space-y-2.5 text-xs">
            <Linha icone={Package} rotulo="Frete" valor={moeda(v.frete)} />
            {isAdmin && v.prod.gastoTotal > 0 && <Linha icone={Megaphone} rotulo="Tráfego (Financeiro)" valor={moeda(v.prod.gastoTotal)} />}
            {isAdmin && v.prod.gastoTotal > 0 && <Linha icone={Target} rotulo="CPA médio geral" valor={moeda(v.ok.length ? v.prod.gastoTotal / v.ok.length : 0)} />}
            {pais === "BR" && (
              <>
                <Linha icone={Boxes} rotulo={`Custo produtos (${v.un} un × R$ ${CUSTO_UNIDADE_BR},00)`} valor={moeda(v.un * CUSTO_UNIDADE_BR)} />
                <div className="border-t border-border pt-2.5">
                  <Linha icone={Coins} rotulo="Margem estimada" valor={moeda(v.fat - v.frete - v.un * CUSTO_UNIDADE_BR)} forte />
                </div>
              </>
            )}
          </dl>
        </ChartCard>
      </div>
    </div>
  );
}

/** Até 6 status com cores da série; o resto em cinza (cor nunca se repete). */
const corStatus = (i: number) => (i < SERIE.length ? SERIE[i] : "hsl(var(--muted-foreground))");

function CardProduto({ it, cor, moeda, isAdmin }: { it: MetricaProduto; cor: string; moeda: (n: number) => string; isAdmin: boolean }) {
  const itens: [string, string, typeof Receipt, string?][] = [
    ["Pedidos", `${it.pedidos} · ${it.unidades} un`, ShoppingBag],
    ["Ticket médio", moeda(it.ticket), Receipt],
    ["CPA médio", it.cpa !== null ? moeda(it.cpa) : "—", Target, "Gasto em ads do produto ÷ pedidos do produto"],
    ["Gasto em ads", it.gastoAds !== null ? moeda(it.gastoAds) : "—", Megaphone, "Saídas de Tráfego no Financeiro ligadas a este produto"],
    ["Taxa de recebimento", pctTxt(it.taxaRecebimento), Percent, "Pagos ÷ pedidos entregues, devolvidos ou com problema no envio"],
    ["Taxa de conversão", pctTxt(it.conversao, 1), MousePointerClick, it.leads ? `${it.pedidos} pedidos ÷ ${it.leads} leads` : "Precisa dos leads do período (bot do Grok ou MCP)"],
  ];
  return (
    <div className="panel p-4 animate-fade-in" style={{ borderTop: `3px solid ${cor}` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-card-foreground truncate">{it.nome}</p>
          {it.descricao && <p className="text-[11px] text-muted-foreground">{it.descricao}</p>}
        </div>
        <div className="text-right">
          <p className="text-lg font-bold tabular-nums text-card-foreground">{moeda(it.faturamento)}</p>
          <p className="text-[10px] text-muted-foreground">faturamento no período</p>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
        {itens.filter((_, i) => isAdmin || i < 2 || i === 4).map(([r, val, I, dica]) => (
          <div key={r} className="rounded-lg bg-background/50 border border-border/60 px-2.5 py-2" title={dica}>
            <p className="text-[10px] text-muted-foreground flex items-center gap-1"><I className="h-3 w-3" />{r}</p>
            <p className="text-sm font-semibold tabular-nums text-card-foreground mt-0.5">{val}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Linha({ icone: I, rotulo, valor, forte }: { icone: typeof Package; rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <I className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      <dt className="flex-1 text-muted-foreground">{rotulo}</dt>
      <dd className={forte ? "font-bold text-card-foreground tabular-nums" : "font-semibold text-card-foreground tabular-nums"}>{valor}</dd>
    </div>
  );
}
