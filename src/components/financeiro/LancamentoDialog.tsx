// Formulário de criar/editar lançamento (entrada ou saída).
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, ArrowUpCircle, ArrowDownCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { type Categoria, type Lancamento, type TipoLanc, hojeSP, salvarLancamento } from "@/lib/financeiro";

type Form = {
  id?: string;
  tipo: TipoLanc;
  descricao: string;
  valor: string;
  pais: "BR" | "MX" | "GERAL";
  categoria_id: string;
  data: string;
  vencimento: string;
  status: "pago" | "pendente";
  data_pagamento: string;
  forma_pagamento: string;
  contraparte: string;
  observacoes: string;
};

const vazio = (tipo: TipoLanc, pais: "BR" | "MX" | "GERAL"): Form => ({
  tipo, descricao: "", valor: "", pais, categoria_id: "", data: hojeSP(), vencimento: "",
  status: "pago", data_pagamento: "", forma_pagamento: "", contraparte: "", observacoes: "",
});

interface Props {
  aberto: boolean;
  inicial: Partial<Lancamento> | null; // null = novo
  tipoPadrao: TipoLanc;
  paisPadrao: "BR" | "MX" | "GERAL";
  categorias: Categoria[];
  onFechar: () => void;
  onSalvo: () => void;
}

export function LancamentoDialog({ aberto, inicial, tipoPadrao, paisPadrao, categorias, onFechar, onSalvo }: Props) {
  const [f, setF] = useState<Form>(vazio(tipoPadrao, paisPadrao));
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    if (inicial) {
      setF({
        id: inicial.id,
        tipo: inicial.tipo ?? tipoPadrao,
        descricao: inicial.descricao ?? "",
        valor: inicial.valor != null ? String(inicial.valor).replace(".", ",") : "",
        pais: (inicial.pais as "BR" | "MX") ?? "GERAL",
        categoria_id: inicial.categoria_id ?? "",
        data: inicial.data ?? hojeSP(),
        vencimento: inicial.vencimento ?? "",
        status: inicial.status ?? "pago",
        data_pagamento: inicial.data_pagamento ?? "",
        forma_pagamento: inicial.forma_pagamento ?? "",
        contraparte: inicial.contraparte ?? "",
        observacoes: inicial.observacoes ?? "",
      });
    } else setF(vazio(tipoPadrao, paisPadrao));
  }, [aberto, inicial, tipoPadrao, paisPadrao]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const cats = categorias.filter((c) => c.tipo === f.tipo && (c.ativo || c.id === f.categoria_id));
  const moeda = f.pais === "MX" ? "MXN" : "BRL";

  async function salvar() {
    const valor = Number(f.valor.replace(/\./g, "").replace(",", "."));
    if (!f.descricao.trim()) return toast.error("Informe a descrição.");
    if (!(valor >= 0) || f.valor.trim() === "") return toast.error("Informe um valor válido.");
    if (!f.data) return toast.error("Informe a data.");
    setSalvando(true);
    try {
      await salvarLancamento({
        id: f.id,
        tipo: f.tipo,
        descricao: f.descricao.trim(),
        valor,
        moeda,
        pais: f.pais === "GERAL" ? null : f.pais,
        categoria_id: f.categoria_id || null,
        data: f.data,
        vencimento: f.vencimento || null,
        status: f.status,
        data_pagamento: f.status === "pago" ? (f.data_pagamento || f.data) : null,
        forma_pagamento: f.forma_pagamento.trim() || null,
        contraparte: f.contraparte.trim() || null,
        observacoes: f.observacoes.trim() || null,
      });
      toast.success(f.id ? "Lançamento atualizado" : "Lançamento criado");
      onSalvo();
      onFechar();
    } catch (e: any) {
      toast.error(`Erro ao salvar: ${e?.message ?? e}`);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{f.id ? "Editar lançamento" : "Novo lançamento"}</DialogTitle>
          <DialogDescription>Entradas e saídas do caixa da operação.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          {([["entrada", "Entrada", ArrowUpCircle, "text-success border-success/50 bg-success/10"],
            ["saida", "Saída", ArrowDownCircle, "text-destructive border-destructive/50 bg-destructive/10"]] as const).map(([t, l, I, ativo]) => (
            <button key={t} type="button" onClick={() => setF((x) => ({ ...x, tipo: t, categoria_id: x.tipo === t ? x.categoria_id : "" }))}
              className={cn("h-10 rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors",
                f.tipo === t ? ativo : "border-border text-muted-foreground hover:text-foreground")}>
              <I className="h-4 w-4" /> {l}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-6 gap-3">
          <div className="col-span-6 space-y-1">
            <Label className="text-xs">Descrição</Label>
            <Input value={f.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder={f.tipo === "saida" ? "Ex.: Anúncios Meta – semana 51" : "Ex.: Vendas do dia"} />
          </div>
          <div className="col-span-3 space-y-1">
            <Label className="text-xs">Valor ({moeda})</Label>
            <Input inputMode="decimal" value={f.valor} onChange={(e) => set("valor", e.target.value)} placeholder="0,00" />
          </div>
          <div className="col-span-3 space-y-1">
            <Label className="text-xs">País / caixa</Label>
            <Select value={f.pais} onValueChange={(v) => set("pais", v as Form["pais"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="BR">🇧🇷 Brasil (R$)</SelectItem>
                <SelectItem value="MX">🇲🇽 México (MXN)</SelectItem>
                <SelectItem value="GERAL">🏢 Geral da empresa (R$)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-6 space-y-1">
            <Label className="text-xs">Categoria</Label>
            <Select value={f.categoria_id || "none"} onValueChange={(v) => set("categoria_id", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Escolha a categoria" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem categoria</SelectItem>
                {cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-3 space-y-1">
            <Label className="text-xs">Data (competência)</Label>
            <Input type="date" value={f.data} onChange={(e) => set("data", e.target.value)} />
          </div>
          <div className="col-span-3 space-y-1">
            <Label className="text-xs">Vencimento</Label>
            <Input type="date" value={f.vencimento} onChange={(e) => set("vencimento", e.target.value)} />
          </div>
          <div className="col-span-3 space-y-1">
            <Label className="text-xs">Situação</Label>
            <Select value={f.status} onValueChange={(v) => set("status", v as Form["status"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pago">{f.tipo === "entrada" ? "Recebido" : "Pago"}</SelectItem>
                <SelectItem value="pendente">{f.tipo === "entrada" ? "A receber" : "A pagar"}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-3 space-y-1">
            <Label className="text-xs">{f.tipo === "entrada" ? "Data do recebimento" : "Data do pagamento"}</Label>
            <Input type="date" value={f.status === "pago" ? (f.data_pagamento || f.data) : ""} disabled={f.status !== "pago"}
              onChange={(e) => set("data_pagamento", e.target.value)} />
          </div>
          <div className="col-span-3 space-y-1">
            <Label className="text-xs">{f.tipo === "entrada" ? "Cliente / origem" : "Fornecedor"}</Label>
            <Input value={f.contraparte} onChange={(e) => set("contraparte", e.target.value)} placeholder={f.tipo === "saida" ? "Ex.: Meta, SuperFrete" : ""} />
          </div>
          <div className="col-span-3 space-y-1">
            <Label className="text-xs">Forma de pagamento</Label>
            <Input value={f.forma_pagamento} onChange={(e) => set("forma_pagamento", e.target.value)} placeholder="Pix, cartão, boleto..." />
          </div>
          <div className="col-span-6 space-y-1">
            <Label className="text-xs">Observações</Label>
            <Textarea rows={2} value={f.observacoes} onChange={(e) => set("observacoes", e.target.value)} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onFechar}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando}>
            {salvando && <Loader2 className="h-4 w-4 animate-spin mr-1" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
