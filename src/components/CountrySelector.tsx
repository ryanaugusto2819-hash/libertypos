import { useCountry, countryConfig, Country, PAISES_ATIVOS } from "@/contexts/CountryContext";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function CountrySelector() {
  const { country, setCountry } = useCountry();
  const entries = PAISES_ATIVOS.map((c) => [c, countryConfig[c]] as [Country, typeof countryConfig[Country]]);

  return (
    <Select value={country} onValueChange={(v) => setCountry(v as Country)}>
      <SelectTrigger className="w-36 h-9 rounded-lg border border-border bg-background/40 font-semibold text-xs">
        <SelectValue>
          {countryConfig[country].flag} {countryConfig[country].label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {entries.map(([code, cfg]) => (
          <SelectItem key={code} value={code} className="font-medium">
            {cfg.flag} {cfg.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
