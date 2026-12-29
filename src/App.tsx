import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { CountryProvider } from "@/contexts/CountryContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import Index from "./pages/Index";
import Pedidos from "./pages/Pedidos";
import Financeiro from "./pages/Financeiro";
import SaquesAfiliado from "./pages/SaquesAfiliado";
import Configuracoes from "./pages/Configuracoes";
import ContasUY from "./pages/ContasUY";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import LojaProduto, { PRODUTOS } from "./pages/LojaProduto";
import { Loader2 } from "lucide-react";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();

  // Vitrine pública: não depende de login
  const slugLoja = pathname.replace(/\/+$/, "").slice(1);
  if (Object.prototype.hasOwnProperty.call(PRODUTOS, slugLoja)) return <LojaProduto slug={slugLoja} />;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/auth" element={user ? <Navigate to="/" replace /> : <Auth />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout><Index /></AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pedidos"
        element={
          <ProtectedRoute>
            <AppLayout><Pedidos /></AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/financeiro"
        element={
          <ProtectedRoute>
            <AppLayout><Financeiro /></AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/saques"
        element={
          <ProtectedRoute>
            <AppLayout><SaquesAfiliado /></AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/contas"
        element={
          <ProtectedRoute>
            <AppLayout><ContasUY /></AppLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/configuracoes"
        element={
          <ProtectedRoute>
            <AppLayout><Configuracoes /></AppLayout>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
    <AuthProvider>
      <CountryProvider>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </TooltipProvider>
        </QueryClientProvider>
      </CountryProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
