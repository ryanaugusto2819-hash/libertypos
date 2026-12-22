// Financeiro › Visão geral: indicadores e gráficos do período.
import { useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownCircle, ArrowUpCircle, Scale, Percent, Hourglass, CalendarClock, AlertTriangle } from "lucide-react";
import { type Periodo, periodoAnterior, variacao } from "@/components/dashboard/metrics";
import { ChartCard, Dica, Ranking, SERIE, StatCard, Vazio, eixo, grade } from "@/components/dashboard/ui";
import {
  type Categoria, type Lancamento, type Regime, type Visao, GRUPOS, dataNoRegime, noPeriodo, serieFluxo, valorNaVisao, vencido,
} from "@/lib/financeiro";
import { cn } from "@/lib/utils";

interface Props {
  lancs: Lancamento[]; // já filtrados pela visão (país)
  categorias: Categoria[];
  periodo: Periodo;
  regime: Regime;
  visao: Visao;
  hoje: string;
  moeda: (n: number) => string;
  curta: (n: number) => string;
  onEditar: (l: Lancamento) => void;
}

const ENT = SERIE[2]; // aqua
const SAI = SERIE[1]; // laranja

export function VisaoGeral({ lancs, categorias, periodo, regime, visao, hoje, moeda, curta, onEditar }: Props) {
  const cat = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);

  const r = useMemo(() => {
    const ant = periodoAnterior(periodo);
    const v = (l: Lancamento) => valorNaVisao(l, visao);
    const doPer = lancs.filter((l) => noPeriodo(dataNoRegime(l, regime), periodo));
    const doAnt = lancs.filter((l) => noPeriodo(dataNoRegime(l, regime), ant));
    const somaT = (lista: Lancamento[], t: "entrada" | "saida") => lista.filter((l) => l.tipo === t).reduce((s, l) => s + v(l), 0);
    const ent = somaT(doPer, "entrada"), sai = somaT(doPer, "saida");
    const entA = somaT(doAnt, "entrada"), saiA = somaT(doAnt, "saida");

    const pendEnt = lancs.filter((l) => l.tipo === "entrada" && l.status === "pendente");
    const pendSai = lancs.filter((l) => l.tipo === "saida" && l.status === "pendente");

    const porCategoria = (t: "entrada" | "saida") => {
      const m = new Map<string, { nome: string; valor: number; qtd: number }>();
      for (const l of doPer.filter((x) => x.tipo === t)) {
        const nome = (l.categoria_id && cat.get(l.categoria_id)?.nome) || "Sem categoria";
        const it = m.get(nome) ?? { nome, valor: 0, qtd: 0 };
        it.valor += v(l); it.qtd += 1; m.set(nome, it);
      }
      return [...m.values()].sort((a, b) => b.valor - a.valor);
    };

    const grupos = (Object.keys(GRUPOS) as (keyof typeof GRUPOS)[]).map((g) => ({
      grupo: g,
      nome: GRUPOS[g].nome,
      valor: doPer.filter((l) => (l.categoria_id ? cat.get(l.categoria_id)?.grupo : l.tipo === "entrada" ? "receita" : "outros") === g)
        .reduce((s, l) => s + v(l), 0),
    })).filter((g) => g.valor > 0);

    const contrapartes = new Map<string, { nome: string; valor: number; qtd: number }>();
    for (const l of doPer.filter((x) => x.tipo === "saida" && x.contraparte)) {
      const it = contrapartes.get(l.contraparte!) ?? { nome: l.contraparte!, valor: 0, qtd: 0 };
      it.valor += v(l); it.qtd += 1; contrapartes.set(l.contraparte!, it);
    }

    return {
      doPer, ent, sai, entA, saiA, res: ent - sai, resA: entA - saiA,
      margem: ent ? ((ent - sai) / ent) * 100 : 0, margemA: entA ? ((entA - saiA) / entA) * 100 : 0,
      aReceber: pendEnt.reduce((s, l) => s + v(l), 0), venceReceber: pendEnt.filter((l) => vencido(l, hoje)).length, nReceber: pendEnt.length,
      aPagar: pendSai.reduce((s, l) => s + v(l), 0), vencePagar: pendSai.filter((l) => vencido(l, hoje)).length, nPagar: pendSai.length,
      serie: serieFluxo(lancs, periodo, regime, visao),
      saidasCat: porCategoria("saida").slice(0, 8),
      entradasCat: porCategoria("entrada").slice(0, 6),
      grupos,
      fornecedores: [...contrapartes.values()].sort((a, b) => b.valor - a.valor).slice(0, 6),
      proximos: [...pendEnt, ...pendSai].sort((a, b) => (a.vencimento ?? a.data).localeCompare(b.vencimento ?? b.data)).slice(0, 8),
    };
  }, [lancs, periodo, regime, visao, hoje, cat]);

  const temMov = r.serie.some((s) => s.entradas || s.saidas);
  const regimeTxt = regime === "caixa" ? "pela data em que o dinheiro entrou/saiu" : "pela data de competência";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard titulo="Entradas" valor={moeda(r.ent)} icone={ArrowUpCircle} cor="168 76% 42%" delta={variacao(r.ent, r.entA)} dica={`Soma das entradas ${regimeTxt}`} />
        <StatCard titulo="Saídas" valor={moeda(r.sai)} icone={ArrowDownCircle} cor="20 85% 55%" menorEhMelhor delta={variacao(r.sai, r.saiA)} dica={`Soma das saídas ${regimeTxt}`} />
        <StatCard destaque titulo="Resultado" valor={moeda(r.res)} icone={Scale} cor={r.res >= 0 ? "152 69% 45%" : "0 84% 60%"}
          delta={r.resA ? variacao(r.res, Math.abs(r.resA)) : undefined} dica="Entradas − saídas" />
        <StatCard titulo="Margem" valor={`${r.margem.toFixed(1)}%`} icone={Percent} cor="258 90% 66%" delta={variacao(r.margem, r.margemA)} dica="Resultado ÷ entradas" />
        <StatCard titulo="A receber" valor={moeda(r.aReceber)} icone={Hourglass} cor="200 85% 55%"
          detalhe={`${r.nReceber} pendentes${r.venceReceber ? ` · ${r.venceReceber} vencidas` : ""}`} dica="Entradas pendentes (todas as datas)" />
        <StatCard titulo="A pagar" valor={moeda(r.aPagar)} icone={CalendarClock} cor="38 92% 52%"
          detalhe={`${r.nPagar} pendentes${r.vencePagar ? ` · ${r.vencePagar} vencidas` : ""}`} dica="Saídas pendentes (todas as datas)" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Entradas x saídas" subtitulo={`Movimento ${regimeTxt}`}>
          {temMov ? (
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={r.serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
                  <CartesianGrid {...grade} />
                  <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={false} minTickGap={14} />
                  <YAxis tick={eixo} tickLine={false} axisLine={false} width={56} tickFormatter={curta} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }} content={<Dica formatar={(n: number) => moeda(n)} />} />
                  <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 11 }}
                    formatter={(t: string) => <span style={{ color: "hsl(var(--muted-foreground))" }}>{t}</span>} />
                  <Bar dataKey="entradas" name="Entradas" fill={ENT} radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="saidas" name="Saídas" fill={SAI} radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio texto="Nenhum lançamento no período." />}
        </ChartCard>

        <ChartCard titulo="Saldo acumulado" subtitulo="Resultado somado ao longo do período">
          {temMov ? (
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={r.serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gSaldo" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...grade} />
                  <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={false} minTickGap={14} />
                  <YAxis tick={eixo} tickLine={false} axisLine={false} width={56} tickFormatter={curta} />
                  <Tooltip content={<Dica formatar={(n: number) => moeda(n)} />} />
                  <Area type="monotone" dataKey="acumulado" name="Saldo" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#gSaldo)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio />}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <ChartCard titulo="Saídas por categoria" subtitulo="Para onde foi o dinheiro">
          <Ranking itens={r.saidasCat} formatar={moeda} cor={SAI} vazio="Nenhuma saída no período." />
        </ChartCard>
        <ChartCard titulo="Entradas por categoria" subtitulo="De onde veio o dinheiro">
          <Ranking itens={r.entradasCat} formatar={moeda} cor={ENT} vazio="Nenhuma entrada no período." />
        </ChartCard>
        <ChartCard titulo="Resumo por grupo" subtitulo="Como na DRE">
          {r.grupos.length ? (
            <dl className="space-y-2 text-xs">
              {r.grupos.map((g) => (
                <div key={g.grupo} className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">{g.nome}</dt>
                  <dd className={cn("tabular-nums font-semibold", g.grupo === "receita" ? "text-success" : "text-card-foreground")}>
                    {g.grupo === "receita" ? "" : "− "}{moeda(g.valor)}
                  </dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                <dt className="font-semibold text-card-foreground">Resultado</dt>
                <dd className={cn("tabular-nums font-bold", r.res >= 0 ? "text-success" : "text-destructive")}>{moeda(r.res)}</dd>
              </div>
            </dl>
          ) : <Vazio />}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <ChartCard className="lg:col-span-2" titulo="Próximos vencimentos" subtitulo="Contas a pagar e a receber em aberto">
          {r.proximos.length ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="font-semibold pb-2">Vencimento</th>
                  <th className="font-semibold pb-2">Descrição</th>
                  <th className="font-semibold pb-2">Categoria</th>
                  <th className="font-semibold pb-2 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {r.proximos.map((l) => {
                  const venc = l.vencimento ?? l.data;
                  const atrasado = vencido(l, hoje);
                  return (
                    <tr key={l.id} className="border-t border-border/60 cursor-pointer hover:bg-muted/40" onClick={() => onEditar(l)}>
                      <td className={cn("py-1.5 tabular-nums", atrasado ? "text-destructive font-semibold" : "text-card-foreground")}>
                        <span className="inline-flex items-center gap-1">
                          {atrasado && <AlertTriangle className="h-3 w-3" />}{venc.slice(8, 10)}/{venc.slice(5, 7)}/{venc.slice(2, 4)}
                        </span>
                      </td>
                      <td className="py-1.5 text-card-foreground truncate max-w-[220px]">{l.descricao}</td>
                      <td className="py-1.5 text-muted-foreground truncate max-w-[160px]">{(l.categoria_id && cat.get(l.categoria_id)?.nome) || "—"}</td>
                      <td className={cn("py-1.5 text-right tabular-nums font-semibold", l.tipo === "entrada" ? "text-success" : "text-card-foreground")}>
                        {l.tipo === "entrada" ? "+" : "−"} {moeda(valorNaVisao(l, visao))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <Vazio texto="Nada em aberto. 🎉" />}
        </ChartCard>
        <ChartCard titulo="Maiores fornecedores" subtitulo="Saídas do período por fornecedor">
          <Ranking itens={r.fornecedores} formatar={moeda} cor={SAI} vazio="Preencha o fornecedor nos lançamentos para ver aqui." />
        </ChartCard>
      </div>
    </div>
  );
}
