-- CPF padrão para pedidos do Brasil: todo pedido BR criado sem documento recebe o CPF configurado.
-- O valor fica em integracoes_config (chave 'cpf_padrao_br'); para trocar ou desligar, edite/apague essa linha.
-- Vale para pedidos vindos do painel, webhooks, Google Sheets e MCP.

INSERT INTO public.integracoes_config (chave, valor)
VALUES ('cpf_padrao_br', '992.303.212-49')
ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, updated_at = now();

CREATE OR REPLACE FUNCTION public.pedido_cpf_padrao_br()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  padrao text;
BEGIN
  IF upper(coalesce(NEW.pais, '')) = 'BR' AND coalesce(btrim(NEW.cedula), '') = '' THEN
    SELECT valor INTO padrao FROM public.integracoes_config WHERE chave = 'cpf_padrao_br';
    IF coalesce(btrim(padrao), '') <> '' THEN
      NEW.cedula := padrao;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pedidos_cpf_padrao_br ON public.pedidos;
CREATE TRIGGER pedidos_cpf_padrao_br
  BEFORE INSERT ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION public.pedido_cpf_padrao_br();

REVOKE ALL ON FUNCTION public.pedido_cpf_padrao_br() FROM PUBLIC, anon, authenticated;
