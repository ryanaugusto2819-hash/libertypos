-- Corrige pedidos gravados com a data UTC (dia seguinte) em vez da data de Brasília. Backup das datas antigas.
CREATE TABLE IF NOT EXISTS public.backup_data_entrada_20261230 AS
SELECT id, data_entrada AS data_entrada_antiga, created_at
FROM public.pedidos
WHERE data_entrada = (created_at AT TIME ZONE 'UTC')::date
  AND data_entrada <> (created_at AT TIME ZONE 'America/Sao_Paulo')::date;
ALTER TABLE public.backup_data_entrada_20261230 ENABLE ROW LEVEL SECURITY;

UPDATE public.pedidos p
SET data_entrada = (p.created_at AT TIME ZONE 'America/Sao_Paulo')::date
FROM public.backup_data_entrada_20261230 b
WHERE p.id = b.id;
