// Peças visuais do Dashboard: cartão de indicador, moldura de gráfico, ranking em barras e tooltip.
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { TrendingUp, TrendingDown, Minus, Info } from "lucide-react";
import { cn } from "@/lib/utils";

/** Cor de cada série, em ordem fixa (mesma cor para a mesma categoria). */
export const SERIE = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];
export const PRIMARIA = "hsl(var(--primary))";

const VERDE = "152 69% 45%";
const VERMELHO = "0 84% 60%";
const NEUTRO = "248 14% 55%";

interface StatProps {
  titulo: string;
  valor: string;
  icone: LucideIcon;
  cor?: string; // HSL "h s% l%" do ícone
  detalhe?: string; // linha pequena abaixo do valor
  delta?: number | null; // variação % vs período anterior
  menorEhMelhor?: boolean; // ex.: pendências — cair é bom
  dica?: string;
  destaque?: boolean;
}

export function StatCard({ titulo, valor, icone: Icon, cor = "258 90% 66%", detalhe, delta, menorEhMelhor, dica, destaque }: StatProps) {
  let badge: ReactNode = null;
  if (delta !== undefined) {
    if (delta === null) {
      badge = <span className="delta-badge" style={{ color: `hsl(${NEUTRO})`, border: `1px solid hsl(${NEUTRO} / .35)` }}>novo</span>;
    } else {
      const sobe = delta > 0.05, desce = delta < -0.05;
      const bom = menorEhMelhor ? desce : sobe;
      const ruim = menorEhMelhor ? sobe : desce;
      const c = bom ? VERDE : ruim ? VERMELHO : NEUTRO;
      const I = sobe ? TrendingUp : desce ? TrendingDown : Minus;
      badge = (
        <span className="delta-badge" title="Comparado ao período anterior de mesma duração"
          style={{ background: `hsl(${c} / .12)`, color: `hsl(${c})`, border: `1px solid hsl(${c} / .35)` }}>
          <I className="h-2.5 w-2.5" />
          {Math.abs(delta) >= 1000 ? ">999" : Math.abs(delta).toFixed(Math.abs(delta) < 10 ? 1 : 0)}%
        </span>
      );
    }
  }
  return (
    <div className={cn("panel animate-fade-in p-4 flex flex-col justify-between min-h-[116px] transition-colors hover:border-primary/40",
      destaque && "border-primary/40 bg-gradient-to-br from-primary/10 to-transparent")}>
      <div className="flex items-start justify-between gap-2">
        <div className="h-7 w-7 rounded-md flex items-center justify-center shrink-0"
          style={{ background: `hsl(${cor} / 0.14)`, color: `hsl(${cor})` }}>
          <Icon className="h-3.5 w-3.5" />
        </div>
        {badge}
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className={cn("font-bold tracking-tight leading-none text-card-foreground truncate tabular-nums", valor.length > 13 ? "text-base" : valor.length > 11 ? "text-lg" : "text-xl")} title={valor}>{valor}</p>
          <p className="text-[11px] font-medium mt-1.5 text-muted-foreground truncate">{titulo}</p>
          {detalhe && <p className="text-[10px] mt-0.5 text-muted-foreground/80 truncate">{detalhe}</p>}
        </div>
        {dica && (
          <span title={dica}>
            <Info className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
          </span>
        )}
      </div>
    </div>
  );
}

export function ChartCard({ titulo, subtitulo, acoes, children, className }: {
  titulo: string; subtitulo?: string; acoes?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <div className={cn("panel p-4 flex flex-col min-w-0", className)}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-card-foreground">{titulo}</h3>
          {subtitulo && <p className="text-[11px] text-muted-foreground mt-0.5">{subtitulo}</p>}
        </div>
        {acoes}
      </div>
      <div className="flex-1 min-h-0">{children}</div>
    </div>
  );
}

export function Vazio({ texto = "Sem dados no período." }: { texto?: string }) {
  return <div className="h-full min-h-[160px] flex items-center justify-center text-xs text-muted-foreground">{texto}</div>;
}

/** Alternador pequeno (ex.: Valor / Qtd). */
export function Alternador<T extends string>({ valor, opcoes, onChange }: {
  valor: T; opcoes: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center rounded-md bg-background/60 border border-border p-0.5 shrink-0">
      {opcoes.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)}
          className={cn("px-2.5 h-6 rounded text-[11px] font-semibold transition-colors",
            valor === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Ranking em barras horizontais (HTML): nome, barra proporcional, valor e quantidade. */
export function Ranking({ itens, formatar, cor = PRIMARIA, vazio, semQtd }: {
  itens: { nome: string; valor: number; qtd: number }[];
  formatar: (n: number) => string;
  cor?: string;
  vazio?: string;
  semQtd?: boolean; // não repete a quantidade ao lado do valor
}) {
  if (!itens.length) return <Vazio texto={vazio} />;
  const max = Math.max(...itens.map((i) => i.valor), 1);
  const total = itens.reduce((s, i) => s + i.valor, 0) || 1;
  return (
    <ul className="space-y-2.5">
      {itens.map((i) => (
        <li key={i.nome} className="group" title={`${i.nome}: ${formatar(i.valor)} · ${i.qtd} pedido(s) · ${((i.valor / total) * 100).toFixed(1)}%`}>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate font-medium text-card-foreground">{i.nome}</span>
            <span className="shrink-0 tabular-nums font-semibold text-card-foreground">
              {formatar(i.valor)}{!semQtd && <span className="text-muted-foreground font-normal"> · {i.qtd}</span>}
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full transition-all group-hover:opacity-80" style={{ width: `${(i.valor / max) * 100}%`, background: cor }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Tooltip escuro padrão para os gráficos do Recharts. */
export function Dica({ active, payload, label, formatar }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover/95 backdrop-blur px-3 py-2 shadow-xl text-xs">
      {label != null && <p className="font-semibold text-popover-foreground mb-1">{payload[0]?.payload?.dicaTitulo ?? label}</p>}
      {payload.map((s: any) => (
        <div key={s.dataKey ?? s.name} className="flex items-center gap-2 text-popover-foreground">
          <span className="h-2 w-2 rounded-sm" style={{ background: s.color ?? s.payload?.fill }} />
          <span className="text-muted-foreground">{s.name}:</span>
          <span className="font-semibold tabular-nums">{formatar ? formatar(s.value, s.dataKey) : s.value}</span>
        </div>
      ))}
    </div>
  );
}

export const eixo = { fontSize: 10, fill: "hsl(var(--muted-foreground))" };
export const grade = { stroke: "hsl(var(--border))", strokeDasharray: "3 3", vertical: false };
