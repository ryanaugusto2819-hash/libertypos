// Relatório detalhado de entradas ou de saídas do período, com filtros, total e exportação.
import { useMemo, useState } from "react";
import { Download, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Periodo } from "@/components/dashboard/metrics";
import {
  type Categoria, type Lancamento, type PedidoFin, type TipoLanc, baixarArquivo, dataBR, excluirLancamento, noPeriodo, paraCSV,
} from "@/lib/financeiro";
import { useProdutos } from "@/lib/produtos";

export function Movimentos({ tipo, lancs, categorias, pedidos, periodo, moeda, onNovo, onEditar, onMudou }: {
  tipo: TipoLanc;
  lancs: Lancamento[];
  categorias: Categoria[];
  pedidos: PedidoFin[];
  periodo: Periodo;
  moeda: (n: number) => string;
  onNovo: () => void;
  onEditar: (l: Lancamento) => void;
  onMudou: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("todas");
  const [plat, setPlat] = useState("todas");
  const [apagar, setApagar] = useState<Lancamento | null>(null);
  const { data: produtos = [] } = useProdutos(lancs[0]?.pais ?? "MX");
  const nomeProd = useMemo(() => new Map(produtos.map((p) => [p.id, p.nome])), [produtos]);

  const nomeCat = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias]);
  const pedidoPor = useMemo(() => new Map(pedidos.map((p) => [p.id, p])), [pedidos]);
  const doTipo = useMemo(() => lancs.filter((l) => l.tipo === tipo && noPeriodo(l.data, periodo)), [lancs, tipo, periodo]);
  const plataformas = useMemo(() => [...new Set(doTipo.map((l) => l.plataforma).filter(Boolean) as string[])].sort(), [doTipo]);
  const catsUsadas = useMemo(() => categorias.filter((c) => c.tipo === tipo && (c.ativo || doTipo.some((l) => l.categoria_id === c.id))), [categorias, tipo, doTipo]);

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return doTipo.filter((l) => {
      if (cat !== "todas" && (l.categoria_id ?? "sem") !== cat) return false;
      if (plat !== "todas" && (l.plataforma ?? "") !== plat) return false;
      if (!q) return true;
      const ped = l.pedido_id ? pedidoPor.get(l.pedido_id)?.nome ?? "" : "";
      return [l.descricao, l.plataforma, ped, nomeCat.get(l.categoria_id ?? ""), l.observacoes].some((t) => t?.toLowerCase().includes(q));
    }).sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at));
  }, [doTipo, busca, cat, plat, pedidoPor, nomeCat]);

  const total = lista.reduce((s, l) => s + l.valor, 0);
  const entrada = tipo === "entrada";

  const exportar = () => {
    const cab = entrada ? ["Data", "Categoria", "Pedido", "Descrição", "Valor", "Moeda"] : ["Data", "Categoria", "Descrição", "Plataforma", "Valor", "Moeda"];
    const linhas = lista.map((l) => entrada
      ? [dataBR(l.data), nomeCat.get(l.categoria_id ?? "") ?? "", l.pedido_id ? pedidoPor.get(l.pedido_id)?.nome ?? "" : "", l.descricao, l.valor, l.moeda]
      : [dataBR(l.data), nomeCat.get(l.categoria_id ?? "") ?? "", l.descricao, l.plataforma ?? "", l.valor, l.moeda]);
    baixarArquivo(`${entrada ? "entradas" : "saidas"}_${periodo.inicio}_${periodo.fim}.csv`, paraCSV([cab, ...linhas, [], ["Total", "", "", "", total, ""]]));
  };

  const confirmarApagar = async () => {
    if (!apagar) return;
    try {
      await excluirLancamento(apagar.id);
      toast.success("Lançamento excluído");
      onMudou();
    } catch (e: any) {
      toast.error(e.message ?? "Falha ao excluir");
    } finally {
      setApagar(null);
    }
  };

  const totalPeriodo = doTipo.reduce((s, l) => s + l.valor, 0);
  const porCat = new Map<string, number>();
  for (const l of doTipo) { const k = nomeCat.get(l.categoria_id ?? "") ?? "Sem categoria"; porCat.set(k, (porCat.get(k) ?? 0) + l.valor); }
  const maior = [...porCat.entries()].sort((a, b) => b[1] - a[1])[0];
  const vinculados = entrada ? doTipo.filter((l) => l.pedido_id).length : doTipo.filter((l) => l.plataforma).length;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Resumo rotulo={entrada ? "Total de entradas" : "Total de saídas"} valor={moeda(totalPeriodo)} forte cor={entrada ? "text-success" : "text-destructive"} />
        <Resumo rotulo="Lançamentos" valor={String(doTipo.length)} sub={doTipo.length ? `média de ${moeda(totalPeriodo / doTipo.length)}` : undefined} />
        <Resumo rotulo={entrada ? "Maior origem" : "Maior gasto"} valor={maior ? maior[0] : "—"} sub={maior ? moeda(maior[1]) : undefined} />
        <Resumo rotulo={entrada ? "Ligadas a um pedido" : "Com plataforma"} valor={doTipo.length ? `${vinculados} de ${doTipo.length}` : "—"} />
      </div>
    <div className="panel p-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-9 pl-8 text-xs bg-background/40" placeholder={entrada ? "Buscar por cliente, descrição..." : "Buscar por descrição, plataforma..."}
            value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger className="h-9 w-48 text-xs bg-background/40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as categorias</SelectItem>
            {catsUsadas.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        {!entrada && (
          <Select value={plat} onValueChange={setPlat}>
            <SelectTrigger className="h-9 w-44 text-xs bg-background/40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as plataformas</SelectItem>
              {plataformas.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Button size="sm" variant="outline" className="h-9 gap-1.5 text-xs" onClick={exportar} disabled={!lista.length}>
          <Download className="h-3.5 w-3.5" /> Exportar
        </Button>
        <Button size="sm" className="h-9 gap-1.5 text-xs" onClick={onNovo}>
          <Plus className="h-4 w-4" /> {entrada ? "Nova entrada" : "Nova saída"}
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border bg-muted/30">
              <th className="py-2 pr-3 font-semibold">Data</th>
              <th className="py-2 pr-3 font-semibold">Categoria</th>
              {entrada && <th className="py-2 pr-3 font-semibold">Pedido</th>}
              <th className="py-2 pr-3 font-semibold">Descrição</th>
              {!entrada && <th className="py-2 pr-3 font-semibold">Plataforma</th>}
              <th className="py-2 pr-3 font-semibold text-right">Valor</th>
              <th className="py-2 w-16" />
            </tr>
          </thead>
          <tbody>
            {lista.map((l) => {
              const ped = l.pedido_id ? pedidoPor.get(l.pedido_id) : undefined;
              return (
                <tr key={l.id} className="border-b border-border/50 hover:bg-muted/30">
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{dataBR(l.data)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{nomeCat.get(l.categoria_id ?? "") ?? <span className="text-muted-foreground">—</span>}</td>
                  {entrada && <td className="py-2 pr-3 whitespace-nowrap">{ped ? ped.nome : <span className="text-muted-foreground">—</span>}</td>}
                  <td className="py-2 pr-3 min-w-[200px]">
                    {l.descricao}
                    {l.produto_id && nomeProd.get(l.produto_id) && <span className="ml-1.5 text-[10px] rounded bg-primary/15 text-primary px-1 py-0.5">{nomeProd.get(l.produto_id)}</span>}
                    {l.origem !== "manual" && <span className="ml-1.5 text-[10px] rounded bg-muted px-1 py-0.5 text-muted-foreground">{l.origem.startsWith("mcp") ? "bot" : l.origem}</span>}
                  </td>
                  {!entrada && <td className="py-2 pr-3 whitespace-nowrap">{l.plataforma ?? <span className="text-muted-foreground">—</span>}</td>}
                  <td className={`py-2 pr-3 text-right font-semibold tabular-nums whitespace-nowrap ${entrada ? "text-success" : "text-destructive"}`}>
                    {entrada ? "+" : "−"} {moeda(l.valor)}
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    <button className="p-1 text-muted-foreground hover:text-foreground" title="Editar" onClick={() => onEditar(l)}><Pencil className="h-3.5 w-3.5" /></button>
                    <button className="p-1 text-muted-foreground hover:text-destructive" title="Excluir" onClick={() => setApagar(l)}><Trash2 className="h-3.5 w-3.5" /></button>
                  </td>
                </tr>
              );
            })}
            {!lista.length && (
              <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">
                {doTipo.length ? "Nada encontrado com esses filtros." : `Nenhuma ${entrada ? "entrada" : "saída"} lançada neste período.`}
              </td></tr>
            )}
          </tbody>
          {lista.length > 0 && (
            <tfoot>
              <tr className="font-bold">
                <td className="pt-3 pr-3" colSpan={entrada ? 4 : 4}>Total · {lista.length} lançamento(s)</td>
                <td className={`pt-3 pr-3 text-right tabular-nums ${entrada ? "text-success" : "text-destructive"}`}>{moeda(total)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <AlertDialog open={!!apagar} onOpenChange={(o) => !o && setApagar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {apagar?.descricao} — {apagar ? moeda(apagar.valor) : ""}. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarApagar} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </div>
  );
}

function Resumo({ rotulo, valor, sub, forte, cor }: { rotulo: string; valor: string; sub?: string; forte?: boolean; cor?: string }) {
  return (
    <div className="panel px-4 py-3 min-w-0">
      <p className="text-[11px] text-muted-foreground">{rotulo}</p>
      <p className={`mt-0.5 truncate tabular-nums ${forte ? "text-xl font-bold" : "text-base font-semibold"} ${cor ?? ""}`}>{valor}</p>
      {sub && <p className="text-[11px] text-muted-foreground truncate">{sub}</p>}
    </div>
  );
}
