-- Requer 01_security.sql, 02_foundation.sql, 02a_allow_deletion.sql e 03_transactions.sql.
-- Migração incremental: não recria tabelas, não altera saldos nem exclui registros.
-- Executar como administrador no SQL Editor, somente após revisar o ambiente.
BEGIN;

-- Validação de registros existentes: se houver inconsistência, abortar tudo.
-- ALTER TABLE mantém o lock até o COMMIT, impedindo alterações concorrentes
-- nas contas entre a verificação dos registros e a instalação do trigger.
ALTER TABLE public.accounts
  ADD CONSTRAINT accounts_initial_balance_finite
    CHECK (initial_balance <> 'NaN'::numeric),
  ADD CONSTRAINT accounts_balance_start_date_finite
    CHECK (isfinite(balance_start_date));

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.accounts
    WHERE balance_start_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date
  ) THEN
    RAISE EXCEPTION 'Existem contas com data de referência futura. Revisar antes de aplicar a migração.'
      USING ERRCODE = '23514';
  END IF;
END;
$$;

-- O limite de data é dinâmico; verificar no momento da gravação, sem
-- depender da validação JavaScript e sem usar uma data fixa no CHECK.
CREATE FUNCTION private.validate_account_reference_date()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT isfinite(NEW.balance_start_date)
    OR NEW.balance_start_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'Informe uma data de referência válida, não futura.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.validate_account_reference_date()
  FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validate_account_reference_date
  BEFORE INSERT OR UPDATE OF balance_start_date ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION private.validate_account_reference_date();

-- Os serviços atuais não enviam identificadores, proprietário ou timestamps.
-- Restringir INSERT aos campos de negócio; defaults do banco continuam ativos.
-- Preservar SELECT, UPDATE, DELETE, RLS, FKs e triggers das migrações anteriores.
REVOKE INSERT ON TABLE public.accounts, public.categories,
  public.user_settings, public.transactions FROM authenticated;
GRANT INSERT (name, type, initial_balance, balance_start_date, is_active)
  ON public.accounts TO authenticated;
GRANT INSERT (name, type, color, icon, is_active)
  ON public.categories TO authenticated;
GRANT INSERT (timezone, animations_enabled)
  ON public.user_settings TO authenticated;
GRANT INSERT (type, description, amount, transaction_date, account_id,
  destination_account_id, category_id, payment_method, notes)
  ON public.transactions TO authenticated;

COMMIT;
