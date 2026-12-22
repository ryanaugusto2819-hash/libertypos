// Dashboard de Vendas: o que entrou no período (pela data de entrada do pedido).
import { useMemo, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ShoppingBag, DollarSign, Receipt, Boxes, Send, XCircle, Truck, Package, Coins } from "lucide-react";
import { labelStatusEnvio } from "@/lib/formatters";
import {
  type PedidoDash, type Periodo, agrupar, cancelado, dia, horaSP, serieDiaria, soma, topN, variacao,
} from "./metrics";
import { Alternador, ChartCard, Dica, PRIMARIA, Ranking, StatCard, Vazio, eixo, grade } from "./ui";

const ENVIADO = ["enviado", "entregue", "retirado", "a retirar", "aguardando retirada"];
const CUSTO_UNIDADE_BR = 13; // R$ por unidade (custo do produto)

interface Props {
  atual: PedidoDash[]; // pedidos do período, inclusive cancelados
  anterior: PedidoDash[]; // período anterior, inclusive cancelados
  periodo: Periodo;
  pais: string;
  moeda: (n: number) => string;
  moedaCurta: (n: number) => string;
  emReais?: (n: number) => string | null; // equivalente em R$ (México)
}

export function VendasView({ atual, anterior, periodo, pais, moeda, moedaCurta, emReais }: Props) {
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

    return {
      ok, okAnt: okAnt.length, fat, fatAnt, un, unAnt, ticket, ticketAnt, canc, cancAnt,
      taxaExp: ok.length ? (exp / ok.length) * 100 : 0,
      taxaExpAnt: okAnt.length ? (expAnt / okAnt.length) * 100 : 0,
      serie: serieDiaria(ok, periodo, (p) => dia(p.data_entrada)),
      horas, semHora, pico,
      produtos: topN(agrupar(ok, (p) => p.produto), 7),
      estados: topN(agrupar(ok, (p) => p.departamento), 8),
      instancias: topN(agrupar(ok, (p) => p.wpp_cobranca ?? ""), 6),
      envio: agrupar(atual, (p) => labelStatusEnvio(p.status_envio, pais), () => 1),
      frete: soma(ok, (p) => Number(p.valor_frete) || 0),
    };
  }, [atual, anterior, periodo, pais]);

  const diasComVenda = v.serie.filter((d) => d.qtd > 0).length;
  const melhorDia = v.serie.reduce((a, b) => (b.valor > a.valor ? b : a), v.serie[0] ?? { rotulo: "-", valor: 0, qtd: 0 });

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
          delta={variacao(v.taxaExp, v.taxaExpAnt)} dica="Pedidos já enviados, entregues ou retirados ÷ pedidos do período" />
        <StatCard titulo="Cancelados" valor={String(v.canc)} icone={XCircle} cor="0 84% 60%" menorEhMelhor
          delta={variacao(v.canc, v.cancAnt)} detalhe={atual.length ? `${((v.canc / atual.length) * 100).toFixed(0)}% dos pedidos` : undefined} />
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

      {/* Rankings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <ChartCard titulo="Top produtos" subtitulo="Faturamento · pedidos">
          <Ranking itens={v.produtos} formatar={moeda} />
        </ChartCard>
        <ChartCard titulo="Vendas por estado" subtitulo="Onde estão os clientes">
          <Ranking itens={v.estados} formatar={moeda} cor="var(--chart-1)" />
        </ChartCard>
        <ChartCard titulo="Vendas por instância" subtitulo="Número de WhatsApp que fechou a venda">
          <Ranking itens={v.instancias} formatar={moeda} cor="var(--chart-3)" />
        </ChartCard>
      </div>

      {/* Status de envio + custos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <ChartCard className="lg:col-span-2" titulo="Status de envio" subtitulo="Situação logística dos pedidos do período">
          {v.envio.length ? (
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
              {v.envio.map((s) => (
                <div key={s.nome} className="flex items-center gap-3 text-xs">
                  <Truck className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="flex-1 truncate text-card-foreground">{s.nome}</span>
                  <div className="w-24 h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(s.qtd / atual.length) * 100}%`, background: PRIMARIA }} />
                  </div>
                  <span className="w-14 text-right tabular-nums font-semibold text-card-foreground">
                    {s.qtd} <span className="text-muted-foreground font-normal">{((s.qtd / atual.length) * 100).toFixed(0)}%</span>
                  </span>
                </div>
              ))}
            </div>
          ) : <Vazio />}
        </ChartCard>

        <ChartCard titulo="Custos e margem" subtitulo={pais === "BR" ? "Estimativa do período" : "Frete do período"}>
          <dl className="space-y-2.5 text-xs">
            <Linha icone={Package} rotulo="Frete" valor={moeda(v.frete)} />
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

function Linha({ icone: I, rotulo, valor, forte }: { icone: typeof Package; rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <I className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      <dt className="flex-1 text-muted-foreground">{rotulo}</dt>
      <dd className={forte ? "font-bold text-card-foreground tabular-nums" : "font-semibold text-card-foreground tabular-nums"}>{valor}</dd>
    </div>
  );
}
