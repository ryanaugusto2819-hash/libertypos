import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, Loader2, Package, ShoppingBag, Wallet, ArrowLeftRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrency, formatValorPedido, setActivePais, todayInSaoPaulo } from "@/lib/formatters";
import { useCountry, countryConfig } from "@/contexts/CountryContext";
import { useAuth } from "@/contexts/AuthContext";
import { OwnerFilter, OwnerFilterValue } from "@/components/OwnerFilter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { VendasView } from "@/components/dashboard/VendasView";
import { RecebimentosView } from "@/components/dashboard/RecebimentosView";
import { type PedidoDash, type Periodo, dia, noPeriodo, periodoAnterior, somaDias } from "@/components/dashboard/metrics";
import type { GastoAds, LeadDia } from "@/components/dashboard/analise";
import { nomeBase, useProdutos, useSincronizacoes } from "@/lib/produtos";
import { MoedaToggle, mxnParaReais, useVerEmReais } from "@/components/MoedaToggle";

type Visao = "vendas" | "recebimentos";
type FiltroPeriodo = "hoje" | "ontem" | "7" | "15" | "30" | "mes" | "mes_passado" | "90" | "tudo" | "custom";

const ROTULOS: Record<FiltroPeriodo, string> = {
  hoje: "Hoje",
  ontem: "Ontem",
  "7": "Últimos 7 dias",
  "15": "Últimos 15 dias",
  "30": "Últimos 30 dias",
  mes: "Este mês",
  mes_passado: "Mês passado",
  "90": "Últimos 90 dias",
  tudo: "Todo o período",
  custom: "Personalizado",
};

const fmtData = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

const Dashboard = () => {
  const { country } = useCountry();
  const [emReais, setEmReais] = useVerEmReais();
  const { user, isAdmin } = useAuth();
  const [pedidos, setPedidos] = useState<PedidoDash[]>([]);
  const [loading, setLoading] = useState(true);
  const [visao, setVisao] = useState<Visao>(() => (localStorage.getItem("dash-visao") as Visao) || "vendas");
  const [filtro, setFiltro] = useState<FiltroPeriodo>("30");
  const [customStart, setCustomStart] = useState<Date | undefined>();
  const [customEnd, setCustomEnd] = useState<Date | undefined>();
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilterValue>("todos");
  const [produtoFilter, setProdutoFilter] = useState<string>("todos");
  const [gastos, setGastos] = useState<GastoAds[]>([]);
  const [leads, setLeads] = useState<LeadDia[]>([]);
  const { data: produtos = [], refetch: recarregarProdutos } = useProdutos(country);
  const { data: sincs = [], refetch: recarregarSincs } = useSincronizacoes();
  const [versaoAds, setVersaoAds] = useState(0);

  // Gasto de tráfego (Financeiro) e leads por produto — só administradores enxergam
  useEffect(() => {
    if (!isAdmin) { setGastos([]); setLeads([]); return; }
    let vivo = true;
    (async () => {
      const db = supabase as any;
      const [g, l] = await Promise.all([
        db.from("fin_lancamentos").select("data,valor,produto_id,fin_categorias(nome)").eq("pais", country).eq("tipo", "saida").limit(20000),
        db.from("leads_diarios").select("data,produto_id,leads").eq("pais", country).limit(20000),
      ]);
      if (!vivo) return;
      setGastos(((g.data ?? []) as any[])
        .filter((x) => /tr[aá]fego|an[uú]ncio/i.test(x.fin_categorias?.nome ?? ""))
        .map((x) => ({ data: x.data, valor: Number(x.valor) || 0, produto_id: x.produto_id })));
      setLeads(((l.data ?? []) as any[]).map((x) => ({ data: x.data, produto_id: x.produto_id, leads: Number(x.leads) || 0 })));
    })();
    return () => { vivo = false; };
  }, [country, isAdmin, versaoAds]);

  useEffect(() => { setActivePais(country); }, [country]);
  useEffect(() => { localStorage.setItem("dash-visao", visao); }, [visao]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        setLoading(true);
        const { data, error } = await supabase
          .from("pedidos")
          .select("*")
          .eq("pais", country)
          .order("data_entrada", { ascending: false })
          .limit(10000);
        if (error) throw error;
        if (!vivo) return;
        setPedidos((data || []).map((row: any) => ({
          ...row,
          valor: Number(row.valor) || 0,
          valor_frete: Number(row.valor_frete ?? 0),
          quantidade: Number(row.quantidade) || 0,
          forma_pagamento: row.forma_pagamento || "",
          status_cobranca: row.status_cobranca || "pendente",
          afiliado_id: row.user_id,
        })));
      } catch (err) {
        console.error("Erro ao carregar pedidos:", err);
        toast.error("Falha ao carregar dados");
      } finally {
        if (vivo) setLoading(false);
      }
    })();
    return () => { vivo = false; };
  }, [country]);

  const hoje = todayInSaoPaulo();

  const nomeProduto = (texto: string) => nomeBase(texto, produtos);
  const produtosUnicos = useMemo(
    () => [...new Set(pedidos.map((p) => nomeProduto(p.produto)))].sort((a, b) => a.localeCompare(b)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pedidos, produtos],
  );

  // Dono e produto (vale para as duas visões)
  const base = useMemo(() => {
    let list = pedidos.filter((p) => p.pais === country);
    if (!isAdmin) list = list.filter((p) => p.afiliado_id === user?.id);
    else if (ownerFilter === "meus") list = list.filter((p) => !p.afiliado_id || p.afiliado_id === user?.id);
    else if (ownerFilter === "afiliados") list = list.filter((p) => !!p.afiliado_id && p.afiliado_id !== user?.id);
    if (produtoFilter !== "todos") list = list.filter((p) => nomeProduto(p.produto) === produtoFilter);
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidos, country, isAdmin, ownerFilter, produtoFilter, user, produtos]);

  const periodo: Periodo = useMemo(() => {
    const mes = hoje.slice(0, 7);
    let p: Periodo;
    switch (filtro) {
      case "hoje": p = { inicio: hoje, fim: hoje }; break;
      case "ontem": p = { inicio: somaDias(hoje, -1), fim: somaDias(hoje, -1) }; break;
      case "mes": p = { inicio: `${mes}-01`, fim: hoje }; break;
      case "mes_passado": {
        const fimAnt = somaDias(`${mes}-01`, -1);
        p = { inicio: `${fimAnt.slice(0, 7)}-01`, fim: fimAnt };
        break;
      }
      case "tudo": {
        const datas = base.map((x) => dia(x.data_entrada)).filter(Boolean) as string[];
        p = { inicio: datas.length ? datas.reduce((a, b) => (b < a ? b : a)) : hoje, fim: hoje };
        break;
      }
      case "custom":
        p = customStart && customEnd
          ? { inicio: format(customStart, "yyyy-MM-dd"), fim: format(customEnd, "yyyy-MM-dd") }
          : { inicio: somaDias(hoje, -29), fim: hoje };
        if (p.inicio > p.fim) p = { inicio: p.fim, fim: p.inicio };
        break;
      default: p = { inicio: somaDias(hoje, -(Number(filtro) - 1)), fim: hoje };
    }
    // Pedidos que entram depois da meia-noite UTC podem vir com a data de amanhã: inclui esse dia
    if (p.fim === hoje && base.some((x) => dia(x.data_entrada) === somaDias(hoje, 1))) p = { ...p, fim: somaDias(hoje, 1) };
    return p;
  }, [filtro, hoje, customStart, customEnd, base]);

  const anterior = useMemo(() => periodoAnterior(periodo), [periodo]);
  const atual = useMemo(() => base.filter((p) => noPeriodo(dia(p.data_entrada), periodo)), [base, periodo]);
  const atualAnt = useMemo(() => base.filter((p) => noPeriodo(dia(p.data_entrada), anterior)), [base, anterior]);

  // Moeda: valores na moeda do país; no México mostra também o equivalente em reais
  const converter = country === "MX" && emReais;
  const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const moeda = (n: number) => (converter ? brl.format(mxnParaReais(n)) : formatValorPedido(n, country));
  const moedaCurta = (v: number) => {
    const n = converter ? mxnParaReais(v) : v;
    const sigla = country === "MX" && !converter ? "$" : "R$";
    const a = Math.abs(n);
    if (a >= 1_000_000) return `${sigla}${(n / 1_000_000).toFixed(1).replace(".", ",")}M`;
    if (a >= 1_000) return `${sigla}${(n / 1_000).toFixed(a >= 10_000 ? 0 : 1).replace(".", ",")}k`;
    return `${sigla}${Math.round(n)}`;
  };
  const equivalente = country === "MX" && !converter ? (n: number) => `≈ ${formatCurrency(n)}` : undefined;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground font-medium">Carregando dados...</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Barra de filtros */}
      <div className="panel p-2.5 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg bg-background/60 border border-border p-0.5">
          {([
            ["vendas", "Vendas", ShoppingBag],
            ["recebimentos", "Recebimentos", Wallet],
          ] as [Visao, string, typeof Wallet][]).map(([v, label, I]) => (
            <button key={v} onClick={() => setVisao(v)}
              className={cn("px-3.5 h-8 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5",
                visao === v ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground")}>
              <I className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        {country === "MX" && <MoedaToggle emReais={emReais} onChange={setEmReais} />}

        <Select value={filtro} onValueChange={(v) => setFiltro(v as FiltroPeriodo)}>
          <SelectTrigger className="w-44 h-9 text-xs bg-background/40">
            <CalendarIcon className="h-3.5 w-3.5 mr-1.5" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(ROTULOS) as FiltroPeriodo[]).map((opt) => (
              <SelectItem key={opt} value={opt}>{ROTULOS[opt]}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {filtro === "custom" && (
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="h-9 text-xs gap-1 bg-background/40">
                <CalendarIcon className="h-3 w-3" />
                {customStart && customEnd ? `${format(customStart, "dd/MM")} - ${format(customEnd, "dd/MM")}` : "Escolher datas"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-4 space-y-3" align="start">
              <p className="text-xs font-medium text-muted-foreground">Data início</p>
              <Calendar mode="single" selected={customStart} onSelect={setCustomStart} initialFocus className="p-3 pointer-events-auto" />
              <p className="text-xs font-medium text-muted-foreground">Data fim</p>
              <Calendar mode="single" selected={customEnd} onSelect={setCustomEnd} className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
        )}

        <Select value={produtoFilter} onValueChange={setProdutoFilter}>
          <SelectTrigger className="w-48 h-9 text-xs bg-background/40">
            <Package className="h-3.5 w-3.5 mr-1.5" />
            <SelectValue placeholder="Produto" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os produtos</SelectItem>
            {produtosUnicos.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>

        <div className="flex-1" />

        <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
          title="As setas verdes e vermelhas comparam com o período anterior de mesma duração">
          {countryConfig[country].flag} {fmtData(periodo.inicio)}–{fmtData(periodo.fim)}
          <ArrowLeftRight className="h-3 w-3" /> {fmtData(anterior.inicio)}–{fmtData(anterior.fim)}
        </span>

        <OwnerFilter value={ownerFilter} onChange={setOwnerFilter} />
      </div>

      {visao === "vendas" ? (
        <VendasView atual={atual} anterior={atualAnt} periodo={periodo} pais={country}
          moeda={moeda} moedaCurta={moedaCurta} emReais={equivalente} produtos={produtos} gastos={gastos} leads={leads} isAdmin={isAdmin}
          sincLibertyOffer={sincs.find((s) => s.fonte === "libertyoffer")}
          onSincronizado={() => { recarregarSincs(); setVersaoAds((n) => n + 1); }} />
      ) : (
        <RecebimentosView todos={base} periodo={periodo} hoje={hoje} pais={country}
          moeda={moeda} moedaCurta={moedaCurta} emReais={equivalente} produtos={produtos} isAdmin={isAdmin}
          onEstoqueMudou={() => recarregarProdutos()} />
      )}
    </div>
  );
};

export default Dashboard;
