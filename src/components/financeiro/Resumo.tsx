// Resumo do Financeiro: resultado do caixa, indicadores, fluxo de caixa, lucro estimado x real e despesas.
import { useMemo, useState, type ReactNode } from "react";
import {
  Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Info, ShoppingCart, Target, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Alternador, ChartCard, Dica, SERIE, Vazio, eixo, grade } from "@/components/dashboard/ui";
import { cn } from "@/lib/utils";
import type { Periodo } from "@/components/dashboard/metrics";
import {
  type Categoria, type Lancamento, type Moeda, type Resumo as R, dataBR, fluxoDiario, moedaCurta, noPeriodo, pct,
} from "@/lib/financeiro";

const VERDE = "hsl(var(--success))";
const VERMELHO = "hsl(var(--destructive))";

export function Resumo({ r, lancs, categorias, periodo, moeda, codigoMoeda, fator = 1, taxaReal, onEditarTaxa, onVerTudo }: {
  r: R;
  lancs: Lancamento[];
  categorias: Categoria[];
  periodo: Periodo;
  moeda: (n: number) => string;
  codigoMoeda: Moeda;
  fator?: number; // conversão só para os rótulos dos gráficos (MXN → R$)
  taxaReal: { taxa: number; pedidos: number } | null;
  onEditarTaxa: () => void;
  onVerTudo: () => void;
}) {
  const curta = (n: number) => moedaCurta(n * fator, codigoMoeda);
  const [visao, setVisao] = useState<"mov" | "saldo">("mov");
  const fluxo = useMemo(() => fluxoDiario(lancs, periodo), [lancs, periodo]);
  const temFluxo = fluxo.some((d) => d.entradas || d.saidas);
  const nomeCat = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias]);
  // Cor fixa por categoria (ordem do plano de contas): a mesma categoria tem sempre a mesma cor
  const corCat = useMemo(() => {
    const ordem = categorias.filter((c) => c.tipo === "saida" && c.ativo).map((c) => c.nome);
    return (nome: string) => {
      const i = ordem.indexOf(nome);
      return i >= 0 && i < SERIE.length ? SERIE[i] : "hsl(var(--muted-foreground))";
    };
  }, [categorias]);
  const ultimos = useMemo(
    () => lancs.filter((l) => noPeriodo(l.data, periodo))
      .sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at)).slice(0, 7),
    [lancs, periodo],
  );
  const custos = r.saidasPorCategoria.filter((c) => c.conta_no_lucro);
  const maxCaixa = Math.max(r.entradas, r.saidas, 1);
  const positivo = r.saldo >= 0;

  return (
    <div className="space-y-3">
      {/* Resultado do caixa */}
      <div className="panel p-5 grid gap-5 md:grid-cols-2 2xl:grid-cols-[1.1fr_1.4fr_1fr] items-center">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Saldo do caixa no período</p>
          <p className={cn("text-3xl font-bold tracking-tight tabular-nums mt-1", positivo ? "text-success" : "text-destructive")}>{moeda(r.saldo)}</p>
          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
            {positivo ? <TrendingUp className="h-3.5 w-3.5 text-success" /> : <TrendingDown className="h-3.5 w-3.5 text-destructive" />}
            {positivo ? "Entrou mais do que saiu" : "Saiu mais do que entrou"} · {dataBR(periodo.inicio)} a {dataBR(periodo.fim)}
          </p>
        </div>

        <div className="space-y-3 md:border-l md:border-border md:pl-5">
          <BarraCaixa rotulo="Entrou" valor={moeda(r.entradas)} pct={(r.entradas / maxCaixa) * 100} cor={VERDE} icone={ArrowUpRight} />
          <BarraCaixa rotulo="Saiu" valor={moeda(r.saidas)} pct={(r.saidas / maxCaixa) * 100} cor={VERMELHO} icone={ArrowDownRight}
            nota={r.retiradas ? `inclui ${moeda(r.retiradas)} de retiradas` : undefined} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 2xl:grid-cols-2 gap-2 md:col-span-2 2xl:col-span-1 2xl:border-l 2xl:border-border 2xl:pl-5">
          <MiniInfo rotulo="Tráfego" valor={moeda(r.trafego)} />
          <MiniInfo rotulo="ROAS" valor={r.roas ? `${r.roas.toFixed(2).replace(".", ",")}x` : "—"} dica="Faturamento ÷ tráfego" />
          <MiniInfo rotulo="Tráfego por pedido" valor={r.custoTrafegoPorPedido ? moeda(r.custoTrafegoPorPedido) : "—"} />
          <MiniInfo rotulo="Já recebido" valor={r.faturamento ? pct((r.entradas / r.faturamento) * 100) : "—"} dica="Entradas ÷ faturamento do período" />
        </div>
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi titulo="Faturamento" valor={moeda(r.faturamento)} icone={ShoppingCart} tom="primary"
          linha={`${r.pedidos} pedidos · ticket ${moeda(r.ticketMedio)}`} dica="Valor dos pedidos que entraram no período, sem cancelados" />
        <Kpi titulo="Recebimento estimado" valor={moeda(r.recebimentoEstimado)} icone={Target} tom="info"
          linha={`${pct(r.taxa)} do faturamento${taxaReal ? ` · taxa real ${pct(taxaReal.taxa)}` : ""}`}
          acao={<button onClick={onEditarTaxa} className="text-[10px] text-primary hover:underline">ajustar</button>} />
        <Kpi titulo="Lucro estimado" valor={moeda(r.lucroEstimado)} icone={r.lucroEstimado >= 0 ? TrendingUp : TrendingDown}
          tom={r.lucroEstimado >= 0 ? "ok" : "ruim"} linha={r.margemEstimada !== null ? `margem ${pct(r.margemEstimada)}` : "sem faturamento no período"}
          dica="Recebimento estimado − custos" />
        <Kpi titulo="Lucro real" valor={moeda(r.lucroReal)} icone={Wallet} tom={r.lucroReal >= 0 ? "ok" : "ruim"}
          linha={r.margemReal !== null ? `margem ${pct(r.margemReal)}` : "nenhuma entrada ainda"} dica="Entradas − custos" />
      </div>

      {/* Fluxo de caixa + despesas */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Fluxo de caixa"
          subtitulo={visao === "mov" ? "Entradas e saídas por dia" : "Quanto o caixa acumulou ao longo do período"}
          acoes={<Alternador<"mov" | "saldo"> valor={visao} onChange={setVisao} opcoes={[["mov", "Entradas x saídas"], ["saldo", "Saldo acumulado"]]} />}>
          {temFluxo ? (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={fluxo} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
                  <CartesianGrid {...grade} />
                  <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis tick={eixo} tickLine={false} axisLine={false} width={56} tickFormatter={curta} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }} content={<Dica formatar={(n: number) => moeda(n)} />} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }}
                    formatter={(x: string) => <span style={{ color: "hsl(var(--muted-foreground))" }}>{x}</span>} />
                  {visao === "mov" ? (
                    <>
                      <Bar dataKey="entradas" name="Entradas" fill={VERDE} radius={[3, 3, 0, 0]} maxBarSize={14} />
                      <Bar dataKey="saidas" name="Saídas" fill={VERMELHO} fillOpacity={0.85} radius={[3, 3, 0, 0]} maxBarSize={14} />
                    </>
                  ) : (
                    <Line type="monotone" dataKey="saldo" name="Saldo acumulado" stroke="hsl(var(--primary))" strokeWidth={2} dot={false}
                      activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--card))" }} />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio texto="Nenhuma entrada ou saída lançada no período." />}
        </ChartCard>

        <ChartCard titulo="Despesas por categoria" subtitulo="Para onde foi o dinheiro">
          {r.saidasPorCategoria.length ? (
            <div className="flex flex-col items-center gap-3">
              <div className="relative h-[150px] w-[150px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={r.saidasPorCategoria} dataKey="valor" nameKey="nome" innerRadius={50} outerRadius={72} paddingAngle={2}
                      stroke="hsl(var(--card))" strokeWidth={2}>
                      {r.saidasPorCategoria.map((c) => <Cell key={c.nome} fill={corCat(c.nome)} />)}
                    </Pie>
                    <Tooltip content={<Dica formatar={(n: number) => moeda(n)} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] text-muted-foreground">Total</span>
                  <span className="text-xs font-bold tabular-nums">{curta(r.saidas)}</span>
                </div>
              </div>
              <ul className="w-full space-y-1.5">
                {r.saidasPorCategoria.map((c) => (
                  <li key={c.nome} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: corCat(c.nome) }} />
                    <span className="flex-1 truncate">{c.nome}{!c.conta_no_lucro && <span className="text-muted-foreground"> · fora do lucro</span>}</span>
                    <span className="tabular-nums font-semibold">{moeda(c.valor)}</span>
                    <span className="w-10 text-right tabular-nums text-muted-foreground">{r.saidas ? Math.round((c.valor / r.saidas) * 100) : 0}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <Vazio texto="Nenhuma saída lançada no período." />}
        </ChartCard>
      </div>

      {/* Estimado x real + últimos lançamentos */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Lucro estimado x real"
          subtitulo="Estimado: faturamento × taxa de recebimento. Real: o dinheiro que entrou de verdade.">
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                  <th className="text-left font-semibold px-1 pb-2" />
                  <th className="text-right font-semibold px-1 pb-2 w-36">Estimado</th>
                  <th className="text-right font-semibold px-1 pb-2 w-36">Real</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/50">
                  <td className="px-1 py-2">
                    <p className="font-medium">Receita</p>
                    <p className="text-[10px] text-muted-foreground">{moeda(r.faturamento)} faturados × {pct(r.taxa)} · real = entradas lançadas</p>
                  </td>
                  <td className="px-1 py-2 text-right tabular-nums font-semibold">{moeda(r.recebimentoEstimado)}</td>
                  <td className="px-1 py-2 text-right tabular-nums font-semibold">{moeda(r.entradas)}</td>
                </tr>
                {custos.map((c) => (
                  <tr key={c.nome} className="border-b border-border/50">
                    <td className="px-1 py-1.5 pl-3">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-sm" style={{ background: corCat(c.nome) }} />{c.nome}
                      </span>
                    </td>
                    <td className="px-1 py-1.5 text-right tabular-nums text-muted-foreground">− {moeda(c.valor)}</td>
                    <td className="px-1 py-1.5 text-right tabular-nums text-muted-foreground">− {moeda(c.valor)}</td>
                  </tr>
                ))}
                {!custos.length && (
                  <tr className="border-b border-border/50 text-muted-foreground">
                    <td className="px-1 py-1.5 pl-3">Nenhum custo lançado</td><td className="text-right px-1">—</td><td className="text-right px-1">—</td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td className="px-1 pt-3 font-bold text-sm">Lucro</td>
                  <td className={cn("px-1 pt-3 text-right tabular-nums font-bold text-sm", r.lucroEstimado >= 0 ? "text-success" : "text-destructive")}>{moeda(r.lucroEstimado)}</td>
                  <td className={cn("px-1 pt-3 text-right tabular-nums font-bold text-sm", r.lucroReal >= 0 ? "text-success" : "text-destructive")}>{moeda(r.lucroReal)}</td>
                </tr>
                <tr className="text-muted-foreground">
                  <td className="px-1 pt-0.5 text-[11px]">Margem</td>
                  <td className="px-1 pt-0.5 text-right tabular-nums text-[11px]">{r.margemEstimada !== null ? pct(r.margemEstimada) : "—"}</td>
                  <td className="px-1 pt-0.5 text-right tabular-nums text-[11px]">{r.margemReal !== null ? pct(r.margemReal) : "—"}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {(r.retiradas > 0 || Math.abs(r.recebidoNosPedidos - r.entradas) > 0.5) && (
            <div className="mt-3 rounded-md bg-muted/40 p-2.5 flex gap-2 text-[11px] text-muted-foreground">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {r.retiradas > 0 && <p>Retiradas dos sócios ({moeda(r.retiradas)}) saem do caixa, mas não entram no lucro.</p>}
                {Math.abs(r.recebidoNosPedidos - r.entradas) > 0.5 && (
                  <p>Conferência: pedidos marcados como pagos no período somam {moeda(r.recebidoNosPedidos)}; as entradas lançadas, {moeda(r.entradas)}.</p>
                )}
              </div>
            </div>
          )}
        </ChartCard>

        <ChartCard titulo="Últimos lançamentos" acoes={<button onClick={onVerTudo} className="text-[11px] text-primary hover:underline shrink-0">ver todos</button>}>
          {ultimos.length ? (
            <ul className="divide-y divide-border/60">
              {ultimos.map((l) => (
                <li key={l.id} className="py-2 flex items-center gap-3">
                  <div className={cn("h-7 w-7 rounded-md flex items-center justify-center shrink-0",
                    l.tipo === "entrada" ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive")}>
                    {l.tipo === "entrada" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{l.descricao}</p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {dataBR(l.data)} · {nomeCat.get(l.categoria_id ?? "") ?? "Sem categoria"}{l.plataforma ? ` · ${l.plataforma}` : ""}
                    </p>
                  </div>
                  <span className={cn("text-xs font-semibold tabular-nums whitespace-nowrap", l.tipo === "entrada" ? "text-success" : "text-destructive")}>
                    {l.tipo === "entrada" ? "+" : "−"} {moeda(l.valor)}
                  </span>
                </li>
              ))}
            </ul>
          ) : <Vazio texto="Nenhum lançamento no período." />}
        </ChartCard>
      </div>
    </div>
  );
}

function BarraCaixa({ rotulo, valor, pct: p, cor, icone: I, nota }: {
  rotulo: string; valor: string; pct: number; cor: string; icone: typeof ArrowUpRight; nota?: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><I className="h-3.5 w-3.5" style={{ color: cor }} />{rotulo}</span>
        <span className="text-base font-bold tabular-nums">{valor}</span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${p > 0 ? Math.max(p, 2) : 0}%`, background: cor }} />
      </div>
      {nota && <p className="text-[10px] text-muted-foreground mt-1">{nota}</p>}
    </div>
  );
}

function MiniInfo({ rotulo, valor, dica }: { rotulo: string; valor: string; dica?: string }) {
  return (
    <div className="rounded-lg bg-background/50 border border-border/60 px-3 py-2 min-w-0" title={dica}>
      <p className="text-[10px] text-muted-foreground truncate">{rotulo}</p>
      <p className="text-sm font-semibold tabular-nums mt-0.5 truncate">{valor}</p>
    </div>
  );
}

const TONS = {
  primary: "bg-primary/15 text-primary",
  info: "bg-sky-500/15 text-sky-400",
  ok: "bg-success/15 text-success",
  ruim: "bg-destructive/15 text-destructive",
} as const;

function Kpi({ titulo, valor, icone: I, tom, linha, dica, acao }: {
  titulo: string; valor: string; icone: typeof Wallet; tom: keyof typeof TONS; linha: string; dica?: string; acao?: ReactNode;
}) {
  return (
    <div className="panel p-4 flex items-start gap-3 animate-fade-in" title={dica}>
      <div className={cn("h-9 w-9 rounded-lg flex items-center justify-center shrink-0", TONS[tom])}><I className="h-4 w-4" /></div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-muted-foreground truncate">{titulo}</p>
          {acao}
        </div>
        <p className={cn("text-xl font-bold tracking-tight tabular-nums mt-0.5 truncate",
          tom === "ok" && "text-success", tom === "ruim" && "text-destructive")}>{valor}</p>
        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{linha}</p>
      </div>
    </div>
  );
}
