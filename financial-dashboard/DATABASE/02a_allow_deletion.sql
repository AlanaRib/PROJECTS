-- Executar depois de 02_foundation.sql. Não exclui nenhum registro.
-- Autoriza exclusão apenas pelo proprietário autorizado.
-- Nas futuras tabelas financeiras, usar FK ON DELETE RESTRICT (ou NO ACTION)
-- para contas e categorias; nunca CASCADE/SET NULL para esses vínculos.
BEGIN;

GRANT DELETE ON TABLE public.accounts, public.categories TO authenticated;

DROP POLICY IF EXISTS owner_delete ON public.accounts;
CREATE POLICY owner_delete ON public.accounts
FOR DELETE TO authenticated
USING ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS owner_delete ON public.categories;
CREATE POLICY owner_delete ON public.categories
FOR DELETE TO authenticated
USING ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()));

COMMIT;
