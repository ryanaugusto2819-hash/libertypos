import { useEffect, useState } from "react";
import {
  ShoppingBag, Search, Menu, Heart, Truck, RefreshCw, ShieldCheck, ChevronDown, Check, Star, X,
} from "lucide-react";

const IMG = "/loja/camiseta-branca.png";
const TAMANHOS = ["P", "M", "G", "GG", "XG"];
const CORES = [{ nome: "Branco", hex: "#ffffff" }];
const DETALHES = [
  { t: "Descrição", c: "Camiseta de modelagem regular, gola careca reforçada e caimento reto. Uma peça básica que combina com tudo, do dia a dia ao look mais arrumado." },
  { t: "Composição e cuidados", c: "100% algodão penteado, malha 30.1 fio penteado. Lavar à máquina em água fria, não usar alvejante, secar à sombra e passar em temperatura média." },
  { t: "Medidas", c: "P: 70 × 50 cm · M: 72 × 53 cm · G: 74 × 56 cm · GG: 76 × 59 cm · XG: 78 × 62 cm (comprimento × largura)." },
];

export default function LojaBlusa() {
  const [tamanho, setTamanho] = useState<string | null>(null);
  const [cor, setCor] = useState(CORES[0].nome);
  const [aberto, setAberto] = useState<number | null>(0);
  const [sacola, setSacola] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const [fav, setFav] = useState(false);
  const [erroTam, setErroTam] = useState(false);

  useEffect(() => {
    document.title = "Camiseta Básica Branca | Liberty Store";
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 2600);
    return () => clearTimeout(t);
  }, [aviso]);

  const adicionar = () => {
    if (!tamanho) { setErroTam(true); return; }
    setSacola((n) => n + 1);
    setAviso(`Camiseta ${cor} · ${tamanho} adicionada à sacola`);
  };

  return (
    <div className="min-h-screen bg-white text-neutral-900 antialiased" style={{ colorScheme: "light", fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Faixa */}
      <div className="bg-neutral-900 text-white text-[10px] md:text-[11px] tracking-[0.12em] md:tracking-[0.18em] uppercase text-center py-2 px-3">
        Frete grátis para todo o Brasil · Troca em 30 dias
      </div>

      {/* Cabeçalho */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Menu className="h-5 w-5 md:hidden" />
            <nav className="hidden md:flex gap-6 text-sm text-neutral-600">
              <a className="hover:text-neutral-900" href="#">Novidades</a>
              <a className="text-neutral-900 font-medium" href="#">Camisetas</a>
              <a className="hover:text-neutral-900" href="#">Básicos</a>
            </nav>
          </div>
          <a href="/blusapng" className="text-xl font-semibold tracking-[0.3em]">LIBERTY</a>
          <div className="flex items-center gap-4">
            <Search className="h-5 w-5" />
            <div className="relative">
              <ShoppingBag className="h-5 w-5" />
              {sacola > 0 && (
                <span className="absolute -top-2 -right-2 h-4 min-w-4 px-1 rounded-full bg-neutral-900 text-white text-[10px] flex items-center justify-center">
                  {sacola}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 md:py-10">
        <p className="text-xs text-neutral-500 mb-6">Início / Camisetas / <span className="text-neutral-800">Camiseta Básica Branca</span></p>

        <div className="grid md:grid-cols-2 gap-8 md:gap-14">
          {/* Galeria */}
          <div className="md:sticky md:top-24 self-start w-full">
            <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-[#f0f0f0]">
              <img
                src={IMG}
                alt="Camiseta básica branca"
                className="h-full w-full object-contain"
              />
              <span className="absolute top-4 left-4 bg-white text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm">Novo</span>
              <button
                onClick={() => setFav((f) => !f)}
                className="absolute top-4 right-4 h-9 w-9 rounded-full bg-white shadow-sm flex items-center justify-center"
                aria-label="Favoritar"
              >
                <Heart className={`h-4 w-4 ${fav ? "fill-red-500 text-red-500" : ""}`} />
              </button>
            </div>
          </div>

          {/* Informações */}
          <div className="md:pt-2">
            <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Liberty Essentials</p>
            <h1 className="text-3xl md:text-4xl font-semibold mt-2 leading-tight">Camiseta Básica Branca</h1>
            <div className="flex items-center gap-2 mt-3 text-sm text-neutral-600">
              <div className="flex">
                {[0, 1, 2, 3, 4].map((i) => <Star key={i} className="h-4 w-4 fill-neutral-900 text-neutral-900" />)}
              </div>
              <span>Algodão premium</span>
            </div>

            <p className="mt-6 text-neutral-600 leading-relaxed">
              O básico que não pode faltar: malha macia, gola que não deforma e um branco limpo que vai bem com qualquer peça.
            </p>

            {/* Cor */}
            <div className="mt-8">
              <p className="text-sm"><span className="font-medium">Cor:</span> {cor}</p>
              <div className="flex gap-3 mt-3">
                {CORES.map((c) => (
                  <button
                    key={c.nome}
                    onClick={() => setCor(c.nome)}
                    title={c.nome}
                    className={`h-9 w-9 rounded-full border flex items-center justify-center ${cor === c.nome ? "ring-2 ring-offset-2 ring-neutral-900" : "border-neutral-300"}`}
                    style={{ background: c.hex }}
                  >
                    {cor === c.nome && <Check className={`h-4 w-4 ${c.hex === "#1b1b1b" ? "text-white" : "text-neutral-900"}`} />}
                  </button>
                ))}
              </div>
            </div>

            {/* Tamanho */}
            <div className="mt-8">
              <div className="flex justify-between text-sm">
                <span className="font-medium">Tamanho</span>
                <button onClick={() => setAberto(2)} className="underline text-neutral-500">Guia de medidas</button>
              </div>
              <div className="grid grid-cols-5 gap-2 mt-3">
                {TAMANHOS.map((t) => (
                  <button
                    key={t}
                    onClick={() => { setTamanho(t); setErroTam(false); }}
                    className={`h-12 rounded-lg border text-sm font-medium transition ${tamanho === t ? "bg-neutral-900 text-white border-neutral-900" : "border-neutral-300 hover:border-neutral-900"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {erroTam && <p className="text-sm text-red-600 mt-2">Escolha um tamanho para continuar.</p>}
            </div>

            {/* Ações */}
            <div className="mt-8 flex flex-col gap-3">
              <button onClick={adicionar} className="h-14 rounded-full bg-neutral-900 text-white font-medium hover:bg-neutral-800 transition">
                Adicionar à sacola
              </button>
              <button onClick={adicionar} className="h-14 rounded-full border border-neutral-900 font-medium hover:bg-neutral-50 transition">
                Comprar agora
              </button>
            </div>

            {/* Benefícios */}
            <div className="mt-8 grid grid-cols-3 gap-3 text-center text-xs text-neutral-600">
              {[
                { i: Truck, t: "Frete grátis" },
                { i: RefreshCw, t: "Troca em 30 dias" },
                { i: ShieldCheck, t: "Compra segura" },
              ].map(({ i: I, t }) => (
                <div key={t} className="rounded-xl bg-neutral-50 py-4 flex flex-col items-center gap-2">
                  <I className="h-5 w-5 text-neutral-800" />
                  {t}
                </div>
              ))}
            </div>

            {/* Detalhes */}
            <div className="mt-8 border-t border-neutral-200">
              {DETALHES.map((d, i) => (
                <div key={d.t} className="border-b border-neutral-200">
                  <button onClick={() => setAberto(aberto === i ? null : i)} className="w-full flex justify-between items-center py-4 text-sm font-medium">
                    {d.t}
                    <ChevronDown className={`h-4 w-4 transition-transform ${aberto === i ? "rotate-180" : ""}`} />
                  </button>
                  {aberto === i && <p className="pb-4 text-sm text-neutral-600 leading-relaxed">{d.c}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>

      </main>

      <footer className="mt-20 border-t border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 py-10 flex flex-col md:flex-row justify-between gap-6 text-sm text-neutral-500">
          <span className="font-semibold tracking-[0.3em] text-neutral-900">LIBERTY</span>
          <div className="flex gap-6">
            <a href="#">Atendimento</a>
            <a href="#">Trocas e devoluções</a>
            <a href="#">Privacidade</a>
          </div>
          <span>© {new Date().getFullYear()} Liberty Store</span>
        </div>
      </footer>

      {aviso && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-neutral-900 text-white text-sm rounded-full pl-5 pr-3 py-3 shadow-lg flex items-center gap-3">
          <Check className="h-4 w-4" />
          {aviso}
          <button onClick={() => setAviso(null)} aria-label="Fechar"><X className="h-4 w-4 opacity-70" /></button>
        </div>
      )}
    </div>
  );
}
