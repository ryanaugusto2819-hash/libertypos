// Botão MXN / R$: mostra os valores do México na moeda original ou convertidos para reais (só visualização).
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { COTACAO_MXN_BRL } from "@/lib/formatters";

const CHAVE = "ver-em-reais";

export function useVerEmReais() {
  const [emReais, setEmReais] = useState(() => {
    try { return localStorage.getItem(CHAVE) === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem(CHAVE, emReais ? "1" : "0"); } catch { /* sem armazenamento */ }
  }, [emReais]);
  return [emReais, setEmReais] as const;
}

/** Converte MXN para R$ pela cotação do painel. */
export const mxnParaReais = (n: number) => n / COTACAO_MXN_BRL;

export function MoedaToggle({ emReais, onChange }: { emReais: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center rounded-lg bg-background/60 border border-border p-0.5"
      title={`Só muda a visualização. R$ = valores em pesos ÷ ${COTACAO_MXN_BRL.toFixed(2).replace(".", ",")}`}>
      {([[false, "🇲🇽 MXN"], [true, "🇧🇷 R$"]] as const).map(([v, l]) => (
        <button key={String(v)} onClick={() => onChange(v)}
          className={cn("px-2.5 h-8 rounded-md text-xs font-semibold transition-colors",
            emReais === v ? "bg-secondary text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
          {l}
        </button>
      ))}
    </div>
  );
}
