-- Quando o estoque de cada produto foi atualizado e por quem (painel, bot)
ALTER TABLE public.produtos
  ADD COLUMN IF NOT EXISTS estoque_atualizado_em timestamptz,
  ADD COLUMN IF NOT EXISTS estoque_atualizado_por text;

CREATE OR REPLACE FUNCTION public.produtos_marca_estoque()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.estoque IS DISTINCT FROM OLD.estoque
     OR NEW.estoque_atualizado_por IS DISTINCT FROM OLD.estoque_atualizado_por THEN
    NEW.estoque_atualizado_em := now();
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS produtos_marca_estoque ON public.produtos;
CREATE TRIGGER produtos_marca_estoque BEFORE INSERT OR UPDATE ON public.produtos
  FOR EACH ROW EXECUTE FUNCTION public.produtos_marca_estoque();

-- Última sincronização de cada fonte externa (visível no painel)
CREATE TABLE IF NOT EXISTS public.sincronizacoes (
  fonte text PRIMARY KEY,
  sincronizado_em timestamptz,
  dados_de timestamptz,
  detalhe jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sincronizacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Logados veem sincronizações" ON public.sincronizacoes FOR SELECT TO authenticated USING (true);
