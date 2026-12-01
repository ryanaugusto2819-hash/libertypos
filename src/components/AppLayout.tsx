import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { CountrySelector } from "@/components/CountrySelector";
import { useAuth } from "@/contexts/AuthContext";
import { useCountry, countryConfig } from "@/contexts/CountryContext";
import { RefreshCw, Sun, Sunrise, Moon } from "lucide-react";

function saudacao() {
  const h = Number(
    new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date())
  );
  if (h >= 5 && h < 12) return { texto: "Bom dia", Icon: Sunrise };
  if (h >= 12 && h < 18) return { texto: "Boa tarde", Icon: Sun };
  return { texto: "Boa noite", Icon: Moon };
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { displayName, role, isAdmin } = useAuth();
  const { country, isCountryLocked } = useCountry();
  const { texto, Icon } = saudacao();
  const primeiroNome = (displayName || "").split(" ")[0];

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <main className="flex-1 p-3 md:p-5 overflow-auto space-y-4">
            {/* Cabeçalho com saudação */}
            <header className="panel px-4 py-3.5 flex items-center gap-3">
              <SidebarTrigger className="h-8 w-8 rounded-md text-muted-foreground hover:text-foreground shrink-0" />

              <div className="min-w-0 flex-1">
                <h1 className="text-base md:text-lg font-bold text-foreground flex items-center gap-2 truncate">
                  {texto}{primeiroNome ? `, ${primeiroNome}` : ""}!
                  <Icon className="h-4 w-4 text-warning shrink-0" />
                </h1>
                <p className="text-xs text-muted-foreground truncate">
                  Operação <span className="font-semibold text-primary">Group Liberty</span>
                  {" • "}
                  {countryConfig[country].flag} {countryConfig[country].label}
                  {" • "}
                  <span className="uppercase tracking-wider">{role}</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isAdmin && !isCountryLocked && <CountrySelector />}
                {isAdmin && isCountryLocked && (
                  <span className="px-3 py-1.5 rounded-lg border border-primary/40 text-primary font-semibold text-xs">
                    {countryConfig[country].flag} {countryConfig[country].label}
                  </span>
                )}
                <button
                  onClick={() => window.location.reload()}
                  title="Atualizar"
                  className="h-9 w-9 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </header>

            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
