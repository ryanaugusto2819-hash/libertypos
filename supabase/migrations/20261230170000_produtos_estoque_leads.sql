-- Produtos com nome comercial e estoque. O pedido continua com o texto que vem da LEONA
-- ("Cápsulas - 3 frascos de 60 cápsulas"); o painel liga o pedido ao produto pelo trecho "padrao".
CREATE TABLE IF NOT EXISTS public.produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pais text NOT NULL CHECK (pais IN ('BR', 'MX')),
  nome text NOT NULL,                 -- nome comercial (VigorMax)
  descricao text,                     -- o que é (Caps Adulto)
  padrao text NOT NULL,               -- trecho do nome do pedido que identifica o produto (sem acento/maiúsculas)
  prioridade integer NOT NULL DEFAULT 10, -- menor = testado primeiro
  estoque integer NOT NULL DEFAULT 0, -- unidades (frascos) no estoque agora
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pais, nome)
);
ALTER TABLE public.produtos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Logados veem produtos" ON public.produtos FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins gerenciam produtos" ON public.produtos FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.produtos (pais, nome, descricao, padrao, prioridade) VALUES
  ('MX', 'MenoVita', 'Emagrecimento', 'emagrecimento', 1),
  ('MX', 'VigorMax', 'Caps Adulto', 'capsulas', 2)
ON CONFLICT (pais, nome) DO NOTHING;

-- Gasto de tráfego (e outras saídas) pode ser ligado ao produto
ALTER TABLE public.fin_lancamentos ADD COLUMN IF NOT EXISTS produto_id uuid REFERENCES public.produtos (id) ON DELETE SET NULL;

-- Leads (conversas) por dia e produto, para a taxa de conversão
CREATE TABLE IF NOT EXISTS public.leads_diarios (
  data date NOT NULL,
  pais text NOT NULL CHECK (pais IN ('BR', 'MX')),
  produto_id uuid NOT NULL REFERENCES public.produtos (id) ON DELETE CASCADE,
  leads integer NOT NULL CHECK (leads >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (data, pais, produto_id)
);
ALTER TABLE public.leads_diarios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins gerenciam leads" ON public.leads_diarios FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
