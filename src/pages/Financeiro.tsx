// Financeiro: caixa, faturamento, lucro estimado e real, e o relatório de entradas e saídas (só administradores).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { format } from "date-fns";
import { ArrowDownCircle, ArrowUpCircle, CalendarIcon, LayoutDashboard, Loader2, Plus, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useCountry } from "@/contexts/CountryContext";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { type Periodo, somaDias } from "@/components/dashboard/metrics";
import {
  type Categoria, type Lancamento, type Pais, type PedidoFin, type TipoLanc, MOEDA, calcularResumo, carregarCategorias,
  carregarLancamentos, carregarPedidos, carregarTaxa, dataBR, formatarMoeda, hojeSP, taxaRealHistorica,
} from "@/lib/financeiro";
import { Resumo } from "@/components/financeiro/Resumo";
import { Movimentos } from "@/components/financeiro/Movimentos";
import { MovimentoDialog } from "@/components/financeiro/MovimentoDialog";
import { Configuracoes } from "@/components/financeiro/Configuracoes";

type Aba = "resumo" | "entradas" | "saidas" | "config";
type Filtro = "hoje" | "ontem" | "7" | "30" | "mes" | "mes_passado" | "90" | "ano" | "custom";

const ROTULOS: Record<Filtro, string> = {
  hoje: "Hoje",
  ontem: "Ontem",
  "7": "Últimos 7 dias",
  "30": "Últimos 30 dias",
  mes: "Este mês",
  mes_passado: "Mês passado",
  "90": "Últimos 90 dias",
  ano: "Este ano",
  custom: "Personalizado",
};

const ABAS: [Aba, string, typeof LayoutDashboard][] = [
  ["resumo", "Resumo", LayoutDashboard],
  ["entradas", "Entradas", ArrowUpCircle],
  ["saidas", "Saídas", ArrowDownCircle],
  ["config", "Configurações", Settings2],
];

function calcularPeriodo(f: Filtro, hoje: string, ini?: Date, fim?: Date): Periodo {
  const [y, m] = [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7))];
  const mm = (n: number) => String(n).padStart(2, "0");
  switch (f) {
    case "hoje": return { inicio: hoje, fim: hoje };
    case "ontem": { const d = somaDias(hoje, -1); return { inicio: d, fim: d }; }
    case "mes": return { inicio: `${y}-${mm(m)}-01`, fim: hoje };
    case "mes_passado": {
      const fimAnt = somaDias(`${y}-${mm(m)}-01`, -1);
      return { inicio: `${fimAnt.slice(0, 7)}-01`, fim: fimAnt };
    }
    case "ano": return { inicio: `${y}-01-01`, fim: hoje };
    case "custom": {
      if (!ini || !fim) return { inicio: `${y}-${mm(m)}-01`, fim: hoje };
      const a = format(ini, "yyyy-MM-dd"), b = format(fim, "yyyy-MM-dd");
      return a <= b ? { inicio: a, fim: b } : { inicio: b, fim: a };
    }
    default: return { inicio: somaDias(hoje, -(Number(f) - 1)), fim: hoje };
  }
}

const Financeiro = () => {
  const { isAdmin, loading: carregandoAuth, user, role } = useAuth();
  const { country } = useCountry();
  const [aba, setAba] = useState<Aba>(() => {
    const a = localStorage.getItem("fin-aba-v2") as Aba;
    return ABAS.some(([x]) => x === a) ? a : "resumo";
  });
  const [pais, setPais] = useState<Pais>(country === "BR" ? "BR" : "MX");
  const [filtro, setFiltro] = useState<Filtro>("mes");
  const [ini, setIni] = useState<Date | undefined>();
  const [fim, setFim] = useState<Date | undefined>();
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lancs, setLancs] = useState<Lancamento[]>([]);
  const [pedidos, setPedidos] = useState<PedidoFin[]>([]);
  const [taxa, setTaxa] = useState(50);
  const [carregando, setCarregando] = useState(true);
  const [dialogo, setDialogo] = useState<{ aberto: boolean; tipo: TipoLanc; inicial: Lancamento | null }>({ aberto: false, tipo: "saida", inicial: null });

  useEffect(() => { localStorage.setItem("fin-aba-v2", aba); }, [aba]);
  useEffect(() => { if (country === "BR" || country === "MX") setPais(country); }, [country]);

  const recarregar = useCallback(async () => {
    try {
      const [c, l, p, t] = await Promise.all([carregarCategorias(), carregarLancamentos(pais), carregarPedidos(pais), carregarTaxa(pais)]);
      setCategorias(c);
      setLancs(l);
      setPedidos(p);
      setTaxa(t);
    } catch (e) {
      console.error(e);
      toast.error("Falha ao carregar o financeiro");
    } finally {
      setCarregando(false);
    }
  }, [pais]);

  useEffect(() => {
    if (!isAdmin) return;
    setCarregando(true);
    recarregar();
  }, [isAdmin, recarregar]);

  const hoje = hojeSP();
  const periodo = useMemo(() => calcularPeriodo(filtro, hoje, ini, fim), [filtro, hoje, ini, fim]);
  const resumo = useMemo(() => calcularResumo(lancs, pedidos, categorias, periodo, taxa), [lancs, pedidos, categorias, periodo, taxa]);
  const taxaReal = useMemo(() => taxaRealHistorica(pedidos, hoje), [pedidos, hoje]);
  const moeda = (n: number) => formatarMoeda(n, MOEDA[pais]);

  // O cargo chega um instante depois do login: espera antes de decidir se pode ver a página
  if (carregandoAuth || (user && role === null)) {
    return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }
  if (!isAdmin) return <Navigate to="/" replace />;

  const novo = (tipo: TipoLanc) => setDialogo({ aberto: true, tipo, inicial: null });
  const editar = (l: Lancamento) => setDialogo({ aberto: true, tipo: l.tipo, inicial: l });

  return (
    <div className="space-y-3">
      {/* Barra única: abas, país, período e ação */}
      <div className="panel p-2.5 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg bg-background/60 border border-border p-0.5 overflow-x-auto">
          {ABAS.map(([a, l, I]) => (
            <button key={a} onClick={() => setAba(a)}
              className={cn("px-3 h-8 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap",
                aba === a ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground")}>
              <I className="h-3.5 w-3.5" /> {l}
            </button>
          ))}
        </div>

        <div className="flex items-center rounded-lg bg-background/60 border border-border p-0.5">
          {(["MX", "BR"] as Pais[]).map((p) => (
            <button key={p} onClick={() => setPais(p)} title={p === "MX" ? "México · valores em MXN" : "Brasil · valores em R$"}
              className={cn("px-2.5 h-8 rounded-md text-xs font-semibold transition-colors",
                pais === p ? "bg-secondary text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {p === "MX" ? "🇲🇽 MXN" : "🇧🇷 R$"}
            </button>
          ))}
        </div>

        {aba !== "config" && (
          <>
            <Select value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
              <SelectTrigger className="h-9 w-40 text-xs bg-background/40"><CalendarIcon className="h-3.5 w-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(ROTULOS) as Filtro[]).map((f) => <SelectItem key={f} value={f}>{ROTULOS[f]}</SelectItem>)}
              </SelectContent>
            </Select>
            {filtro === "custom" && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="sm" variant="outline" className="h-9 text-xs gap-1 bg-background/40">
                    <CalendarIcon className="h-3 w-3" />
                    {ini && fim ? `${format(ini, "dd/MM/yy")} - ${format(fim, "dd/MM/yy")}` : "Escolher datas"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-4 space-y-3" align="start">
                  <p className="text-xs font-medium text-muted-foreground">Data início</p>
                  <Calendar mode="single" selected={ini} onSelect={setIni} initialFocus className="p-3 pointer-events-auto" />
                  <p className="text-xs font-medium text-muted-foreground">Data fim</p>
                  <Calendar mode="single" selected={fim} onSelect={setFim} className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
            )}
            <span className="hidden md:inline text-[11px] text-muted-foreground">{dataBR(periodo.inicio)} – {dataBR(periodo.fim)}</span>
          </>
        )}

        <div className="flex-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="h-9 gap-1.5 text-xs"><Plus className="h-4 w-4" /> Lançar</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => novo("saida")}><ArrowDownCircle className="h-4 w-4 mr-2 text-destructive" /> Saída (gasto)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => novo("entrada")}><ArrowUpCircle className="h-4 w-4 mr-2 text-success" /> Entrada (recebimento)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {carregando ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground font-medium">Carregando financeiro...</span>
        </div>
      ) : (
        <>
          {aba === "resumo" && (
            <div className="space-y-3">
              {!lancs.length && (
                <div className="panel p-4 flex flex-wrap items-center gap-3 border-primary/30 bg-gradient-to-r from-primary/10 to-transparent">
                  <div className="flex-1 min-w-[220px]">
                    <p className="text-sm font-bold text-card-foreground">Ainda não há entradas nem saídas lançadas</p>
                    <p className="text-xs text-muted-foreground">
                      O faturamento já vem dos pedidos. Lance os gastos (tráfego, taxas, frete...) e os recebimentos à mão ou pelo bot do Grok.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => novo("saida")}><ArrowDownCircle className="h-4 w-4" /> Lançar saída</Button>
                  <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => novo("entrada")}><ArrowUpCircle className="h-4 w-4" /> Lançar entrada</Button>
                </div>
              )}
              <Resumo r={resumo} lancs={lancs} categorias={categorias} periodo={periodo} moeda={moeda} codigoMoeda={MOEDA[pais]}
                taxaReal={taxaReal} onEditarTaxa={() => setAba("config")} onVerTudo={() => setAba("saidas")} />
            </div>
          )}
          {(aba === "entradas" || aba === "saidas") && (
            <Movimentos tipo={aba === "entradas" ? "entrada" : "saida"} lancs={lancs} categorias={categorias} pedidos={pedidos}
              periodo={periodo} moeda={moeda} onNovo={() => novo(aba === "entradas" ? "entrada" : "saida")} onEditar={editar} onMudou={recarregar} />
          )}
          {aba === "config" && <Configuracoes pais={pais} taxa={taxa} taxaReal={taxaReal} categorias={categorias} onMudou={recarregar} />}
        </>
      )}

      <MovimentoDialog aberto={dialogo.aberto} tipo={dialogo.tipo} inicial={dialogo.inicial} pais={pais} categorias={categorias}
        pedidos={pedidos} onFechar={() => setDialogo((d) => ({ ...d, aberto: false }))} onSalvo={recarregar} />
    </div>
  );
};

export default Financeiro;
