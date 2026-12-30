-- Criativos: vídeos de anúncios e suas transcrições (OpenAI Whisper). Só administradores.
CREATE TABLE IF NOT EXISTS public.criativos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  link_anuncio text,                 -- link de referência (ex.: Biblioteca de Anúncios)
  video_url text,                    -- link direto do vídeo (.mp4), quando não é upload
  arquivo_path text,                 -- caminho no bucket "criativos", quando é upload
  produto text,
  pais text CHECK (pais IN ('BR', 'MX')),
  observacoes text,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'processando', 'pronto', 'erro')),
  erro text,
  transcricao text,
  idioma text,
  duracao_segundos numeric,
  segmentos jsonb,                   -- [{inicio, fim, texto}]
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (video_url IS NOT NULL OR arquivo_path IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS criativos_created_idx ON public.criativos (created_at DESC);

ALTER TABLE public.criativos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins gerenciam criativos" ON public.criativos
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_criativos_updated_at
  BEFORE UPDATE ON public.criativos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Bucket privado para os vídeos enviados (até 25 MB, limite do Whisper)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('criativos', 'criativos', false, 26214400)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins enviam criativos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'criativos' AND public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins leem criativos" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'criativos' AND public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins apagam criativos" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'criativos' AND public.has_role(auth.uid(), 'admin'::app_role));
