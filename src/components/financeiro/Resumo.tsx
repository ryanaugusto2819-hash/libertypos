// Resumo do período: caixa (entrou, saiu, saldo), vendas e lucro estimado x real.
import { ArrowDownCircle, ArrowUpCircle, Wallet, ShoppingCart, Target, Megaphone, Info } from "lucide-react";
import { StatCard, ChartCard, Ranking } from "@/components/dashboard/ui";
import { cn } from "@/lib/utils";
import { type Resumo as R, pct } from "@/lib/financeiro";

const VERDE = "152 69% 45%";
const VERMELHO = "0 84% 60%";
const AZUL = "212 80% 58%";
const ROXO = "258 90% 66%";
const LARANJA = "24 90% 55%";

function Linha({ rotulo, valor, sinal, forte, sub, cor }: {
  rotulo: string; valor: string; sinal?: "+" | "−" | "="; forte?: boolean; sub?: string; cor?: "verde" | "vermelho";
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 py-1.5", forte && "border-t border-border mt-1 pt-2.5")}>
      <div className="min-w-0">
        <p className={cn("text-xs truncate", forte ? "font-bold text-card-foreground" : "text-muted-foreground")}>
          {sinal && <span className="inline-block w-4 font-semibold">{sinal}</span>}{rotulo}
        </p>
        {sub && <p className="text-[10px] text-muted-foreground/80 pl-4">{sub}</p>}
      </div>
      <span className={cn("tabular-nums shrink-0", forte ? "text-base font-bold" : "text-xs font-semibold text-card-foreground",
        cor === "verde" && "text-success", cor === "vermelho" && "text-destructive")}>
        {valor}
      </span>
    </div>
  );
}

export function Resumo({ r, moeda, taxaReal, onEditarTaxa }: {
  r: R;
  moeda: (n: number) => string;
  taxaReal: { taxa: number; pedidos: number } | null;
  onEditarTaxa: () => void;
}) {
  const custosLucro = r.saidasPorCategoria.filter((c) => c.conta_no_lucro);
  const corLucro = (n: number): "verde" | "vermelho" => (n >= 0 ? "verde" : "vermelho");

  return (
    <div className="space-y-3">
      {/* Caixa */}
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2 px-1">Caixa do período</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard titulo="Entrou no caixa" valor={moeda(r.entradas)} icone={ArrowUpCircle} cor={VERDE}
            detalhe="Soma das entradas lançadas" />
          <StatCard titulo="Saiu do caixa" valor={moeda(r.saidas)} icone={ArrowDownCircle} cor={VERMELHO}
            detalhe={r.retiradas ? `inclui ${moeda(r.retiradas)} de retiradas` : "Soma das saídas lançadas"} />
          <StatCard titulo="Saldo (entrou − saiu)" valor={moeda(r.saldo)} icone={Wallet} cor={r.saldo >= 0 ? VERDE : VERMELHO} destaque
            detalhe={r.saldo >= 0 ? "Sobrou dinheiro no período" : "Saiu mais do que entrou"} />
        </div>
      </div>

      {/* Vendas */}
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2 px-1">Vendas do período</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard titulo="Faturamento (pedidos feitos)" valor={moeda(r.faturamento)} icone={ShoppingCart} cor={ROXO}
            detalhe={`${r.pedidos} pedido(s) · ticket médio ${moeda(r.ticketMedio)}`}
            dica="Soma do valor de todos os pedidos que entraram no período, menos os cancelados. Ainda não é dinheiro no bolso." />
          <StatCard titulo={`Recebimento estimado (${pct(r.taxa)})`} valor={moeda(r.recebimentoEstimado)} icone={Target} cor={AZUL}
            detalhe={taxaReal ? `taxa real recente: ${pct(taxaReal.taxa)}` : "quanto do faturamento deve ser pago"}
            dica="Faturamento × taxa de recebimento estimada. Ajuste a taxa em Configurações." />
          <StatCard titulo="Gasto com tráfego" valor={moeda(r.trafego)} icone={Megaphone} cor={LARANJA}
            detalhe={r.roas ? `ROAS ${r.roas.toFixed(2).replace(".", ",")}x · ${moeda(r.custoTrafegoPorPedido ?? 0)} por pedido` : "lance na categoria Tráfego"}
            dica="ROAS = faturamento ÷ tráfego. Custo por pedido = tráfego ÷ nº de pedidos." />
        </div>
      </div>

      {/* Lucro */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <ChartCard titulo="Lucro estimado" subtitulo="Pelo faturamento e pela taxa de recebimento que a gente espera"
          acoes={<button onClick={onEditarTaxa} className="text-[11px] text-primary hover:underline shrink-0">Ajustar taxa</button>}>
          <Linha rotulo="Faturamento" valor={moeda(r.faturamento)} />
          <Linha rotulo={`Recebimento estimado (${pct(r.taxa)} do faturamento)`} valor={moeda(r.recebimentoEstimado)} sinal="=" />
          {custosLucro.map((c) => <Linha key={c.nome} rotulo={c.nome} valor={moeda(c.valor)} sinal="−" />)}
          {!custosLucro.length && <Linha rotulo="Custos (nenhuma saída lançada)" valor={moeda(0)} sinal="−" />}
          <Linha rotulo="Lucro estimado" valor={moeda(r.lucroEstimado)} forte cor={corLucro(r.lucroEstimado)}
            sub={r.margemEstimada !== null ? `margem de ${pct(r.margemEstimada)} sobre o recebimento estimado` : undefined} />
        </ChartCard>

        <ChartCard titulo="Lucro real" subtitulo="Pelo dinheiro que realmente entrou no caixa">
          <Linha rotulo="Entrou no caixa" valor={moeda(r.entradas)} />
          {custosLucro.map((c) => <Linha key={c.nome} rotulo={c.nome} valor={moeda(c.valor)} sinal="−" />)}
          {!custosLucro.length && <Linha rotulo="Custos (nenhuma saída lançada)" valor={moeda(0)} sinal="−" />}
          <Linha rotulo="Lucro real" valor={moeda(r.lucroReal)} forte cor={corLucro(r.lucroReal)}
            sub={r.margemReal !== null ? `margem de ${pct(r.margemReal)} sobre o que entrou` : undefined} />
          {r.faturamento > 0 && (
            <p className="text-[11px] text-muted-foreground mt-2">
              Do faturamento do período, {pct((r.entradas / r.faturamento) * 100)} já entrou no caixa.
            </p>
          )}
        </ChartCard>
      </div>

      {(r.retiradas > 0 || Math.abs(r.recebidoNosPedidos - r.entradas) > 0.5) && (
        <div className="panel p-3 flex gap-2 text-[11px] text-muted-foreground">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {r.retiradas > 0 && <p>Retiradas dos sócios ({moeda(r.retiradas)}) saem do caixa, mas não entram no cálculo do lucro.</p>}
            {Math.abs(r.recebidoNosPedidos - r.entradas) > 0.5 && (
              <p>Conferência: os pedidos marcados como <strong>pagos</strong> neste período somam {moeda(r.recebidoNosPedidos)}; as entradas lançadas somam {moeda(r.entradas)}.</p>
            )}
          </div>
        </div>
      )}

      <ChartCard titulo="Para onde foi o dinheiro" subtitulo="Saídas do período por categoria">
        <Ranking semQtd formatar={moeda} vazio="Nenhuma saída lançada no período."
          itens={r.saidasPorCategoria.map((c) => ({ nome: c.nome, valor: c.valor, qtd: 0 }))} />
      </ChartCard>
    </div>
  );
}
