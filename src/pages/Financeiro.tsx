// Financeiro: entradas, saídas, indicadores e relatórios da operação (só administradores).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { format } from "date-fns";
import {
  CalendarIcon, Loader2, Plus, LayoutDashboard, List, FileBarChart, Settings2, ArrowUpCircle, ArrowDownCircle, Wallet,
} from "lucide-react";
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
  type Categoria, type Lancamento, type Regime, type TipoLanc, type Visao, carregarCategorias, carregarLancamentos, daVisao,
  formatarCurto, formatarMoeda, hojeSP, moedaDaVisao,
} from "@/lib/financeiro";
import { VisaoGeral } from "@/components/financeiro/VisaoGeral";
import { Lancamentos } from "@/components/financeiro/Lancamentos";
import { Relatorios } from "@/components/financeiro/Relatorios";
import { Categorias } from "@/components/financeiro/Categorias";
import { LancamentoDialog } from "@/components/financeiro/LancamentoDialog";

type Aba = "geral" | "lancamentos" | "relatorios" | "config";
type Filtro = "mes" | "mes_passado" | "7" | "30" | "90" | "trimestre" | "ano" | "12m" | "custom";

const ROTULOS: Record<Filtro, string> = {
  mes: "Este mês",
  mes_passado: "Mês passado",
  "7": "Últimos 7 dias",
  "30": "Últimos 30 dias",
  "90": "Últimos 90 dias",
  trimestre: "Este trimestre",
  ano: "Este ano",
  "12m": "Últimos 12 meses",
  custom: "Personalizado",
};

const ABAS: [Aba, string, typeof List][] = [
  ["geral", "Visão geral", LayoutDashboard],
  ["lancamentos", "Lançamentos", List],
  ["relatorios", "Relatórios", FileBarChart],
  ["config", "Categorias e fontes", Settings2],
];

function calcularPeriodo(f: Filtro, hoje: string, ini?: Date, fim?: Date): Periodo {
  const [y, m] = [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7))];
  const mm = (n: number) => String(n).padStart(2, "0");
  switch (f) {
    case "mes": return { inicio: `${y}-${mm(m)}-01`, fim: hoje };
    case "mes_passado": {
      const fimAnt = somaDias(`${y}-${mm(m)}-01`, -1);
      return { inicio: `${fimAnt.slice(0, 7)}-01`, fim: fimAnt };
    }
    case "trimestre": return { inicio: `${y}-${mm(Math.floor((m - 1) / 3) * 3 + 1)}-01`, fim: hoje };
    case "ano": return { inicio: `${y}-01-01`, fim: hoje };
    case "12m": return { inicio: `${m === 12 ? y : y - 1}-${mm((m % 12) + 1)}-01`, fim: hoje };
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
  const [aba, setAba] = useState<Aba>(() => (localStorage.getItem("fin-aba") as Aba) || "geral");
  const [visao, setVisao] = useState<Visao>(country === "MX" ? "MX" : "BR");
  const [filtro, setFiltro] = useState<Filtro>("mes");
  const [ini, setIni] = useState<Date | undefined>();
  const [fim, setFim] = useState<Date | undefined>();
  const [regime, setRegime] = useState<Regime>("competencia");
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lancs, setLancs] = useState<Lancamento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [dialogo, setDialogo] = useState<{ aberto: boolean; inicial: Partial<Lancamento> | null; tipo: TipoLanc }>({ aberto: false, inicial: null, tipo: "saida" });

  useEffect(() => { localStorage.setItem("fin-aba", aba); }, [aba]);
  useEffect(() => { setVisao(country === "MX" ? "MX" : "BR"); }, [country]);

  const recarregar = useCallback(async () => {
    try {
      const [c, l] = await Promise.all([carregarCategorias(), carregarLancamentos()]);
      setCategorias(c);
      setLancs(l);
    } catch (e: any) {
      console.error(e);
      toast.error("Falha ao carregar o financeiro");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { if (isAdmin) recarregar(); }, [isAdmin, recarregar]);

  const hoje = hojeSP();
  const periodo = useMemo(() => calcularPeriodo(filtro, hoje, ini, fim), [filtro, hoje, ini, fim]);
  const daVisaoAtual = useMemo(() => lancs.filter((l) => daVisao(l, visao)), [lancs, visao]);
  const m = moedaDaVisao(visao);
  const moeda = (n: number) => formatarMoeda(n, m);
  const curta = (n: number) => formatarCurto(n, m);

  // O cargo chega um instante depois do login: espera antes de decidir se pode ver a página
  if (carregandoAuth || (user && role === null)) {
    return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }
  if (!isAdmin) return <Navigate to="/" replace />;

  const novo = (tipo: TipoLanc) => setDialogo({ aberto: true, inicial: null, tipo });
  const editar = (l: Lancamento) => setDialogo({ aberto: true, inicial: l, tipo: l.tipo });
  const duplicar = (l: Lancamento) => {
    const { id, created_at, origem, origem_ref, ...resto } = l;
    setDialogo({ aberto: true, inicial: { ...resto, data: hoje, status: "pendente", data_pagamento: null }, tipo: l.tipo });
  };

  return (
    <div className="space-y-3">
      {/* Abas + ação principal */}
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
        <div className="flex-1" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="h-9 gap-1.5 text-xs"><Plus className="h-4 w-4" /> Novo lançamento</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => novo("saida")}><ArrowDownCircle className="h-4 w-4 mr-2 text-destructive" /> Saída (custo, despesa)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => novo("entrada")}><ArrowUpCircle className="h-4 w-4 mr-2 text-success" /> Entrada (receita)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Filtros */}
      {aba !== "config" && (
        <div className="panel p-2.5 flex flex-wrap items-center gap-2">
          <Select value={visao} onValueChange={(v) => setVisao(v as Visao)}>
            <SelectTrigger className="h-9 w-48 text-xs bg-background/40"><Wallet className="h-3.5 w-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="BR">🇧🇷 Brasil (R$)</SelectItem>
              <SelectItem value="MX">🇲🇽 México (MXN)</SelectItem>
              <SelectItem value="TODOS">🌎 Consolidado (em R$)</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
            <SelectTrigger className="h-9 w-44 text-xs bg-background/40"><CalendarIcon className="h-3.5 w-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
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

          {aba !== "relatorios" && (
            <div className="flex items-center rounded-lg bg-background/60 border border-border p-0.5"
              title="Competência: pela data do lançamento. Caixa: pela data em que o dinheiro entrou ou saiu.">
              {([["competencia", "Competência"], ["caixa", "Caixa"]] as [Regime, string][]).map(([r, l]) => (
                <button key={r} onClick={() => setRegime(r)}
                  className={cn("px-3 h-8 rounded-md text-xs font-semibold transition-colors",
                    regime === r ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground")}>
                  {l}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1" />
          <span className="text-[11px] text-muted-foreground">
            {periodo.inicio.split("-").reverse().join("/")} a {periodo.fim.split("-").reverse().join("/")}
          </span>
        </div>
      )}

      {carregando ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground font-medium">Carregando financeiro...</span>
        </div>
      ) : (
        <>
          {!lancs.length && aba !== "config" && (
            <div className="panel p-4 flex flex-wrap items-center gap-3 border-primary/40 bg-gradient-to-r from-primary/10 to-transparent">
              <div className="flex-1 min-w-[220px]">
                <p className="text-sm font-bold text-card-foreground">O Financeiro está pronto para receber dados</p>
                <p className="text-xs text-muted-foreground">
                  Comece lançando custos e entradas à mão. As fontes automáticas (vendas, fretes, anúncios) vamos ligando uma por vez em "Categorias e fontes".
                </p>
              </div>
              <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => novo("saida")}><ArrowDownCircle className="h-4 w-4" /> Lançar uma saída</Button>
              <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => novo("entrada")}><ArrowUpCircle className="h-4 w-4" /> Lançar uma entrada</Button>
            </div>
          )}

          {aba === "geral" && (
            <VisaoGeral lancs={daVisaoAtual} categorias={categorias} periodo={periodo} regime={regime} visao={visao}
              hoje={hoje} moeda={moeda} curta={curta} onEditar={editar} />
          )}
          {aba === "lancamentos" && (
            <Lancamentos lancs={daVisaoAtual} categorias={categorias} periodo={periodo} regime={regime} visao={visao}
              moeda={moeda} onEditar={editar} onDuplicar={duplicar} onMudou={recarregar} />
          )}
          {aba === "relatorios" && (
            <Relatorios lancs={daVisaoAtual} categorias={categorias} periodo={periodo} visao={visao} moeda={moeda} />
          )}
          {aba === "config" && <Categorias categorias={categorias} lancs={lancs} onMudou={recarregar} />}
        </>
      )}

      <LancamentoDialog
        aberto={dialogo.aberto}
        inicial={dialogo.inicial}
        tipoPadrao={dialogo.tipo}
        paisPadrao={visao === "TODOS" ? "GERAL" : visao}
        categorias={categorias}
        onFechar={() => setDialogo((d) => ({ ...d, aberto: false }))}
        onSalvo={recarregar}
      />
    </div>
  );
};

export default Financeiro;
