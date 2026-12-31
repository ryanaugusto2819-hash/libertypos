-- O dia do pedido é o dia no país da venda: México no horário do México (UTC-6), Brasil no de Brasília.
-- Entre 00h e 03h de Brasília ainda é "ontem" no México; pedidos do México feitos nessa janela
-- recebiam a data de Brasília (dia seguinte).
CREATE OR REPLACE FUNCTION public.pedidos_data_entrada_pais()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- Só troca quando veio a data padrão (hoje em Brasília); data informada de propósito é mantida
  IF NEW.pais = 'MX' AND NEW.data_entrada = (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    NEW.data_entrada := (now() AT TIME ZONE 'America/Mexico_City')::date;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS pedidos_data_entrada_pais ON public.pedidos;
CREATE TRIGGER pedidos_data_entrada_pais BEFORE INSERT ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION public.pedidos_data_entrada_pais();

-- Corrige os pedidos do México que ficaram com o dia de Brasília (backup das datas antigas)
CREATE TABLE IF NOT EXISTS public.backup_data_entrada_mx_20261231 AS
SELECT id, data_entrada AS data_entrada_antiga, created_at
FROM public.pedidos
WHERE pais = 'MX'
  AND data_entrada = (created_at AT TIME ZONE 'America/Sao_Paulo')::date
  AND data_entrada <> (created_at AT TIME ZONE 'America/Mexico_City')::date;
ALTER TABLE public.backup_data_entrada_mx_20261231 ENABLE ROW LEVEL SECURITY;

UPDATE public.pedidos p
SET data_entrada = (p.created_at AT TIME ZONE 'America/Mexico_City')::date
FROM public.backup_data_entrada_mx_20261231 b
WHERE p.id = b.id;
