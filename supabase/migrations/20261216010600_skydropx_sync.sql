-- Sincronização automática do rastreio da Skydropx (função skydropx-sync, a cada 30 minutos).
create extension if not exists pg_cron;
create extension if not exists pg_net;

insert into public.integracoes_config (chave, valor, updated_at)
values ('skydropx_sync_secret', encode(extensions.gen_random_bytes(32), 'hex'), now())
on conflict (chave) do nothing;

select cron.schedule('skydropx-sync', '*/30 * * * *', $$
select net.http_post(
  url := 'https://kfgrlevmfmmbkaoecuka.supabase.co/functions/v1/skydropx-sync',
  body := '{}'::jsonb,
  headers := jsonb_build_object('Content-Type','application/json','x-sync-secret',(select valor from public.integracoes_config where chave='skydropx_sync_secret')),
  timeout_milliseconds := 120000)
$$);
