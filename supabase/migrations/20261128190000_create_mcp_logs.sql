-- Registro das ações de escrita feitas por IAs via MCP (criar/atualizar pedido)
CREATE TABLE public.mcp_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ferramenta text NOT NULL,
  argumentos jsonb NOT NULL DEFAULT '{}'::jsonb,
  sucesso boolean NOT NULL,
  erro text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mcp_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view mcp logs" ON public.mcp_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX mcp_logs_created_at_idx ON public.mcp_logs (created_at DESC);
