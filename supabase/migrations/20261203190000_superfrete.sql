-- Integração SuperFrete: medidas por produto, dados da etiqueta no pedido e config do webhook.

-- 1) Medidas de cada produto (usadas para cotar e gerar etiqueta)
CREATE TABLE IF NOT EXISTS public.produtos_frete (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produto text NOT NULL UNIQUE,          -- mesmo texto do campo pedidos.produto
  altura numeric NOT NULL CHECK (altura > 0),        -- cm (1 unidade)
  largura numeric NOT NULL CHECK (largura > 0),      -- cm
  comprimento numeric NOT NULL CHECK (comprimento > 0), -- cm
  peso numeric NOT NULL CHECK (peso > 0),            -- kg
  valor_declarado numeric,               -- opcional, R$ por unidade (declaração de conteúdo)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.produtos_frete ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Logados podem ver medidas" ON public.produtos_frete
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins gerenciam medidas" ON public.produtos_frete
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_produtos_frete_updated_at
  BEFORE UPDATE ON public.produtos_frete
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) Dados da etiqueta SuperFrete no pedido
ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS superfrete_id text,
  ADD COLUMN IF NOT EXISTS superfrete_servico text,
  ADD COLUMN IF NOT EXISTS superfrete_status text;

CREATE INDEX IF NOT EXISTS pedidos_superfrete_id_idx ON public.pedidos (superfrete_id);

-- 3) Configurações de integrações (só o backend lê; sem políticas = ninguém pelo app)
CREATE TABLE IF NOT EXISTS public.integracoes_config (
  chave text PRIMARY KEY,
  valor text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.integracoes_config ENABLE ROW LEVEL SECURITY;
