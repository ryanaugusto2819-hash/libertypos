-- Financeiro v2: o básico e essencial.
-- Cada lançamento é dinheiro que já entrou ou saiu do caixa (status padrão "pago").
-- Saídas ganham "plataforma"; entradas podem apontar para o pedido que pagou.
ALTER TABLE public.fin_lancamentos
  ADD COLUMN IF NOT EXISTS plataforma text,
  ADD COLUMN IF NOT EXISTS pedido_id uuid REFERENCES public.pedidos (id) ON DELETE SET NULL;
ALTER TABLE public.fin_lancamentos ALTER COLUMN status SET DEFAULT 'pago';
CREATE INDEX IF NOT EXISTS fin_lancamentos_pedido_idx ON public.fin_lancamentos (pedido_id);

-- Categoria que não entra no lucro (ex.: retirada dos sócios sai do caixa, mas não é custo)
ALTER TABLE public.fin_categorias ADD COLUMN IF NOT EXISTS conta_no_lucro boolean NOT NULL DEFAULT true;

-- Categorias essenciais (renomeia as antigas; ainda não havia lançamentos)
UPDATE public.fin_categorias SET nome = 'Recebimento de pedidos', ordem = 1 WHERE nome = 'Vendas' AND tipo = 'entrada';
UPDATE public.fin_categorias SET nome = 'Outras entradas', ordem = 2 WHERE nome = 'Outras receitas' AND tipo = 'entrada';
UPDATE public.fin_categorias SET nome = 'Tráfego (anúncios)', grupo = 'custo_variavel', ordem = 1 WHERE nome = 'Anúncios (Meta, TikTok...)' AND tipo = 'saida';
UPDATE public.fin_categorias SET ordem = 2 WHERE nome = 'Taxas de pagamento' AND tipo = 'saida';
UPDATE public.fin_categorias SET nome = 'Frete e envio', ordem = 3 WHERE nome = 'Frete e envios' AND tipo = 'saida';
UPDATE public.fin_categorias SET ordem = 4 WHERE nome = 'Custo do produto' AND tipo = 'saida';
UPDATE public.fin_categorias SET nome = 'Equipe e comissões', ordem = 5 WHERE nome = 'Equipe e serviços' AND tipo = 'saida';
UPDATE public.fin_categorias SET nome = 'Ferramentas e sistemas', ordem = 6 WHERE nome = 'Ferramentas e plataformas' AND tipo = 'saida';
UPDATE public.fin_categorias SET ordem = 7 WHERE nome = 'Impostos' AND tipo = 'saida';
UPDATE public.fin_categorias SET ordem = 8 WHERE nome = 'Outras despesas' AND tipo = 'saida';
UPDATE public.fin_categorias SET nome = 'Retiradas dos sócios', ordem = 9, conta_no_lucro = false WHERE nome = 'Retiradas e pró-labore' AND tipo = 'saida';
UPDATE public.fin_categorias SET ativo = false
  WHERE tipo = 'saida' AND nome IN ('Comissões', 'Despesas administrativas', 'Investimentos');

-- Configuração por país: % do faturamento que a gente estima receber (taxa de pagamento)
CREATE TABLE IF NOT EXISTS public.fin_config (
  pais text PRIMARY KEY CHECK (pais IN ('BR', 'MX')),
  taxa_recebimento numeric(5, 2) NOT NULL DEFAULT 50 CHECK (taxa_recebimento BETWEEN 0 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.fin_config (pais) VALUES ('BR'), ('MX') ON CONFLICT (pais) DO NOTHING;
ALTER TABLE public.fin_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins gerenciam config financeira" ON public.fin_config
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
