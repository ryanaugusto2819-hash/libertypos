import { LucideIcon, Info, TrendingUp, TrendingDown, Minus } from "lucide-react";

interface KpiCardProps {
  title: string;
  value: string | number;
  percentage?: number;
  icon: LucideIcon;
  trend?: "up" | "down" | "neutral";
  variant?: "default" | "success" | "warning" | "danger" | "info";
  delay?: number;
  hint?: string;
}

// Cor do ícone (quadradinho no canto) por variante
const iconColor: Record<NonNullable<KpiCardProps["variant"]>, string> = {
  default: "248 14% 62%",
  success: "152 69% 50%",
  warning: "38 92% 52%",
  danger: "0 84% 60%",
  info: "258 90% 66%",
};

export function KpiCard({
  title,
  value,
  percentage,
  icon: Icon,
  trend = "neutral",
  variant = "default",
  delay = 0,
  hint,
}: KpiCardProps) {
  const c = iconColor[variant];

  const badgeColor =
    trend === "up" ? "152 69% 50%" : trend === "down" ? "0 84% 60%" : "248 14% 62%";
  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;

  return (
    <div
      className="panel animate-fade-in p-4 flex flex-col justify-between min-h-[112px] transition-colors hover:border-primary/40"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <div
          className="h-7 w-7 rounded-md flex items-center justify-center"
          style={{ background: `hsl(${c} / 0.14)`, color: `hsl(${c})` }}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>

        {percentage !== undefined && (
          <span
            className="delta-badge"
            style={{
              background: `hsl(${badgeColor} / 0.12)`,
              color: `hsl(${badgeColor})`,
              border: `1px solid hsl(${badgeColor} / 0.35)`,
            }}
          >
            <TrendIcon className="h-2.5 w-2.5" />
            {percentage}%
          </span>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xl font-bold tracking-tight leading-none text-card-foreground truncate">
            {value}
          </p>
          <p className="text-[11px] font-medium mt-1.5 text-muted-foreground truncate">{title}</p>
        </div>
        <span title={hint ?? (percentage !== undefined ? `${percentage}% do total de pedidos do período` : title)}>
          <Info className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
        </span>
      </div>
    </div>
  );
}
