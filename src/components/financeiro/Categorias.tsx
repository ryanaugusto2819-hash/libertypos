// Financeiro › Configurar: categorias (plano de contas) e fontes de dados automáticas.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Save, Trash2, Loader2, ShoppingBag, Truck, Megaphone, Boxes, CreditCard, FileSpreadsheet, Plug, ArrowUpCircle, ArrowDownCircle } from "lucide-react";
import { toast } from "sonner";
import { ChartCard } from "@/components/dashboard/ui";
import { type Categoria, type Grupo, type Lancamento, type TipoLanc, GRUPOS, excluirCategoria, salvarCategoria } from "@/lib/financeiro";

interface Props {
  categorias: Categoria[];
  lancs: Lancamento[];
  onMudou: () => void;
}

const FONTES = [
  { icone: ShoppingBag, nome: "Vendas do LibertyPOS", destino: "Entradas › Vendas", desc: "Cada pedido pago vira uma entrada, no país e na moeda do pedido." },
  { icone: Boxes, nome: "Custo do produto", destino: "Saídas › Custo do produto", desc: "Custo por unidade vendida, lançado junto com cada venda." },
  { icone: Truck, nome: "Fretes (SuperFrete e Skydropx)", destino: "Saídas › Frete e envios", desc: "Cada etiqueta paga vira uma saída com o valor real do frete." },
  { icone: Megaphone, nome: "Anúncios Meta Ads", destino: "Saídas › Anúncios", desc: "Gasto diário de cada conta de anúncios, puxado da Meta." },
  { icone: CreditCard, nome: "Taxas de pagamento", destino: "Saídas › Taxas de pagamento", desc: "Taxas da XPag, gateways e bancos sobre cada recebimento." },
  { icone: FileSpreadsheet, nome: "Importar extrato / planilha", destino: "Entradas e saídas", desc: "Subir um CSV do banco ou planilha e classificar por categoria." },
];

export function Categorias({ categorias, lancs, onMudou }: Props) {
  const [nova, setNova] = useState<{ nome: string; tipo: TipoLanc; grupo: Grupo }>({ nome: "", tipo: "saida", grupo: "despesa_operacional" });
  const [salvando, setSalvando] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, Partial<Categoria>>>({});
  const usos = new Map<string, number>();
  for (const l of lancs) if (l.categoria_id) usos.set(l.categoria_id, (usos.get(l.categoria_id) ?? 0) + 1);

  async function criar() {
    if (!nova.nome.trim()) return toast.error("Informe o nome da categoria.");
    setSalvando("nova");
    try {
      await salvarCategoria({ nome: nova.nome.trim(), tipo: nova.tipo, grupo: nova.tipo === "entrada" ? "receita" : nova.grupo, ordem: 99 });
      toast.success("Categoria criada");
      setNova({ ...nova, nome: "" });
      onMudou();
    } catch (e: any) { toast.error(e?.message?.includes("duplicate") ? "Já existe uma categoria com esse nome." : e?.message ?? String(e)); }
    setSalvando(null);
  }

  async function salvar(c: Categoria, mudanca: Partial<Categoria>) {
    setSalvando(c.id);
    try {
      await salvarCategoria({ id: c.id, ...mudanca });
      setEdits((e) => { const { [c.id]: _, ...resto } = e; return resto; });
      onMudou();
    } catch (e: any) { toast.error(e?.message ?? String(e)); }
    setSalvando(null);
  }

  async function remover(c: Categoria) {
    if (usos.get(c.id)) return toast.error("Essa categoria tem lançamentos. Desative em vez de excluir.");
    try { await excluirCategoria(c.id); toast.success("Categoria excluída"); onMudou(); } catch (e: any) { toast.error(e?.message ?? String(e)); }
  }

  const bloco = (tipo: TipoLanc) => categorias.filter((c) => c.tipo === tipo);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-3">
      <ChartCard className="xl:col-span-3" titulo="Categorias" subtitulo="O plano de contas: cada categoria cai num grupo da DRE">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border p-2">
            <Select value={nova.tipo} onValueChange={(v) => setNova({ ...nova, tipo: v as TipoLanc })}>
              <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="entrada">Entrada</SelectItem>
                <SelectItem value="saida">Saída</SelectItem>
              </SelectContent>
            </Select>
            <Input value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} placeholder="Nome da nova categoria" className="h-8 flex-1 min-w-[160px] text-xs" />
            {nova.tipo === "saida" && (
              <Select value={nova.grupo} onValueChange={(v) => setNova({ ...nova, grupo: v as Grupo })}>
                <SelectTrigger className="h-8 w-48 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(GRUPOS) as Grupo[]).filter((g) => g !== "receita").map((g) => <SelectItem key={g} value={g}>{GRUPOS[g].nome}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Button size="sm" className="h-8 gap-1 text-xs" onClick={criar} disabled={salvando === "nova"}>
              {salvando === "nova" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Adicionar
            </Button>
          </div>

          {(["entrada", "saida"] as TipoLanc[]).map((tipo) => (
            <div key={tipo}>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 inline-flex items-center gap-1.5">
                {tipo === "entrada" ? <ArrowUpCircle className="h-3.5 w-3.5 text-success" /> : <ArrowDownCircle className="h-3.5 w-3.5 text-destructive" />}
                {tipo === "entrada" ? "Entradas" : "Saídas"}
              </p>
              <div className="divide-y divide-border/60 rounded-lg border border-border">
                {bloco(tipo).map((c) => {
                  const e = edits[c.id] ?? {};
                  const nome = e.nome ?? c.nome;
                  const grupo = (e.grupo ?? c.grupo) as Grupo;
                  const mudou = nome !== c.nome || grupo !== c.grupo;
                  return (
                    <div key={c.id} className="flex flex-wrap items-center gap-2 px-2.5 py-1.5">
                      <Input value={nome} onChange={(ev) => setEdits({ ...edits, [c.id]: { ...e, nome: ev.target.value } })}
                        className="h-7 flex-1 min-w-[150px] text-xs border-transparent bg-transparent hover:border-border focus:border-border" />
                      {tipo === "saida" ? (
                        <Select value={grupo} onValueChange={(v) => setEdits({ ...edits, [c.id]: { ...e, grupo: v as Grupo } })}>
                          <SelectTrigger className="h-7 w-44 text-[11px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(Object.keys(GRUPOS) as Grupo[]).filter((g) => g !== "receita").map((g) => <SelectItem key={g} value={g}>{GRUPOS[g].nome}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      ) : <span className="w-44 text-[11px] text-muted-foreground px-2">Receitas</span>}
                      <span className="w-16 text-right text-[11px] text-muted-foreground tabular-nums">{usos.get(c.id) ?? 0} lanç.</span>
                      <Switch checked={c.ativo} onCheckedChange={(v) => salvar(c, { ativo: v })} title={c.ativo ? "Ativa" : "Desativada"} />
                      {mudou ? (
                        <Button size="icon" className="h-7 w-7" disabled={salvando === c.id} onClick={() => salvar(c, { nome: nome.trim(), grupo })} title="Salvar">
                          {salvando === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        </Button>
                      ) : (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => remover(c)} title="Excluir">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </ChartCard>

      <ChartCard className="xl:col-span-2" titulo="Fontes de dados" subtitulo="O que vai alimentar o Financeiro sozinho — vamos ligando uma por vez">
        <ul className="space-y-2">
          <li className="flex items-start gap-3 rounded-lg border border-success/40 bg-success/5 p-2.5">
            <div className="h-8 w-8 rounded-md bg-success/15 text-success flex items-center justify-center shrink-0"><Plug className="h-4 w-4" /></div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-card-foreground">Lançamento manual</p>
                <span className="text-[10px] font-bold text-success">ATIVO</span>
              </div>
              <p className="text-[11px] text-muted-foreground">Qualquer entrada ou saída pelo botão "Novo lançamento".</p>
            </div>
          </li>
          {FONTES.map((f) => (
            <li key={f.nome} className="flex items-start gap-3 rounded-lg border border-border p-2.5">
              <div className="h-8 w-8 rounded-md bg-muted text-muted-foreground flex items-center justify-center shrink-0"><f.icone className="h-4 w-4" /></div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-card-foreground">{f.nome}</p>
                  <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap">A CONFIGURAR</span>
                </div>
                <p className="text-[11px] text-muted-foreground">{f.desc}</p>
                <p className="text-[10px] text-primary mt-0.5">→ {f.destino}</p>
              </div>
            </li>
          ))}
        </ul>
      </ChartCard>
    </div>
  );
}
