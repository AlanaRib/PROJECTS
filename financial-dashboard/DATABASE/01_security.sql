-- Executar no SQL Editor do Supabase como administrador.
-- Nenhum e-mail, UUID real ou segredo deve ser salvo no GitHub.
-- Após executar, cadastrar manualmente o UUID do único usuário autorizado:
-- INSERT INTO private.authorized_users (user_id) VALUES ('UUID_DO_USUARIO');
-- Essa segunda instrução deve ser executada PRIVADAMENTE no SQL Editor.
BEGIN;
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS private.authorized_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
ALTER TABLE private.authorized_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.authorized_users FROM PUBLIC, anon, authenticated;

-- Função para uso em futuras políticas RLS, sem aceitar UUID fornecido pelo cliente.
CREATE OR REPLACE FUNCTION public.is_financial_owner()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.authorized_users a
    WHERE a.user_id = (SELECT auth.uid())
  );
$$;
REVOKE ALL ON FUNCTION public.is_financial_owner() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_financial_owner() TO authenticated;

-- Todas as futuras tabelas expostas deverão habilitar RLS e exigir
-- is_financial_owner() AND user_id = auth.uid() em USING e WITH CHECK.
-- O script não concede acesso a nenhuma tabela financeira.
COMMIT;
