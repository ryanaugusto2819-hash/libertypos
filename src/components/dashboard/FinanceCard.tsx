import { LucideIcon, Info } from "lucide-react";

interface FinanceCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  variant: "received" | "pending" | "scheduled" | "pix" | "cartao" | "boleto" | "vendas";
  delay?: number;
}

// cor = cor do ícone; valueColored = pinta o valor (como "Faturamento" e "Lucro" na referência)
const variantConfig: Record<FinanceCardProps["variant"], { color: string; valueColored: boolean }> = {
  received: { color: "152 69% 50%", valueColored: true },
  pending: { color: "258 90% 66%", valueColored: false },
  scheduled: { color: "168 76% 52%", valueColored: true },
  pix: { color: "168 76% 52%", valueColored: false },
  cartao: { color: "220 85% 62%", valueColored: false },
  boleto: { color: "30 85% 58%", valueColored: false },
  vendas: { color: "258 90% 66%", valueColored: false },
};

export function FinanceCard({ title, value, subtitle, icon: Icon, variant, delay = 0 }: FinanceCardProps) {
  const { color, valueColored } = variantConfig[variant];

  return (
    <div
      className="panel animate-fade-in p-4 flex flex-col justify-between min-h-[112px] transition-colors hover:border-primary/40"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        className="h-7 w-7 rounded-md flex items-center justify-center"
        style={{ background: `hsl(${color} / 0.14)`, color: `hsl(${color})` }}
      >
        <Icon className="h-3.5 w-3.5" />
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p
            className="text-xl font-bold tracking-tight leading-none truncate"
            style={{ color: valueColored ? `hsl(${color})` : "hsl(var(--card-foreground))" }}
          >
            {value}
          </p>
          <p className="text-[11px] font-medium mt-1.5 text-muted-foreground truncate">{title}</p>
        </div>
        {subtitle && (
          <span title={subtitle}>
            <Info className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
          </span>
        )}
      </div>
      {subtitle && <p className="text-[10px] mt-1 text-muted-foreground/80 truncate">{subtitle}</p>}
    </div>
  );
}
