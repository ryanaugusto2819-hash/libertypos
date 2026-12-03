import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, Truck, FileDown, RefreshCw, XCircle, CreditCard, AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Pedido } from "@/types/pedido";
import { superfrete, SUPERFRETE_STATUS, type CotacaoFrete } from "@/lib/superfrete";

const brl = (n: number) => `R$ ${n.toFixed(2).replace(".", ",")}`;

interface Props {
  pedido: Pedido | null;
  onClose: () => void;
  onChanged: () => void;
}

export function SuperFreteDialog({ pedido, onClose, onChanged }: Props) {
  const [cotacoes, setCotacoes] = useState<CotacaoFrete[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [agindo, setAgindo] = useState<string | null>(null);
  const [confirmandoCancelar, setConfirmandoCancelar] = useState(false);
  const [motivo, setMotivo] = useState("");

  const st = pedido?.superfrete_status ?? null;
  const temEtiqueta = !!pedido?.superfrete_id && st !== "canceled";

  async function cotar() {
    if (!pedido) return;
    setCarregando(true);
    setErro(null);
    setCotacoes(null);
    setEscolhido(null);
    try {
      const r = await superfrete<{ cotacoes: CotacaoFrete[] }>("cotar", { pedido_id: pedido.id });
      const ok = r.cotacoes.filter((c) => !c.erro && c.preco != null).sort((a, b) => (a.preco! - b.preco!));
      setCotacoes([...ok, ...r.cotacoes.filter((c) => c.erro || c.preco == null)]);
      if (ok[0]) setEscolhido(ok[0].servico);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    setConfirmandoCancelar(false);
    setMotivo("");
    setErro(null);
    setCotacoes(null);
    if (pedido && !temEtiqueta) cotar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido?.id]);

  async function acao(nome: string, dados: Record<string, unknown>, sucesso: string) {
    if (!pedido) return;
    setAgindo(nome);
    setErro(null);
    try {
      await superfrete(nome, { pedido_id: pedido.id, ...dados });
      toast.success(sucesso);
      onChanged();
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErro(msg);
      toast.error(msg);
      if (nome === "gerar_etiqueta") onChanged(); // pode ter criado a etiqueta sem pagar
    } finally {
      setAgindo(null);
    }
  }

  const sel = cotacoes?.find((c) => c.servico === escolhido);
  const stInfo = st ? SUPERFRETE_STATUS[st] : null;

  return (
    <Dialog open={!!pedido} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" /> Frete SuperFrete
          </DialogTitle>
          {pedido && (
            <DialogDescription>
              {pedido.nome} · {pedido.produto} (x{pedido.quantidade}) · {pedido.cidade}/{pedido.departamento} · CEP {pedido.cep || "—"}
            </DialogDescription>
          )}
        </DialogHeader>

        {/* Etiqueta já existe */}
        {temEtiqueta && pedido && (
          <div className="space-y-3">
            <div className="rounded-lg border border-border p-3 space-y-1.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Status</span>
                {stInfo && (
                  <span className="delta-badge" style={{ background: `hsl(${stInfo.cor} / .12)`, color: `hsl(${stInfo.cor})`, border: `1px solid hsl(${stInfo.cor} / .35)` }}>
                    {stInfo.label}
                  </span>
                )}
              </div>
              <div className="flex justify-between"><span className="text-muted-foreground">Serviço</span><span className="font-medium">{pedido.superfrete_servico || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Valor</span><span className="font-medium">{pedido.valor_frete ? brl(pedido.valor_frete) : "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Rastreio</span><span className="font-mono">{pedido.codigo_rastreamento || "aguardando"}</span></div>
            </div>

            {st === "pending" && (
              <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs flex gap-2">
                <AlertTriangle className="h-4 w-4 text-warning shrink-0" />
                A etiqueta foi criada mas ainda não foi paga. Confira o saldo da SuperFrete e clique em "Pagar etiqueta".
              </div>
            )}

            {confirmandoCancelar ? (
              <div className="space-y-2 rounded-lg border border-destructive/40 p-3">
                <p className="text-sm font-semibold">Cancelar esta etiqueta?</p>
                <p className="text-xs text-muted-foreground">O valor volta para o saldo da SuperFrete. Não dá para cancelar depois que o pacote foi postado.</p>
                <Input placeholder="Motivo (ex.: cliente desistiu)" value={motivo} onChange={(e) => setMotivo(e.target.value)} className="h-9 text-sm" />
                <div className="flex gap-2 justify-end">
                  <Button variant="ghost" size="sm" onClick={() => setConfirmandoCancelar(false)}>Voltar</Button>
                  <Button variant="destructive" size="sm" disabled={!!agindo}
                    onClick={() => acao("cancelar", { motivo: motivo || "Cancelado pelo painel" }, "Etiqueta cancelada")}>
                    {agindo === "cancelar" && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />} Confirmar cancelamento
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {pedido.etiqueta_envio_url && (
                  <Button asChild size="sm" className="gap-1.5">
                    <a href={pedido.etiqueta_envio_url} target="_blank" rel="noreferrer"><FileDown className="h-4 w-4" /> Baixar etiqueta (PDF)</a>
                  </Button>
                )}
                {st === "pending" && (
                  <Button size="sm" className="gap-1.5" disabled={!!agindo} onClick={() => acao("pagar", {}, "Etiqueta paga")}>
                    {agindo === "pagar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Pagar etiqueta
                  </Button>
                )}
                <Button size="sm" variant="outline" className="gap-1.5" disabled={!!agindo} onClick={() => acao("atualizar", {}, "Status atualizado")}>
                  {agindo === "atualizar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Atualizar status
                </Button>
                {(st === "pending" || st === "released") && (
                  <Button size="sm" variant="ghost" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setConfirmandoCancelar(true)}>
                    <XCircle className="h-4 w-4" /> Cancelar etiqueta
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Cotação */}
        {!temEtiqueta && (
          <div className="space-y-2">
            {carregando && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" /> Cotando o frete…
              </div>
            )}
            {cotacoes && (
              <div className="space-y-1.5 max-h-[320px] overflow-y-auto pr-1">
                {cotacoes.map((c) => {
                  const indisponivel = !!c.erro || c.preco == null;
                  return (
                    <button
                      key={c.servico}
                      disabled={indisponivel}
                      onClick={() => setEscolhido(c.servico)}
                      className={cn(
                        "w-full flex items-center gap-3 rounded-lg border p-2.5 text-left transition-colors",
                        escolhido === c.servico ? "border-primary bg-primary/10" : "border-border hover:border-primary/40",
                        indisponivel && "opacity-50 cursor-not-allowed hover:border-border"
                      )}
                    >
                      {c.logo ? <img src={c.logo} alt="" className="h-6 w-12 object-contain shrink-0" /> : <Truck className="h-5 w-5 text-muted-foreground shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold">{c.empresa ? `${c.empresa} · ` : ""}{c.nome}</p>
                        <p className="text-xs text-muted-foreground">
                          {indisponivel ? c.erro || "Indisponível" : `${c.prazo_min && c.prazo_max && c.prazo_min !== c.prazo_max ? `${c.prazo_min} a ${c.prazo_max}` : c.prazo ?? "?"} dias úteis`}
                        </p>
                      </div>
                      {!indisponivel && <span className="font-bold text-sm">{brl(c.preco!)}</span>}
                      {escolhido === c.servico && <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {erro && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs flex gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive shrink-0" /> {erro}
          </div>
        )}

        {!temEtiqueta && (
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={cotar} disabled={carregando || !!agindo} className="gap-1.5">
              <RefreshCw className="h-4 w-4" /> Cotar de novo
            </Button>
            <Button
              disabled={!sel || !!agindo}
              onClick={() => acao("gerar_etiqueta", { servico: escolhido }, "Etiqueta gerada e paga!")}
              className="gap-1.5"
            >
              {agindo === "gerar_etiqueta" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              {sel ? `Gerar e pagar etiqueta (${brl(sel.preco!)})` : "Escolha um frete"}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
