import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Truck, Loader2, Wallet, MapPin, Save, Trash2, Plus, AlertTriangle, RefreshCw } from "lucide-react";
import { superfrete, type ProdutoFrete } from "@/lib/superfrete";

type Linha = Omit<ProdutoFrete, "altura" | "largura" | "comprimento" | "peso" | "valor_declarado"> & {
  altura: string; largura: string; comprimento: string; peso: string; valor_declarado: string;
  salvo: boolean;
};

const vazio = (produto = ""): Linha => ({
  produto, altura: "", largura: "", comprimento: "", peso: "", valor_declarado: "", salvo: false,
});

export default function SuperFreteConfig() {
  const [conta, setConta] = useState<{ saldo: number; origem: any } | null>(null);
  const [erroConta, setErroConta] = useState<string | null>(null);
  const [carregandoConta, setCarregandoConta] = useState(true);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [salvando, setSalvando] = useState<string | null>(null);

  async function carregarConta() {
    setCarregandoConta(true);
    setErroConta(null);
    try {
      setConta(await superfrete("saldo"));
    } catch (e) {
      setConta(null);
      setErroConta(e instanceof Error ? e.message : String(e));
    } finally {
      setCarregandoConta(false);
    }
  }

  async function carregarProdutos() {
    const [{ data: medidas }, { data: peds }] = await Promise.all([
      (supabase as any).from("produtos_frete").select("*").order("produto"),
      supabase.from("pedidos").select("produto").eq("pais", "BR").limit(1000),
    ]);
    const cadastradas: Linha[] = (medidas ?? []).map((m: any) => ({
      id: m.id, produto: m.produto,
      altura: String(m.altura), largura: String(m.largura), comprimento: String(m.comprimento),
      peso: String(m.peso), valor_declarado: m.valor_declarado != null ? String(m.valor_declarado) : "",
      salvo: true,
    }));
    const nomes = new Set(cadastradas.map((l) => l.produto));
    const faltando = [...new Set((peds ?? []).map((p: any) => p.produto).filter(Boolean))]
      .filter((p) => !nomes.has(p as string))
      .map((p) => vazio(p as string));
    setLinhas([...faltando, ...cadastradas]);
  }

  useEffect(() => {
    carregarConta();
    carregarProdutos();
  }, []);

  const pendentes = useMemo(() => linhas.filter((l) => !l.salvo).length, [linhas]);

  function muda(i: number, campo: keyof Linha, valor: string) {
    setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, [campo]: valor, salvo: false } : l)));
  }

  async function salvar(i: number) {
    const l = linhas[i];
    const num = (s: string) => Number(String(s).replace(",", "."));
    const reg = {
      produto: l.produto.trim(),
      altura: num(l.altura), largura: num(l.largura), comprimento: num(l.comprimento), peso: num(l.peso),
      valor_declarado: l.valor_declarado.trim() ? num(l.valor_declarado) : null,
    };
    if (!reg.produto) return toast.error("Informe o nome do produto.");
    if ([reg.altura, reg.largura, reg.comprimento, reg.peso].some((n) => !(n > 0))) {
      return toast.error("Preencha altura, largura, comprimento e peso com números maiores que zero.");
    }
    setSalvando(l.produto);
    const { error } = await (supabase as any).from("produtos_frete").upsert(reg, { onConflict: "produto" });
    setSalvando(null);
    if (error) return toast.error(`Erro ao salvar: ${error.message}`);
    toast.success(`Medidas de "${reg.produto}" salvas`);
    carregarProdutos();
  }

  async function remover(i: number) {
    const l = linhas[i];
    if (l.id) {
      const { error } = await (supabase as any).from("produtos_frete").delete().eq("id", l.id);
      if (error) return toast.error(error.message);
    }
    setLinhas((ls) => ls.filter((_, j) => j !== i));
  }

  const o = conta?.origem;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Truck className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <CardTitle className="text-lg">SuperFrete</CardTitle>
            <CardDescription>
              Cotação, etiqueta paga com o saldo da SuperFrete e rastreio automático dos pedidos do Brasil.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={carregarConta} disabled={carregandoConta} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${carregandoConta ? "animate-spin" : ""}`} /> Atualizar
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Conta */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border p-3 flex items-center gap-3">
            <Wallet className="h-4 w-4 text-success shrink-0" />
            <div>
              <p className="text-[11px] text-muted-foreground">Saldo na SuperFrete</p>
              <p className="text-lg font-bold">
                {carregandoConta ? "…" : conta ? `R$ ${conta.saldo.toFixed(2).replace(".", ",")}` : "—"}
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-border p-3 flex items-center gap-3">
            <MapPin className="h-4 w-4 text-primary shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Endereço de origem (remetente)</p>
              <p className="text-sm font-medium truncate">
                {carregandoConta ? "…" : o ? `${o.address}, ${o.number ?? "s/n"} — ${o.city}/${o.state} · CEP ${o.postal_code}` : "—"}
              </p>
            </div>
          </div>
        </div>

        {erroConta && (
          <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm flex gap-2">
            <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{erroConta}</p>
              {erroConta.includes("endereço") && (
                <p className="text-muted-foreground text-xs mt-1">
                  Entre no painel da SuperFrete, cadastre o endereço de onde os pacotes saem e marque como padrão. Depois clique em Atualizar.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Medidas */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-sm">Medidas dos produtos</p>
              <p className="text-xs text-muted-foreground">
                Medidas de <b>1 unidade embalada</b>. Para pedidos com mais unidades a SuperFrete calcula a caixa sozinha.
                {pendentes > 0 && <span className="text-warning font-semibold"> · {pendentes} produto(s) sem medida salva</span>}
              </p>
            </div>
            <Button size="sm" variant="outline" className="gap-1" onClick={() => setLinhas((ls) => [vazio(), ...ls])}>
              <Plus className="h-3.5 w-3.5" /> Produto
            </Button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="text-left p-2 font-semibold">Produto (igual ao do pedido)</th>
                  <th className="p-2 font-semibold">Altura (cm)</th>
                  <th className="p-2 font-semibold">Largura (cm)</th>
                  <th className="p-2 font-semibold">Compr. (cm)</th>
                  <th className="p-2 font-semibold">Peso (kg)</th>
                  <th className="p-2 font-semibold">Valor decl. (R$)</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {linhas.length === 0 && (
                  <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">Nenhum produto do Brasil ainda.</td></tr>
                )}
                {linhas.map((l, i) => (
                  <tr key={(l.id ?? "novo") + i} className="border-t border-border">
                    <td className="p-1.5 min-w-[220px]">
                      <Input value={l.produto} onChange={(e) => muda(i, "produto", e.target.value)} disabled={!!l.id} className="h-8 text-xs" />
                    </td>
                    {(["altura", "largura", "comprimento", "peso", "valor_declarado"] as const).map((c) => (
                      <td key={c} className="p-1.5 w-24">
                        <Input
                          inputMode="decimal"
                          value={l[c]}
                          placeholder={c === "valor_declarado" ? "opcional" : c === "peso" ? "0,3" : "10"}
                          onChange={(e) => muda(i, c, e.target.value)}
                          className="h-8 text-xs text-center"
                        />
                      </td>
                    ))}
                    <td className="p-1.5 whitespace-nowrap">
                      <Button size="icon" variant={l.salvo ? "ghost" : "default"} className="h-8 w-8" onClick={() => salvar(i)} disabled={salvando === l.produto} title="Salvar">
                        {salvando === l.produto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => remover(i)} title="Remover">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground">
            O valor declarado só é usado quando o pedido tem CPF/CNPJ (declaração de conteúdo dos Correios).
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
