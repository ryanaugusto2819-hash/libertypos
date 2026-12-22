// Financeiro › Relatórios: DRE gerencial (competência) e fluxo de caixa mensal (realizado + previsto).
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Periodo } from "@/components/dashboard/metrics";
import { Alternador } from "@/components/dashboard/ui";
import {
  type Categoria, type Grupo, type Lancamento, type Visao, GRUPOS, baixarArquivo, mesDe, mesesDoPeriodo, paraCSV,
  rotuloMes, valorNaVisao,
} from "@/lib/financeiro";

interface Props {
  lancs: Lancamento[];
  categorias: Categoria[];
  periodo: Periodo;
  visao: Visao;
  moeda: (n: number) => string;
}

type Linha = { tipo: "grupo" | "conta" | "total" | "pct"; nome: string; valores: number[]; total: number; nivel?: number };

export function Relatorios({ lancs, categorias, periodo, visao, moeda }: Props) {
  const [rel, setRel] = useState<"dre" | "fluxo">("dre");
  const meses = useMemo(() => mesesDoPeriodo(periodo), [periodo]);
  const cat = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);

  const dre = useMemo(() => {
    const idx = new Map(meses.map((m, i) => [m, i]));
    // grupo -> conta -> valores por mês
    const mapa = new Map<Grupo, Map<string, number[]>>();
    for (const l of lancs) {
      if (l.data < periodo.inicio || l.data > periodo.fim) continue;
      const i = idx.get(mesDe(l.data));
      if (i === undefined) continue;
      const c = l.categoria_id ? cat.get(l.categoria_id) : undefined;
      const grupo: Grupo = c?.grupo ?? (l.tipo === "entrada" ? "receita" : "outros");
      const conta = c?.nome ?? (l.tipo === "entrada" ? "Receitas sem categoria" : "Despesas sem categoria");
      const g = mapa.get(grupo) ?? new Map<string, number[]>();
      const vals = g.get(conta) ?? meses.map(() => 0);
      // Entrada lançada em categoria de saída (ou o contrário) conta como estorno
      const sinal = (l.tipo === "entrada") === (grupo === "receita") ? 1 : -1;
      vals[i] += sinal * valorNaVisao(l, visao);
      g.set(conta, vals);
      mapa.set(grupo, g);
    }
    const somaGrupo = (g: Grupo) => meses.map((_, i) => [...(mapa.get(g)?.values() ?? [])].reduce((s, v) => s + v[i], 0));
    const tot = (v: number[]) => v.reduce((a, b) => a + b, 0);
    const linhas: Linha[] = [];
    const addGrupo = (g: Grupo, rotulo: string) => {
      const v = somaGrupo(g);
      linhas.push({ tipo: "grupo", nome: rotulo, valores: v, total: tot(v) });
      for (const [conta, vals] of [...(mapa.get(g)?.entries() ?? [])].sort((a, b) => tot(b[1]) - tot(a[1]))) {
        linhas.push({ tipo: "conta", nome: conta, valores: vals, total: tot(vals), nivel: 1 });
      }
      return v;
    };
    const sub = (a: number[], b: number[]) => a.map((x, i) => x - b[i]);
    const pct = (a: number[], base: number[]) => a.map((x, i) => (base[i] ? (x / base[i]) * 100 : 0));

    const rec = addGrupo("receita", "Receita bruta");
    const cv = addGrupo("custo_variavel", "(−) Custos variáveis");
    const mc = sub(rec, cv);
    linhas.push({ tipo: "total", nome: "= Margem de contribuição", valores: mc, total: tot(mc) });
    linhas.push({ tipo: "pct", nome: "Margem de contribuição %", valores: pct(mc, rec), total: tot(rec) ? (tot(mc) / tot(rec)) * 100 : 0 });
    const dop = addGrupo("despesa_operacional", "(−) Despesas operacionais");
    const ro = sub(mc, dop);
    linhas.push({ tipo: "total", nome: "= Resultado operacional", valores: ro, total: tot(ro) });
    const imp = addGrupo("impostos", "(−) Impostos");
    const inv = addGrupo("investimentos", "(−) Investimentos");
    const out = addGrupo("outros", "(−) Outros");
    const rl = sub(sub(sub(ro, imp), inv), out);
    linhas.push({ tipo: "total", nome: "= Resultado líquido", valores: rl, total: tot(rl) });
    linhas.push({ tipo: "pct", nome: "Margem líquida %", valores: pct(rl, rec), total: tot(rec) ? (tot(rl) / tot(rec)) * 100 : 0 });
    return linhas;
  }, [lancs, periodo, meses, cat, visao]);

  const fluxo = useMemo(() => {
    const idx = new Map(meses.map((m, i) => [m, i]));
    const z = () => meses.map(() => 0);
    const ent = z(), sai = z(), aRec = z(), aPag = z();
    for (const l of lancs) {
      const v = valorNaVisao(l, visao);
      if (l.status === "pago") {
        const d = l.data_pagamento ?? l.data;
        const i = idx.get(mesDe(d));
        if (i === undefined || d < periodo.inicio || d > periodo.fim) continue;
        (l.tipo === "entrada" ? ent : sai)[i] += v;
      } else {
        const d = l.vencimento ?? l.data;
        const i = idx.get(mesDe(d));
        if (i === undefined || d < periodo.inicio || d > periodo.fim) continue;
        (l.tipo === "entrada" ? aRec : aPag)[i] += v;
      }
    }
    const saldo = meses.map((_, i) => ent[i] - sai[i]);
    let acc = 0;
    const acum = saldo.map((s) => (acc += s));
    const prev = meses.map((_, i) => saldo[i] + aRec[i] - aPag[i]);
    const tot = (v: number[]) => v.reduce((a, b) => a + b, 0);
    const L = (tipo: Linha["tipo"], nome: string, v: number[], total = tot(v)): Linha => ({ tipo, nome, valores: v, total });
    return [
      L("grupo", "Entradas realizadas", ent),
      L("grupo", "(−) Saídas realizadas", sai),
      L("total", "= Saldo do mês", saldo),
      L("conta", "Saldo acumulado", acum, acum[acum.length - 1] ?? 0),
      L("grupo", "A receber (pendente)", aRec),
      L("grupo", "(−) A pagar (pendente)", aPag),
      L("total", "= Saldo previsto do mês", prev),
    ];
  }, [lancs, periodo, meses, visao]);

  const linhas = rel === "dre" ? dre : fluxo;
  const titulo = rel === "dre" ? "DRE gerencial" : "Fluxo de caixa";
  const subtitulo = rel === "dre"
    ? "Regime de competência (pela data do lançamento)"
    : "Realizado pela data do pagamento · previsto pelo vencimento";

  function exportar() {
    const csv = paraCSV([
      [titulo, ...meses.map(rotuloMes), "Total"],
      ...linhas.map((l) => [l.nome, ...l.valores.map((v) => (l.tipo === "pct" ? `${v.toFixed(1)}%` : v)), l.tipo === "pct" ? `${l.total.toFixed(1)}%` : l.total]),
    ]);
    baixarArquivo(`${rel === "dre" ? "dre" : "fluxo_caixa"}_${periodo.inicio}_a_${periodo.fim}.csv`, csv);
  }

  const cel = (l: Linha, v: number) => (l.tipo === "pct" ? `${v.toFixed(1)}%` : moeda(v));

  return (
    <div className="space-y-3">
      <div className="panel p-2.5 flex flex-wrap items-center gap-2 print:hidden">
        <Alternador<"dre" | "fluxo"> valor={rel} onChange={setRel} opcoes={[["dre", "DRE gerencial"], ["fluxo", "Fluxo de caixa"]]} />
        <span className="text-[11px] text-muted-foreground">{subtitulo}</span>
        <div className="flex-1" />
        <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => window.print()}>
          <Printer className="h-3.5 w-3.5" /> Imprimir / PDF
        </Button>
        <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={exportar}>
          <Download className="h-3.5 w-3.5" /> Exportar CSV
        </Button>
      </div>

      <div className="panel overflow-x-auto">
        <div className="px-4 pt-4 pb-2">
          <h3 className="text-sm font-bold text-card-foreground">{titulo}</h3>
          <p className="text-[11px] text-muted-foreground">
            {periodo.inicio.split("-").reverse().join("/")} a {periodo.fim.split("-").reverse().join("/")} · {subtitulo}
            {visao === "TODOS" && " · consolidado em R$ (MXN convertido a 3,38)"}
          </p>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-muted-foreground border-b border-border">
              <th className="text-left font-semibold px-4 py-2 sticky left-0 bg-card min-w-[220px]">Conta</th>
              {meses.map((m) => <th key={m} className="text-right font-semibold px-3 py-2 whitespace-nowrap">{rotuloMes(m)}</th>)}
              <th className="text-right font-semibold px-4 py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, k) => (
              <tr key={k} className={cn("border-b border-border/40",
                l.tipo === "total" && "bg-primary/5", l.tipo === "grupo" && "bg-muted/30")}>
                <td className={cn("px-4 py-1.5 sticky left-0 whitespace-nowrap",
                  l.tipo === "total" ? "bg-[hsl(var(--card))] font-bold text-card-foreground" : l.tipo === "grupo" ? "bg-[hsl(var(--card))] font-semibold text-card-foreground" : "bg-card text-muted-foreground",
                  l.nivel ? "pl-8" : "", l.tipo === "pct" && "italic")}>
                  {l.nome}
                </td>
                {l.valores.map((v, i) => (
                  <td key={i} className={cn("px-3 py-1.5 text-right tabular-nums whitespace-nowrap",
                    l.tipo === "total" ? "font-bold" : l.tipo === "grupo" ? "font-semibold" : "text-muted-foreground",
                    (l.tipo === "total" || l.tipo === "pct") && v < 0 ? "text-destructive" : l.tipo === "total" ? "text-card-foreground" : "",
                    l.tipo === "pct" && "italic")}>
                    {v === 0 && l.tipo === "conta" ? "—" : cel(l, v)}
                  </td>
                ))}
                <td className={cn("px-4 py-1.5 text-right tabular-nums whitespace-nowrap font-semibold",
                  (l.tipo === "total" || l.tipo === "pct") && l.total < 0 ? "text-destructive" : "text-card-foreground",
                  l.tipo === "total" && "font-bold")}>
                  {cel(l, l.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
