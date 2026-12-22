import { LayoutDashboard, ShoppingCart, Settings, PiggyBank, Sun, Moon, Landmark, LogOut, ChevronDown } from "lucide-react";
import sidebarLogo from "@/assets/sidebar-logo.png";
import { useTheme } from "next-themes";
import { NavLink } from "@/components/NavLink";
import { useCountry, countryConfig } from "@/contexts/CountryContext";
import { useAuth } from "@/contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import type { LucideIcon } from "lucide-react";

type NavItem = { title: string; url: string; icon: LucideIcon };

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { theme, setTheme } = useTheme();
  const { country } = useCountry();
  const { displayName, role, signOut, isAdmin } = useAuth();

  const sections: { label: string; items: NavItem[] }[] = [
    { label: "Principal", items: [{ title: "Dashboard", url: "/", icon: LayoutDashboard }] },
    {
      label: "Operações",
      items: [
        { title: "Pedidos", url: "/pedidos", icon: ShoppingCart },
        ...(country === "UY" ? [{ title: "Contas Bancárias", url: "/contas", icon: Landmark }] : []),
      ],
    },
    {
      label: "Gestão",
      items: [
        ...(isAdmin ? [{ title: "Financeiro", url: "/financeiro", icon: PiggyBank }] : []),
        { title: "Configurações", url: "/configuracoes", icon: Settings },
      ],
    },
  ];

  const initials = (displayName || "U")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      {/* Logo */}
      <SidebarHeader className="px-3 pt-4 pb-2">
        <div className="flex items-center gap-2.5 px-1">
          <img
            src={sidebarLogo}
            alt="Group Liberty"
            className="h-8 w-8 rounded-lg object-cover shrink-0"
          />
          {!collapsed && (
            <p className="text-base font-black tracking-tight text-sidebar-foreground">
              Group Liberty
            </p>
          )}
        </div>

        {/* Cartão da operação (como o seletor de empresa) */}
        {!collapsed && (
          <div className="mt-4 rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-3 py-2.5 flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold text-sidebar-foreground truncate">Group Liberty</p>
              <p className="text-[10px] text-sidebar-muted truncate">
                {countryConfig[country].flag} Operação {countryConfig[country].label}
              </p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-sidebar-muted shrink-0" />
          </div>
        )}
      </SidebarHeader>

      {/* Navegação por seções */}
      <SidebarContent className="px-2">
        {sections.map((section) =>
          section.items.length === 0 ? null : (
            <SidebarGroup key={section.label} className="py-1.5">
              {!collapsed && (
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] px-2 mb-1.5 text-sidebar-muted">
                  {section.label}
                </p>
              )}
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {section.items.map((item) => (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton asChild tooltip={item.title}>
                        <NavLink
                          to={item.url}
                          end
                          className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                          activeClassName="liberty-nav-active font-semibold"
                        >
                          <item.icon className="h-4 w-4 shrink-0" />
                          {!collapsed && <span>{item.title}</span>}
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        )}
      </SidebarContent>

      {/* Rodapé: tema + usuário */}
      <SidebarFooter className="p-2 gap-2">
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium text-sidebar-foreground/80 border border-sidebar-border bg-sidebar-accent/40 hover:bg-sidebar-accent transition-colors"
        >
          {theme === "dark" ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
          {!collapsed && <span>{theme === "dark" ? "Modo claro" : "Modo escuro"}</span>}
        </button>

        <div className="flex items-center gap-2.5 rounded-lg px-2 py-2 border border-sidebar-border">
          <div className="h-8 w-8 shrink-0 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[11px] font-bold">
            {initials}
          </div>
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-sidebar-foreground truncate">{displayName}</p>
                <p className="text-[10px] uppercase tracking-wider text-sidebar-muted">{role}</p>
              </div>
              <button
                onClick={signOut}
                title="Sair"
                className="h-7 w-7 rounded-md flex items-center justify-center text-sidebar-muted hover:text-destructive hover:bg-destructive/10 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
