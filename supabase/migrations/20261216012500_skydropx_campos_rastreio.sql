alter table public.pedidos
  add column if not exists transportadora text,
  add column if not exists link_rastreio text,
  add column if not exists previsao_entrega date,
  add column if not exists ultima_movimentacao text,
  add column if not exists ultima_movimentacao_em timestamptz,
  add column if not exists rastreio_consultado_em timestamptz;
