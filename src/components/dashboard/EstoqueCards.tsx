// Estoque de cada produto: quanto tem, quanto já está prometido a pedidos que ainda vão sair e quanto sobra.
import { useState } from "react";
import { Clock, Loader2, Pencil, Warehouse } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { type Produto, horasDesde, quando, salvarEstoque } from "@/lib/produtos";
import { cn } from "@/lib/utils";

/** "Atualizado 30/12 às 10:15 · há 3 h · bot" — fica amarelo quando passa do limite de horas. */
export function UltimaAtualizacao({ em, por, limiteHoras, rotulo = "Atualizado" }: {
  em: string | null | undefined; por?: string | null; limiteHoras: number; rotulo?: string;
}) {
  const h = horasDesde(em);
  const atrasado = h === null || h > limiteHoras;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[10px] rounded-full px-2 py-0.5 border",
      atrasado ? "text-warning border-warning/40 bg-warning/10" : "text-muted-foreground border-border bg-background/40")}
      title={atrasado ? `Mais de ${limiteHoras} h sem atualização` : undefined}>
      <Clock className="h-3 w-3" />
      {em ? `${rotulo} ${quando(em)}${por ? ` · ${por}` : ""}` : "Ainda não atualizado"}
    </span>
  );
}

interface Linha { produto: Produto; estoque: number; aEnviarPedidos: number; aEnviarUnidades: number; disponivel: number }

export function EstoqueCards({ linhas, isAdmin, onMudou }: { linhas: Linha[]; isAdmin: boolean; onMudou: () => void }) {
  const [editando, setEditando] = useState<Produto | null>(null);
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 0) return toast.error("Informe um número inteiro de unidades");
    setSalvando(true);
    try {
      await salvarEstoque(editando!.id, n);
      toast.success(`Estoque de ${editando!.nome} atualizado`);
      setEditando(null);
      onMudou();
    } catch (e: any) {
      toast.error(e.message ?? "Falha ao salvar");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {linhas.map((l) => {
          const falta = l.disponivel < 0;
          return (
            <div key={l.produto.id} className="panel p-4 animate-fade-in">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-md flex items-center justify-center bg-primary/15 text-primary"><Warehouse className="h-3.5 w-3.5" /></div>
                  <div>
                    <p className="text-sm font-bold text-card-foreground">Estoque · {l.produto.nome}</p>
                    {l.produto.descricao && <p className="text-[10px] text-muted-foreground">{l.produto.descricao}</p>}
                  </div>
                </div>
                {isAdmin && (
                  <Button size="sm" variant="ghost" className="h-7 text-[11px] gap-1"
                    onClick={() => { setEditando(l.produto); setValor(String(l.estoque)); }}>
                    <Pencil className="h-3 w-3" /> Atualizar
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                <div className="rounded-lg bg-background/50 border border-border/60 py-2">
                  <p className="text-[10px] text-muted-foreground">Em estoque</p>
                  <p className="text-lg font-bold tabular-nums text-card-foreground">{l.estoque}</p>
                </div>
                <div className="rounded-lg bg-background/50 border border-border/60 py-2" title={`${l.aEnviarPedidos} pedidos ainda não coletados`}>
                  <p className="text-[10px] text-muted-foreground">A enviar</p>
                  <p className="text-lg font-bold tabular-nums text-warning">− {l.aEnviarUnidades}</p>
                </div>
                <div className={cn("rounded-lg border py-2", falta ? "bg-destructive/10 border-destructive/40" : "bg-success/10 border-success/40")}>
                  <p className="text-[10px] text-muted-foreground">Disponível</p>
                  <p className={cn("text-lg font-bold tabular-nums", falta ? "text-destructive" : "text-success")}>{l.disponivel}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                <p className="text-[10px] text-muted-foreground">
                  {falta ? `Faltam ${-l.disponivel} unidades para os pedidos que ainda vão sair.` : `${l.aEnviarPedidos} pedidos esperando coleta. Unidades = frascos.`}
                </p>
                <UltimaAtualizacao em={l.produto.estoque_atualizado_em} por={l.produto.estoque_atualizado_por} limiteHoras={14} />
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Estoque de {editando?.nome}</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Quantas unidades (frascos) você tem no estoque agora, contando as que ainda não foram coletadas.</p>
          <Input type="number" min={0} value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={(e) => e.key === "Enter" && salvar()} autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditando(null)}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
