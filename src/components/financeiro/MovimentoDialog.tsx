// Formulário de entrada (valor, pedido, descrição) ou saída (categoria, descrição, valor, plataforma).
import { useEffect, useMemo, useState } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  type Categoria, type Lancamento, type Pais, type PedidoFin, type TipoLanc, MOEDA, PLATAFORMAS, dataBR, formatarMoeda,
  salvarLancamento,
} from "@/lib/financeiro";
import { useProdutos } from "@/lib/produtos";
import { hojeDoPais } from "@/lib/formatters";

export function MovimentoDialog({ aberto, tipo, inicial, pais, categorias, pedidos, onFechar, onSalvo }: {
  aberto: boolean;
  tipo: TipoLanc;
  inicial: Lancamento | null;
  pais: Pais;
  categorias: Categoria[];
  pedidos: PedidoFin[];
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const cats = categorias.filter((c) => c.tipo === tipo && (c.ativo || c.id === inicial?.categoria_id));
  const [data, setData] = useState(hojeDoPais(pais));
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [categoria, setCategoria] = useState<string>("");
  const [plataforma, setPlataforma] = useState("");
  const [pedidoId, setPedidoId] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [obs, setObs] = useState("");
  const [produtoId, setProdutoId] = useState<string>("nenhum");
  const { data: produtos = [] } = useProdutos(pais);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setData(inicial?.data ?? hojeDoPais(pais));
    setValor(inicial ? String(inicial.valor).replace(".", ",") : "");
    setDescricao(inicial?.descricao ?? "");
    setCategoria(inicial?.categoria_id ?? cats[0]?.id ?? "");
    setPlataforma(inicial?.plataforma ?? "");
    setPedidoId(inicial?.pedido_id ?? null);
    setObs(inicial?.observacoes ?? "");
    setProdutoId(inicial?.produto_id ?? "nenhum");
    setBusca("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, inicial]);

  const pedido = useMemo(() => pedidos.find((p) => p.id === pedidoId) ?? null, [pedidos, pedidoId]);
  const sugestoes = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (q.length < 2) return [];
    return pedidos.filter((p) => p.nome.toLowerCase().includes(q) || p.id.startsWith(q)).slice(0, 8);
  }, [busca, pedidos]);

  const escolherPedido = (p: PedidoFin) => {
    setPedidoId(p.id);
    setBusca("");
    if (!valor) setValor(String(p.valor).replace(".", ","));
    if (!descricao) setDescricao(`Pagamento do pedido de ${p.nome}`);
  };

  const salvar = async () => {
    const v = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!v || v <= 0) return toast.error("Informe um valor maior que zero");
    if (!descricao.trim()) return toast.error("Escreva uma descrição");
    if (!data) return toast.error("Informe a data");
    setSalvando(true);
    try {
      await salvarLancamento({
        id: inicial?.id, tipo, pais, moeda: MOEDA[pais], data, valor: v, descricao: descricao.trim(),
        categoria_id: categoria || null,
        plataforma: tipo === "saida" ? plataforma.trim() || null : null,
        pedido_id: tipo === "entrada" ? pedidoId : null,
        produto_id: tipo === "saida" && produtoId !== "nenhum" ? produtoId : null,
        observacoes: obs.trim() || null,
      });
      toast.success(inicial ? "Lançamento atualizado" : tipo === "entrada" ? "Entrada lançada" : "Saída lançada");
      onSalvo();
      onFechar();
    } catch (e: any) {
      toast.error(e.message ?? "Falha ao salvar");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{inicial ? "Editar" : "Nova"} {tipo === "entrada" ? "entrada" : "saída"} · {pais === "MX" ? "🇲🇽 México (MXN)" : "🇧🇷 Brasil (R$)"}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Data</Label>
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Valor ({MOEDA[pais]})</Label>
            <Input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
          </div>

          <div className="space-y-1.5 col-span-2">
            <Label className="text-xs">Categoria</Label>
            <Select value={categoria} onValueChange={setCategoria}>
              <SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger>
              <SelectContent>{cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          {tipo === "entrada" && (
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Pedido (opcional)</Label>
              {pedido ? (
                <div className="flex items-center gap-2 rounded-md border border-border bg-background/40 px-3 py-2 text-xs">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate">{pedido.nome}</p>
                    <p className="text-muted-foreground truncate">{pedido.produto} · {formatarMoeda(pedido.valor, MOEDA[pais])} · {dataBR(pedido.data_entrada)}</p>
                  </div>
                  <button onClick={() => setPedidoId(null)} title="Tirar pedido"><X className="h-4 w-4 text-muted-foreground" /></button>
                </div>
              ) : (
                <div className="relative">
                  <Input placeholder="Buscar pelo nome do cliente..." value={busca} onChange={(e) => setBusca(e.target.value)} />
                  {sugestoes.length > 0 && (
                    <ul className="absolute z-50 mt-1 w-full rounded-md border border-border bg-popover shadow-lg max-h-56 overflow-auto">
                      {sugestoes.map((p) => (
                        <li key={p.id}>
                          <button onClick={() => escolherPedido(p)} className="w-full text-left px-3 py-2 text-xs hover:bg-muted">
                            <span className="font-semibold">{p.nome}</span>
                            <span className="text-muted-foreground"> · {formatarMoeda(p.valor, MOEDA[pais])} · {dataBR(p.data_entrada)} · {p.status_pagamento}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {tipo === "saida" && (
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Plataforma</Label>
              <Input list="fin-plataformas" placeholder="Meta Ads, XPag, Skydropx..." value={plataforma} onChange={(e) => setPlataforma(e.target.value)} />
              <datalist id="fin-plataformas">{PLATAFORMAS.map((p) => <option key={p} value={p} />)}</datalist>
            </div>
          )}

          {tipo === "saida" && produtos.length > 0 && (
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Produto (opcional)</Label>
              <Select value={produtoId} onValueChange={setProdutoId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhum">Nenhum / geral</SelectItem>
                  {produtos.filter((p) => p.ativo).map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}{p.descricao ? ` (${p.descricao})` : ""}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">No tráfego, ligar ao produto mostra o CPA e o gasto em ads de cada produto no Dashboard.</p>
            </div>
          )}

          <div className="space-y-1.5 col-span-2">
            <Label className="text-xs">Descrição</Label>
            <Input placeholder={tipo === "entrada" ? "Ex.: Pagamento OXXO do pedido de Maria" : "Ex.: Campanha ADT36 — 29/12"}
              value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </div>

          <div className="space-y-1.5 col-span-2">
            <Label className="text-xs">Observações (opcional)</Label>
            <Textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando}>
            {salvando && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
