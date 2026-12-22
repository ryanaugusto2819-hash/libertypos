-- Financeiro: categorias e lançamentos (entradas e saídas).
-- Só administradores leem e escrevem. "origem" + "origem_ref" permitem alimentar automaticamente
-- (pedidos, fretes, anúncios...) sem duplicar: cada fonte grava uma referência única.

CREATE TABLE IF NOT EXISTS public.fin_categorias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  -- Grupo usado na DRE
  grupo text NOT NULL CHECK (grupo IN ('receita', 'custo_variavel', 'despesa_operacional', 'impostos', 'investimentos', 'outros')),
  cor text,
  ativo boolean NOT NULL DEFAULT true,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (nome, tipo)
);

CREATE TABLE IF NOT EXISTS public.fin_lancamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  descricao text NOT NULL,
  valor numeric(14, 2) NOT NULL CHECK (valor >= 0),
  moeda text NOT NULL DEFAULT 'BRL' CHECK (moeda IN ('BRL', 'MXN')),
  pais text CHECK (pais IN ('BR', 'MX')),              -- nulo = geral da empresa
  categoria_id uuid REFERENCES public.fin_categorias (id) ON DELETE SET NULL,
  data date NOT NULL,                                   -- competência (a que dia/mês pertence)
  vencimento date,
  data_pagamento date,                                  -- caixa (quando o dinheiro entrou/saiu)
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pago', 'pendente')),
  forma_pagamento text,
  contraparte text,                                     -- cliente ou fornecedor
  observacoes text,
  origem text NOT NULL DEFAULT 'manual',                -- manual, pedido, superfrete, skydropx, meta_ads...
  origem_ref text,                                      -- id na fonte (evita duplicar)
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (origem, origem_ref)
);

CREATE INDEX IF NOT EXISTS fin_lancamentos_data_idx ON public.fin_lancamentos (data);
CREATE INDEX IF NOT EXISTS fin_lancamentos_pagamento_idx ON public.fin_lancamentos (data_pagamento);
CREATE INDEX IF NOT EXISTS fin_lancamentos_categoria_idx ON public.fin_lancamentos (categoria_id);

-- Pago sem data de pagamento: usa a data do lançamento. Pendente: limpa a data de pagamento.
CREATE OR REPLACE FUNCTION public.fin_lancamento_normaliza()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'pago' AND NEW.data_pagamento IS NULL THEN
    NEW.data_pagamento := NEW.data;
  ELSIF NEW.status = 'pendente' THEN
    NEW.data_pagamento := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS fin_lancamento_normaliza ON public.fin_lancamentos;
CREATE TRIGGER fin_lancamento_normaliza
  BEFORE INSERT OR UPDATE ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.fin_lancamento_normaliza();

ALTER TABLE public.fin_categorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fin_lancamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins gerenciam categorias financeiras" ON public.fin_categorias
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins gerenciam lançamentos financeiros" ON public.fin_lancamentos
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- Categorias padrão
INSERT INTO public.fin_categorias (nome, tipo, grupo, ordem) VALUES
  ('Vendas', 'entrada', 'receita', 1),
  ('Outras receitas', 'entrada', 'receita', 2),
  ('Custo do produto', 'saida', 'custo_variavel', 10),
  ('Frete e envios', 'saida', 'custo_variavel', 11),
  ('Taxas de pagamento', 'saida', 'custo_variavel', 12),
  ('Comissões', 'saida', 'custo_variavel', 13),
  ('Anúncios (Meta, TikTok...)', 'saida', 'despesa_operacional', 20),
  ('Ferramentas e plataformas', 'saida', 'despesa_operacional', 21),
  ('Equipe e serviços', 'saida', 'despesa_operacional', 22),
  ('Despesas administrativas', 'saida', 'despesa_operacional', 23),
  ('Impostos', 'saida', 'impostos', 30),
  ('Investimentos', 'saida', 'investimentos', 40),
  ('Retiradas e pró-labore', 'saida', 'outros', 50),
  ('Outras despesas', 'saida', 'outros', 51)
ON CONFLICT (nome, tipo) DO NOTHING;
