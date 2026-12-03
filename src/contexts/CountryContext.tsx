import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";

export type Country = "UY" | "BR" | "AR" | "MX";

export const countryConfig: Record<Country, { label: string; flag: string; currency: string; locale: string; phonePrefix: string }> = {
  UY: { label: "Uruguai", flag: "🇺🇾", currency: "UYU", locale: "es-UY", phonePrefix: "+598" },
  BR: { label: "Brasil", flag: "🇧🇷", currency: "BRL", locale: "pt-BR", phonePrefix: "+55" },
  AR: { label: "Argentina", flag: "🇦🇷", currency: "ARS", locale: "es-AR", phonePrefix: "+54" },
  MX: { label: "México", flag: "🇲🇽", currency: "MXN", locale: "es-MX", phonePrefix: "+52" },
};

/** Países que aparecem no painel (os outros continuam no código, mas ficam ocultos). */
export const PAISES_ATIVOS: Country[] = ["BR", "MX"];
const PADRAO: Country = "BR";
const ativo = (c?: string | null): c is Country => !!c && (PAISES_ATIVOS as string[]).includes(c);

interface CountryContextType {
  country: Country;
  setCountry: (c: Country) => void;
  config: typeof countryConfig[Country];
  isCountryLocked: boolean;
}

const CountryContext = createContext<CountryContextType | undefined>(undefined);

export function CountryProvider({ children }: { children: ReactNode }) {
  const { isAdmin, countryLock, loading } = useAuth();

  const [country, setCountry] = useState<Country>(PADRAO);

  const isCountryLocked = ativo(countryLock);

  // Set country based on role and country_lock once auth is loaded
  useEffect(() => {
    if (loading) return;
    if (ativo(countryLock)) {
      setCountry(countryLock);
    } else if (!isAdmin) {
      setCountry(PADRAO);
    } else {
      const saved = localStorage.getItem("selected-country");
      setCountry(ativo(saved) ? saved : PADRAO);
    }
  }, [loading, isAdmin, countryLock]);

  const handleSetCountry = (c: Country) => {
    if (isCountryLocked || !isAdmin || !ativo(c)) return;
    setCountry(c);
    localStorage.setItem("selected-country", c);
  };

  return (
    <CountryContext.Provider value={{ country, setCountry: handleSetCountry, config: countryConfig[country], isCountryLocked }}>
      {children}
    </CountryContext.Provider>
  );
}

export function useCountry() {
  const ctx = useContext(CountryContext);
  if (!ctx) throw new Error("useCountry must be used within CountryProvider");
  return ctx;
}
