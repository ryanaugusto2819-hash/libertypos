-- A data de entrada padrão usava CURRENT_DATE (UTC): pedidos feitos depois das 21h de Brasília
-- caíam no dia seguinte. Passa a usar a data de Brasília.
ALTER TABLE public.pedidos
  ALTER COLUMN data_entrada SET DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date);
