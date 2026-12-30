// Configurações do Financeiro: taxa de recebimento estimada do país e categorias de entrada e saída.
import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { type Categoria, type Pais, type TipoLanc, pct, salvarCategoria, salvarTaxa } from "@/lib/financeiro";

export function Configuracoes({ pais, taxa, taxaReal, categorias, onMudou }: {
  pais: Pais;
  taxa: number;
  taxaReal: { taxa: number; pedidos: number; inicio: string; fim: string } | null;
  categorias: Categoria[];
  onMudou: () => void;
}) {
  const [valor, setValor] = useState(String(taxa));
  const [salvando, setSalvando] = useState(false);
  const [nova, setNova] = useState<Record<TipoLanc, string>>({ entrada: "", saida: "" });
  useEffect(() => setValor(String(taxa)), [taxa]);

  const gravarTaxa = async (t: number) => {
    if (!(t >= 0 && t <= 100)) return toast.error("A taxa precisa ficar entre 0 e 100%");
    setSalvando(true);
    try {
      await salvarTaxa(pais, Math.round(t * 100) / 100);
      toast.success("Taxa de recebimento salva");
      onMudou();
    } catch (e: any) {
      toast.error(e.message ?? "Falha ao salvar");
    } finally {
      setSalvando(false);
    }
  };

  const alterar = async (c: Categoria, dados: Partial<Categoria>) => {
    try {
      await salvarCategoria({ id: c.id, ...dados });
      onMudou();
    } catch (e: any) {
      toast.error(e.message ?? "Falha ao salvar");
    }
  };

  const criar = async (tipo: TipoLanc) => {
    const nome = nova[tipo].trim();
    if (!nome) return;
    try {
      const ordem = Math.max(0, ...categorias.filter((c) => c.tipo === tipo).map((c) => c.ordem)) + 1;
      await salvarCategoria({ nome, tipo, ordem, ativo: true, conta_no_lucro: true });
      setNova((n) => ({ ...n, [tipo]: "" }));
      onMudou();
    } catch (e: any) {
      toast.error(e.message?.includes("duplicate") ? "Já existe uma categoria com esse nome" : e.message ?? "Falha ao criar");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <div className="panel p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold">Taxa de recebimento estimada · {pais === "MX" ? "🇲🇽 México" : "🇧🇷 Brasil"}</h3>
          <p className="text-[11px] text-muted-foreground mt-1">
            Quanto do faturamento você espera receber de verdade. Ela é usada no lucro estimado: faturamento × taxa − saídas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input className="w-24" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
          <span className="text-sm">%</span>
          <Button size="sm" onClick={() => gravarTaxa(Number(valor.replace(",", ".")))} disabled={salvando}>
            {salvando && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Salvar
          </Button>
        </div>
        {taxaReal ? (
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-[11px] space-y-1.5">
            <p>
              Taxa real dos pedidos de {taxaReal.inicio.split("-").reverse().join("/")} a {taxaReal.fim.split("-").reverse().join("/")}:{" "}
              <strong>{pct(taxaReal.taxa)}</strong> do valor foi pago ({taxaReal.pedidos} pedidos).
            </p>
            <p className="text-muted-foreground">Ignora os últimos 21 dias, que ainda estão em cobrança.</p>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => gravarTaxa(Math.round(taxaReal.taxa * 10) / 10)}>
              Usar {pct(Math.round(taxaReal.taxa * 10) / 10)}
            </Button>
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">Ainda não há pedidos antigos suficientes para calcular a taxa real.</p>
        )}
      </div>

      {(["saida", "entrada"] as TipoLanc[]).map((tipo) => (
        <div key={tipo} className="panel p-4 space-y-3">
          <h3 className="text-sm font-bold">Categorias de {tipo === "saida" ? "saída" : "entrada"}</h3>
          <ul className="space-y-1.5">
            {categorias.filter((c) => c.tipo === tipo).map((c) => (
              <li key={c.id} className={`flex items-center gap-2 text-xs ${c.ativo ? "" : "opacity-50"}`}>
                <Input className="h-8 text-xs flex-1" defaultValue={c.nome}
                  onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.nome && alterar(c, { nome: e.target.value.trim() })} />
                {tipo === "saida" && (
                  <label className="flex items-center gap-1 text-[10px] text-muted-foreground" title="Desligue para saídas que não são custo, como retirada dos sócios">
                    <Switch checked={c.conta_no_lucro} onCheckedChange={(v) => alterar(c, { conta_no_lucro: v })} /> lucro
                  </label>
                )}
                <label className="flex items-center gap-1 text-[10px] text-muted-foreground" title="Categoria desligada some da lista de escolha">
                  <Switch checked={c.ativo} onCheckedChange={(v) => alterar(c, { ativo: v })} /> ativa
                </label>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Input className="h-8 text-xs" placeholder="Nova categoria" value={nova[tipo]}
              onChange={(e) => setNova((n) => ({ ...n, [tipo]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && criar(tipo)} />
            <Button size="sm" variant="outline" className="h-8" onClick={() => criar(tipo)}><Plus className="h-4 w-4" /></Button>
          </div>
          {tipo === "saida" && <p className="text-[10px] text-muted-foreground">"lucro" desligado: a saída conta no caixa, mas não no lucro.</p>}
        </div>
      ))}
    </div>
  );
}
