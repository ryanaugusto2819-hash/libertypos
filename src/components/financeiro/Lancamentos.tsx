// Financeiro › Lançamentos: lista com filtros, totais, ações e exportação.
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Search, Download, Pencil, Copy, Trash2, CheckCircle2, Clock, AlertTriangle, Bot } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Periodo } from "@/components/dashboard/metrics";
import {
  type Categoria, type Lancamento, type Regime, type Visao, baixarArquivo, dataNoRegime, excluirLancamento,
  hojeSP, noPeriodo, paraCSV, salvarLancamento, valorNaVisao, vencido,
} from "@/lib/financeiro";

interface Props {
  lancs: Lancamento[];
  categorias: Categoria[];
  periodo: Periodo;
  regime: Regime;
  visao: Visao;
  moeda: (n: number) => string;
  onEditar: (l: Lancamento) => void;
  onDuplicar: (l: Lancamento) => void;
  onMudou: () => void;
}

const fmtD = (d?: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "—");
const BANDEIRA: Record<string, string> = { BR: "🇧🇷", MX: "🇲🇽" };

export function Lancamentos({ lancs, categorias, periodo, regime, visao, moeda, onEditar, onDuplicar, onMudou }: Props) {
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<"todos" | "entrada" | "saida">("todos");
  const [status, setStatus] = useState<"todos" | "pago" | "pendente" | "vencido">("todos");
  const [categoria, setCategoria] = useState("todas");
  const [excluindo, setExcluindo] = useState<Lancamento | null>(null);
  const hoje = hojeSP();
  const cat = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return lancs
      .filter((l) => {
        // Pendentes aparecem pela data de competência mesmo no regime de caixa
        const d = regime === "caixa" && l.status === "pendente" ? l.data : dataNoRegime(l, regime);
        return noPeriodo(d, periodo);
      })
      .filter((l) => tipo === "todos" || l.tipo === tipo)
      .filter((l) => status === "todos" || (status === "vencido" ? vencido(l, hoje) : l.status === status))
      .filter((l) => categoria === "todas" || (categoria === "sem" ? !l.categoria_id : l.categoria_id === categoria))
      .filter((l) => !b || [l.descricao, l.contraparte, l.observacoes, l.forma_pagamento].some((x) => x?.toLowerCase().includes(b)))
      .sort((a, b2) => b2.data.localeCompare(a.data) || b2.created_at.localeCompare(a.created_at));
  }, [lancs, periodo, regime, tipo, status, categoria, busca, hoje]);

  const tot = useMemo(() => {
    const v = (l: Lancamento) => valorNaVisao(l, visao);
    const e = lista.filter((l) => l.tipo === "entrada").reduce((s, l) => s + v(l), 0);
    const s = lista.filter((l) => l.tipo === "saida").reduce((s2, l) => s2 + v(l), 0);
    return { e, s, saldo: e - s };
  }, [lista, visao]);

  async function alternarStatus(l: Lancamento) {
    try {
      await salvarLancamento({ id: l.id, status: l.status === "pago" ? "pendente" : "pago", data_pagamento: l.status === "pago" ? null : hoje });
      toast.success(l.status === "pago" ? "Marcado como pendente" : l.tipo === "entrada" ? "Marcado como recebido" : "Marcado como pago");
      onMudou();
    } catch (e: any) { toast.error(e?.message ?? String(e)); }
  }

  async function confirmarExclusao() {
    if (!excluindo) return;
    try {
      await excluirLancamento(excluindo.id);
      toast.success("Lançamento excluído");
      onMudou();
    } catch (e: any) { toast.error(e?.message ?? String(e)); }
    setExcluindo(null);
  }

  function exportar() {
    const linhas = [
      ["Data", "Tipo", "Descrição", "Categoria", "Fornecedor/Cliente", "País", "Moeda", "Valor", "Situação", "Vencimento", "Pagamento", "Forma", "Origem", "Observações"],
      ...lista.map((l) => [
        l.data, l.tipo === "entrada" ? "Entrada" : "Saída", l.descricao, (l.categoria_id && cat.get(l.categoria_id)?.nome) || "",
        l.contraparte, l.pais ?? "Geral", l.moeda, l.valor, l.status === "pago" ? "Pago" : "Pendente",
        l.vencimento, l.data_pagamento, l.forma_pagamento, l.origem, l.observacoes,
      ]),
    ];
    baixarArquivo(`lancamentos_${periodo.inicio}_a_${periodo.fim}.csv`, paraCSV(linhas));
  }

  return (
    <div className="space-y-3">
      <div className="panel p-2.5 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar descrição, fornecedor..." className="h-9 w-60 pl-8 text-xs bg-background/40" />
        </div>
        <Select value={tipo} onValueChange={(v) => setTipo(v as typeof tipo)}>
          <SelectTrigger className="h-9 w-40 text-xs bg-background/40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Entradas e saídas</SelectItem>
            <SelectItem value="entrada">Só entradas</SelectItem>
            <SelectItem value="saida">Só saídas</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="h-9 w-40 text-xs bg-background/40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Toda situação</SelectItem>
            <SelectItem value="pago">Pagos/recebidos</SelectItem>
            <SelectItem value="pendente">Pendentes</SelectItem>
            <SelectItem value="vencido">Vencidos</SelectItem>
          </SelectContent>
        </Select>
        <Select value={categoria} onValueChange={setCategoria}>
          <SelectTrigger className="h-9 w-48 text-xs bg-background/40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as categorias</SelectItem>
            <SelectItem value="sem">Sem categoria</SelectItem>
            {categorias.map((c) => <SelectItem key={c.id} value={c.id}>{c.tipo === "entrada" ? "↑" : "↓"} {c.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex-1" />
        <Button size="sm" variant="outline" className="h-9 gap-1.5 text-xs" onClick={exportar} disabled={!lista.length}>
          <Download className="h-3.5 w-3.5" /> Exportar CSV
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Total rotulo="Entradas" valor={moeda(tot.e)} cor="text-success" />
        <Total rotulo="Saídas" valor={moeda(tot.s)} cor="text-destructive" />
        <Total rotulo="Saldo" valor={moeda(tot.saldo)} cor={tot.saldo >= 0 ? "text-success" : "text-destructive"} />
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr className="text-left">
              <th className="font-semibold p-2.5">Data</th>
              <th className="font-semibold p-2.5">Descrição</th>
              <th className="font-semibold p-2.5">Categoria</th>
              <th className="font-semibold p-2.5">Fornecedor/Cliente</th>
              <th className="font-semibold p-2.5">Situação</th>
              <th className="font-semibold p-2.5">Vencimento</th>
              <th className="font-semibold p-2.5 text-right">Valor</th>
              <th className="p-2.5" />
            </tr>
          </thead>
          <tbody>
            {!lista.length && (
              <tr><td colSpan={8} className="p-10 text-center text-muted-foreground">Nenhum lançamento com esses filtros.</td></tr>
            )}
            {lista.map((l) => {
              const atrasado = vencido(l, hoje);
              return (
                <tr key={l.id} className="border-t border-border/60 hover:bg-muted/30 group">
                  <td className="p-2.5 tabular-nums whitespace-nowrap text-card-foreground">{fmtD(l.data)}</td>
                  <td className="p-2.5 text-card-foreground max-w-[260px]">
                    <div className="flex items-center gap-1.5">
                      {l.pais && <span title={l.pais}>{BANDEIRA[l.pais]}</span>}
                      <span className="truncate font-medium">{l.descricao}</span>
                      {l.origem !== "manual" && <span title={`Lançado automaticamente (${l.origem})`}><Bot className="h-3 w-3 text-primary shrink-0" /></span>}
                    </div>
                  </td>
                  <td className="p-2.5 text-muted-foreground whitespace-nowrap">{(l.categoria_id && cat.get(l.categoria_id)?.nome) || "—"}</td>
                  <td className="p-2.5 text-muted-foreground truncate max-w-[160px]">{l.contraparte || "—"}</td>
                  <td className="p-2.5">
                    <button onClick={() => alternarStatus(l)} title="Clique para alternar"
                      className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold border",
                        l.status === "pago" ? "text-success border-success/40 bg-success/10"
                          : atrasado ? "text-destructive border-destructive/40 bg-destructive/10" : "text-warning border-warning/40 bg-warning/10")}>
                      {l.status === "pago" ? <CheckCircle2 className="h-3 w-3" /> : atrasado ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {l.status === "pago" ? (l.tipo === "entrada" ? "Recebido" : "Pago") : atrasado ? "Vencido" : l.tipo === "entrada" ? "A receber" : "A pagar"}
                    </button>
                  </td>
                  <td className="p-2.5 tabular-nums text-muted-foreground whitespace-nowrap">{fmtD(l.vencimento)}</td>
                  <td className={cn("p-2.5 text-right tabular-nums font-semibold whitespace-nowrap", l.tipo === "entrada" ? "text-success" : "text-card-foreground")}>
                    {l.tipo === "entrada" ? "+" : "−"} {moeda(valorNaVisao(l, visao))}
                  </td>
                  <td className="p-2.5">
                    <div className="flex justify-end gap-0.5 opacity-60 group-hover:opacity-100">
                      <IconeBtn titulo="Editar" onClick={() => onEditar(l)}><Pencil className="h-3.5 w-3.5" /></IconeBtn>
                      <IconeBtn titulo="Duplicar" onClick={() => onDuplicar(l)}><Copy className="h-3.5 w-3.5" /></IconeBtn>
                      <IconeBtn titulo="Excluir" perigo onClick={() => setExcluindo(l)}><Trash2 className="h-3.5 w-3.5" /></IconeBtn>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AlertDialog open={!!excluindo} onOpenChange={(o) => !o && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              "{excluindo?.descricao}" será apagado de vez. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarExclusao} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Total({ rotulo, valor, cor }: { rotulo: string; valor: string; cor: string }) {
  return (
    <div className="panel px-4 py-3">
      <p className="text-[11px] text-muted-foreground">{rotulo}</p>
      <p className={cn("text-lg font-bold tabular-nums", cor)}>{valor}</p>
    </div>
  );
}

function IconeBtn({ titulo, onClick, perigo, children }: { titulo: string; onClick: () => void; perigo?: boolean; children: React.ReactNode }) {
  return (
    <button title={titulo} onClick={onClick}
      className={cn("h-7 w-7 rounded-md inline-flex items-center justify-center text-muted-foreground transition-colors",
        perigo ? "hover:text-destructive hover:bg-destructive/10" : "hover:text-foreground hover:bg-accent")}>
      {children}
    </button>
  );
}
