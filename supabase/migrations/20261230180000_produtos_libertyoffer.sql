-- Ofertas do LibertyOffer que alimentam cada produto (gasto da Meta e leads da LEONA)
ALTER TABLE public.produtos ADD COLUMN IF NOT EXISTS libertyoffer_ofertas uuid[] NOT NULL DEFAULT '{}';
UPDATE public.produtos SET libertyoffer_ofertas = ARRAY['6b958abb-1310-4c46-af39-08f2e12aeec3']::uuid[] WHERE pais = 'MX' AND nome = 'VigorMax';
UPDATE public.produtos SET libertyoffer_ofertas = ARRAY['74dfa466-9650-441e-be88-da8a54b7c303']::uuid[] WHERE pais = 'MX' AND nome = 'MenoVita';
-- A chave de leitura (libertyoffer_chave) e o segredo do agendamento (libertyoffer_sync_secret)
-- ficam em integracoes_config, gerados direto no banco.
