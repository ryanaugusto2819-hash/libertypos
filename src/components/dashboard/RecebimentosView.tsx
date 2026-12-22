// Dashboard de Recebimentos: dinheiro que entrou (pela data de pagamento) e o que falta receber.
import { useMemo } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Wallet, CheckCircle2, Receipt, Hourglass, Percent, PackageCheck, Clock } from "lucide-react";
import { labelStatusEnvio, statusCobrancaConfig } from "@/lib/formatters";
import {
  FAIXAS_IDADE, type PedidoDash, type Periodo, agrupar, cancelado, dataRecebimento, dia, diasEntre, formaPagamento,
  noPeriodo, pago, periodoAnterior, serieDiaria, soma, topN, variacao,
} from "./metrics";
import { ChartCard, Dica, Ranking, SERIE, StatCard, Vazio, eixo, grade } from "./ui";

interface Props {
  todos: PedidoDash[]; // todos os pedidos do país (já com filtros de dono/produto), sem filtro de data
  periodo: Periodo;
  hoje: string;
  pais: string;
  moeda: (n: number) => string;
  moedaCurta: (n: number) => string;
  emReais?: (n: number) => string | null;
}

export function RecebimentosView({ todos, periodo, hoje, pais, moeda, moedaCurta, emReais }: Props) {
  const r = useMemo(() => {
    const ant = periodoAnterior(periodo);
    const validos = todos.filter((p) => !cancelado(p));

    // Recebido: pagos cuja data de pagamento cai no período
    const rec = validos.filter((p) => pago(p) && noPeriodo(dataRecebimento(p), periodo));
    const recAnt = validos.filter((p) => pago(p) && noPeriodo(dataRecebimento(p), ant));

    // Pedidos que entraram no período (base da taxa de recebimento e do "a receber")
    const ent = validos.filter((p) => noPeriodo(dia(p.data_entrada), periodo));
    const entAnt = validos.filter((p) => noPeriodo(dia(p.data_entrada), ant));
    const pend = ent.filter((p) => !pago(p));
    const pendAnt = entAnt.filter((p) => !pago(p));
    const taxa = ent.length ? (ent.filter(pago).length / ent.length) * 100 : 0;
    const taxaAnt = entAnt.length ? (entAnt.filter(pago).length / entAnt.length) * 100 : 0;

    // Entregue e ainda não pago = cobrar agora (modelo pagar depois de receber)
    const cobrar = pend.filter((p) => p.status_envio === "entregue" || p.status_envio === "retirado");
    const cobrarAnt = pendAnt.filter((p) => p.status_envio === "entregue" || p.status_envio === "retirado");

    // Tudo que está em aberto hoje, de qualquer data
    const abertoTotal = validos.filter((p) => !pago(p));

    const idade = FAIXAS_IDADE.map((f) => ({ faixa: f.nome, valor: 0, qtd: 0 }));
    for (const p of pend) {
      const d = dia(p.data_entrada);
      if (!d) continue;
      const n = Math.max(0, diasEntre(d, hoje));
      const i = FAIXAS_IDADE.findIndex((f) => n >= f.min && n <= f.max);
      if (i >= 0) { idade[i].valor += Number(p.valor) || 0; idade[i].qtd += 1; }
    }

    // Recebido x a receber por produto (pedidos do período)
    const porProduto = new Map<string, { nome: string; recebido: number; aReceber: number }>();
    for (const p of ent) {
      const k = p.produto || "Não informado";
      const it = porProduto.get(k) ?? { nome: k, recebido: 0, aReceber: 0 };
      if (pago(p)) it.recebido += Number(p.valor) || 0; else it.aReceber += Number(p.valor) || 0;
      porProduto.set(k, it);
    }
    const produtos = [...porProduto.values()].sort((a, b) => b.recebido + b.aReceber - (a.recebido + a.aReceber)).slice(0, 6)
      .map((p) => ({ ...p, curto: p.nome.length > 22 ? p.nome.slice(0, 21) + "…" : p.nome, dicaTitulo: p.nome }));

    const formas = topN(agrupar(rec, (p) => formaPagamento(p.forma_pagamento)), 6);

    return {
      rec, recAnt, valorRec: soma(rec), valorRecAnt: soma(recAnt),
      pend, valorPend: soma(pend), valorPendAnt: soma(pendAnt),
      taxa, taxaAnt, cobrar, valorCobrar: soma(cobrar), valorCobrarAnt: soma(cobrarAnt),
      abertoTotal, valorAbertoTotal: soma(abertoTotal),
      serie: serieDiaria(rec, periodo, dataRecebimento),
      idade, produtos, formas,
      cobranca: agrupar(pend, (p) => statusCobrancaConfig[p.status_cobranca]?.label ?? p.status_cobranca ?? "Pendente", () => 1),
      lista: [...cobrar, ...pend.filter((p) => !cobrar.includes(p))]
        .map((p) => ({ p, dias: dia(p.data_entrada) ? diasEntre(dia(p.data_entrada)!, hoje) : 0 }))
        .sort((a, b) => Number(cobrar.includes(b.p)) - Number(cobrar.includes(a.p)) || b.dias - a.dias)
        .slice(0, 10),
    };
  }, [todos, periodo, hoje]);

  const ticket = r.rec.length ? r.valorRec / r.rec.length : 0;
  const ticketAnt = r.recAnt.length ? soma(r.recAnt) / r.recAnt.length : 0;
  const totalFormas = r.formas.reduce((s, f) => s + f.valor, 0);

  return (
    <div className="space-y-3">
      {/* Indicadores */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard destaque titulo="Recebido no período" valor={moeda(r.valorRec)} icone={Wallet} cor="152 69% 45%"
          detalhe={emReais?.(r.valorRec) ?? undefined} delta={variacao(r.valorRec, r.valorRecAnt)}
          dica="Pedidos pagos com data de pagamento dentro do período" />
        <StatCard titulo="Pagamentos" valor={String(r.rec.length)} icone={CheckCircle2} cor="152 69% 45%"
          delta={variacao(r.rec.length, r.recAnt.length)} />
        <StatCard titulo="Ticket médio recebido" valor={moeda(ticket)} icone={Receipt} cor="200 85% 55%" delta={variacao(ticket, ticketAnt)} />
        <StatCard titulo="A receber" valor={moeda(r.valorPend)} icone={Hourglass} cor="38 92% 52%"
          menorEhMelhor delta={variacao(r.valorPend, r.valorPendAnt)} detalhe={`${r.pend.length} pedidos do período`}
          dica={`Pedidos do período ainda não pagos. Em aberto no total (todas as datas): ${moeda(r.valorAbertoTotal)} em ${r.abertoTotal.length} pedidos`} />
        <StatCard titulo="Taxa de recebimento" valor={`${r.taxa.toFixed(0)}%`} icone={Percent} cor="258 90% 66%"
          delta={variacao(r.taxa, r.taxaAnt)} dica="Dos pedidos que entraram no período, quantos já foram pagos" />
        <StatCard titulo="Entregues não pagos" valor={moeda(r.valorCobrar)} icone={PackageCheck} cor="0 84% 60%"
          menorEhMelhor delta={variacao(r.valorCobrar, r.valorCobrarAnt)} detalhe={`${r.cobrar.length} para cobrar agora`}
          dica="Pedidos entregues/retirados que ainda não foram pagos" />
      </div>

      {/* Recebimentos por dia + formas */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Recebimentos por dia" subtitulo="Valor pago em cada dia (data do pagamento)">
          {r.rec.length ? (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={r.serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid {...grade} />
                  <XAxis dataKey="rotulo" tick={eixo} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis tick={eixo} tickLine={false} axisLine={false} width={56} tickFormatter={moedaCurta} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }}
                    content={<Dica formatar={(n: number) => moeda(n)} />} />
                  <Bar dataKey="valor" name="Recebido" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio texto="Nenhum pagamento no período." />}
        </ChartCard>

        <ChartCard titulo="Formas de pagamento" subtitulo="Do que foi recebido no período">
          {r.formas.length ? (
            <div className="flex flex-col items-center gap-3">
              <div className="relative h-[150px] w-[150px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={r.formas} dataKey="valor" nameKey="nome" innerRadius={48} outerRadius={70} paddingAngle={2} stroke="hsl(var(--card))" strokeWidth={2}>
                      {r.formas.map((f, i) => <Cell key={f.nome} fill={SERIE[i % SERIE.length]} />)}
                    </Pie>
                    <Tooltip content={<Dica formatar={(n: number) => moeda(n)} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] text-muted-foreground">Total</span>
                  <span className="text-xs font-bold text-card-foreground tabular-nums">{moedaCurta(totalFormas)}</span>
                </div>
              </div>
              <ul className="w-full space-y-1.5">
                {r.formas.map((f, i) => (
                  <li key={f.nome} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: SERIE[i % SERIE.length] }} />
                    <span className="flex-1 truncate text-card-foreground">{f.nome}</span>
                    <span className="tabular-nums text-muted-foreground">{f.qtd}</span>
                    <span className="w-10 text-right tabular-nums font-semibold text-card-foreground">{((f.valor / (totalFormas || 1)) * 100).toFixed(0)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <Vazio texto="Nenhum pagamento no período." />}
        </ChartCard>
      </div>

      {/* Por produto + idade das pendências */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Recebido x a receber por produto" subtitulo="Pedidos que entraram no período">
          {r.produtos.length ? (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={r.produtos} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barCategoryGap={8}>
                  <CartesianGrid {...grade} horizontal={false} vertical />
                  <XAxis type="number" tick={eixo} tickLine={false} axisLine={false} tickFormatter={moedaCurta} />
                  <YAxis type="category" dataKey="curto" tick={eixo} tickLine={false} axisLine={false} width={130} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }} content={<Dica formatar={(n: number) => moeda(n)} />} />
                  <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 11 }}
                    formatter={(v: string) => <span style={{ color: "hsl(var(--muted-foreground))" }}>{v}</span>} />
                  <Bar dataKey="recebido" name="Recebido" stackId="a" fill={SERIE[0]} stroke="hsl(var(--card))" strokeWidth={2} maxBarSize={18} />
                  <Bar dataKey="aReceber" name="A receber" stackId="a" fill={SERIE[1]} stroke="hsl(var(--card))" strokeWidth={2} radius={[0, 4, 4, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio />}
        </ChartCard>

        <ChartCard titulo="Idade das pendências" subtitulo="Dias desde a entrada dos pedidos não pagos">
          {r.pend.length ? (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={r.idade} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid {...grade} />
                  <XAxis dataKey="faixa" tick={eixo} tickLine={false} axisLine={false} interval={0} />
                  <YAxis tick={eixo} tickLine={false} axisLine={false} width={56} tickFormatter={moedaCurta} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .5)" }}
                    content={<Dica formatar={(n: number) => moeda(n)} />} />
                  <Bar dataKey="valor" name="Em aberto" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {r.idade.map((_, i) => <Cell key={i} fill="hsl(var(--warning))" fillOpacity={0.35 + i * 0.16} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Vazio texto="Nenhuma pendência no período." />}
        </ChartCard>
      </div>

      {/* Cobrar agora + status de cobrança */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <ChartCard className="xl:col-span-2" titulo="Prioridade de cobrança"
          subtitulo="Pedidos não pagos — entregues primeiro, depois os mais antigos">
          {r.lista.length ? (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-muted-foreground text-left">
                    <th className="font-semibold px-1 pb-2">Cliente</th>
                    <th className="font-semibold px-1 pb-2">Produto</th>
                    <th className="font-semibold px-1 pb-2">Envio</th>
                    <th className="font-semibold px-1 pb-2">Instância</th>
                    <th className="font-semibold px-1 pb-2 text-right">Dias</th>
                    <th className="font-semibold px-1 pb-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {r.lista.map(({ p, dias }) => {
                    const entregue = p.status_envio === "entregue" || p.status_envio === "retirado";
                    return (
                      <tr key={p.id} className="border-t border-border/60">
                        <td className="px-1 py-1.5 font-medium text-card-foreground truncate max-w-[160px]">{p.nome}</td>
                        <td className="px-1 py-1.5 text-muted-foreground truncate max-w-[150px]">{p.produto}</td>
                        <td className="px-1 py-1.5">
                          <span className={entregue ? "font-semibold text-destructive" : "text-muted-foreground"}>
                            {labelStatusEnvio(p.status_envio, pais)}
                          </span>
                        </td>
                        <td className="px-1 py-1.5 text-muted-foreground truncate max-w-[110px]">{p.wpp_cobranca || "—"}</td>
                        <td className="px-1 py-1.5 text-right tabular-nums">
                          <span className="inline-flex items-center gap-1 text-card-foreground"><Clock className="h-3 w-3 text-muted-foreground" />{dias}</span>
                        </td>
                        <td className="px-1 py-1.5 text-right tabular-nums font-semibold text-card-foreground">{moeda(Number(p.valor) || 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <Vazio texto="Nada para cobrar no período. 🎉" />}
        </ChartCard>

        <ChartCard titulo="Status de cobrança" subtitulo="Etapa do funil dos pedidos não pagos">
          <Ranking itens={r.cobranca.map((c) => ({ ...c, valor: c.qtd }))} formatar={(n) => `${n} pedido${n === 1 ? "" : "s"}`} semQtd cor="hsl(var(--warning))"
            vazio="Nenhuma pendência no período." />
        </ChartCard>
      </div>
    </div>
  );
}
