-- Requer 01_security.sql, 02_foundation.sql e 02a_allow_deletion.sql.
-- Movimentações efetivas em contas; previsões e crédito terão módulos próprios.
-- Saldo inicial representa a abertura da data de referência (inclusive).
BEGIN;

CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('income','expense','transfer')),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 200),
  amount numeric(14,2) NOT NULL CHECK (amount > 0 AND amount < 1000000000000),
  transaction_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  account_id uuid NOT NULL,
  destination_account_id uuid,
  category_id uuid,
  payment_method text CHECK (payment_method IN ('pix','debit','cash','bank_transfer','boleto','other')),
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id),
  FOREIGN KEY (user_id, account_id) REFERENCES public.accounts(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, destination_account_id) REFERENCES public.accounts(user_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, category_id) REFERENCES public.categories(user_id,id) ON DELETE RESTRICT,
  CHECK (
    (type = 'transfer' AND destination_account_id IS NOT NULL
      AND destination_account_id <> account_id AND category_id IS NULL AND payment_method IS NULL)
    OR
    (type IN ('income','expense') AND destination_account_id IS NULL
      AND category_id IS NOT NULL AND payment_method IS NOT NULL)
  )
);

CREATE INDEX transactions_owner_date_idx ON public.transactions(user_id, transaction_date DESC);
CREATE INDEX transactions_account_idx ON public.transactions(user_id, account_id);
CREATE INDEX transactions_destination_idx ON public.transactions(user_id, destination_account_id);
CREATE INDEX transactions_category_idx ON public.transactions(user_id, category_id);

-- Validação no servidor. Contas/categorias inativas continuam no histórico,
-- mas não podem ser escolhidas para novos vínculos.
CREATE FUNCTION private.validate_transaction()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  a record;
  c record;
BEGIN
  IF NEW.transaction_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'Movimentações efetivas não podem ter data futura.' USING ERRCODE = '23514';
  END IF;

  SELECT is_active, balance_start_date INTO a FROM public.accounts
    WHERE user_id = NEW.user_id AND id = NEW.account_id FOR SHARE;
  IF NOT FOUND OR NEW.transaction_date < a.balance_start_date THEN
    RAISE EXCEPTION 'Conta inválida ou data anterior ao saldo inicial.' USING ERRCODE = '23514';
  END IF;
  IF NOT a.is_active AND (TG_OP = 'INSERT' OR NEW.account_id IS DISTINCT FROM OLD.account_id) THEN
    RAISE EXCEPTION 'Selecione uma conta ativa.' USING ERRCODE = '23514';
  END IF;

  IF NEW.destination_account_id IS NOT NULL THEN
    SELECT is_active, balance_start_date INTO a FROM public.accounts
      WHERE user_id = NEW.user_id AND id = NEW.destination_account_id FOR SHARE;
    IF NOT FOUND OR NEW.transaction_date < a.balance_start_date THEN
      RAISE EXCEPTION 'Conta de destino inválida ou data anterior ao saldo inicial.' USING ERRCODE = '23514';
    END IF;
    IF NOT a.is_active AND (TG_OP = 'INSERT' OR NEW.destination_account_id IS DISTINCT FROM OLD.destination_account_id) THEN
      RAISE EXCEPTION 'Selecione uma conta de destino ativa.' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.category_id IS NOT NULL THEN
    SELECT type, is_active INTO c FROM public.categories
      WHERE user_id = NEW.user_id AND id = NEW.category_id FOR SHARE;
    IF NOT FOUND OR c.type <> NEW.type THEN
      RAISE EXCEPTION 'Categoria incompatível com a movimentação.' USING ERRCODE = '23514';
    END IF;
    IF NOT c.is_active AND (TG_OP = 'INSERT' OR NEW.category_id IS DISTINCT FROM OLD.category_id) THEN
      RAISE EXCEPTION 'Selecione uma categoria ativa.' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Impedir mudanças retroativas incompatíveis com registros existentes.
CREATE FUNCTION private.guard_account_reference()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.balance_start_date IS DISTINCT FROM OLD.balance_start_date AND EXISTS (
    SELECT 1 FROM public.transactions t
    WHERE t.user_id = OLD.user_id
      AND (t.account_id = OLD.id OR t.destination_account_id = OLD.id)
      AND t.transaction_date < NEW.balance_start_date
  ) THEN
    RAISE EXCEPTION 'A data de referência não pode ser posterior a movimentações existentes.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION private.guard_category_type()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.type IS DISTINCT FROM OLD.type AND EXISTS (
    SELECT 1 FROM public.transactions t WHERE t.user_id = OLD.user_id AND t.category_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'Categoria com histórico não pode mudar de tipo.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_transaction(), private.guard_account_reference(), private.guard_category_type() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER validate_transaction BEFORE INSERT OR UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION private.validate_transaction();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE TRIGGER guard_account_reference BEFORE UPDATE OF balance_start_date ON public.accounts
FOR EACH ROW EXECUTE FUNCTION private.guard_account_reference();
CREATE TRIGGER guard_category_type BEFORE UPDATE OF type ON public.categories
FOR EACH ROW EXECUTE FUNCTION private.guard_category_type();

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.transactions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.transactions TO authenticated;
GRANT UPDATE (type, description, amount, transaction_date, account_id, destination_account_id, category_id, payment_method, notes)
ON public.transactions TO authenticated;

CREATE POLICY owner_select ON public.transactions FOR SELECT TO authenticated
USING ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()));
CREATE POLICY owner_insert ON public.transactions FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()));
CREATE POLICY owner_update ON public.transactions FOR UPDATE TO authenticated
USING ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()))
WITH CHECK ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()));
CREATE POLICY owner_delete ON public.transactions FOR DELETE TO authenticated
USING ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()));

-- View invoker: respeita as políticas das tabelas subjacentes.
-- Transferência é uma única linha: subtrai da origem e soma ao destino.
CREATE VIEW public.account_balances WITH (security_invoker = true) AS
SELECT a.id, a.user_id, a.name, a.type, a.is_active, a.initial_balance,
       a.balance_start_date,
       a.initial_balance + COALESCE((
         SELECT SUM(CASE
           WHEN t.destination_account_id = a.id THEN t.amount
           WHEN t.type = 'income' THEN t.amount
           ELSE -t.amount END)
         FROM public.transactions t
         WHERE t.user_id = a.user_id
           AND (t.account_id = a.id OR t.destination_account_id = a.id)
           AND t.transaction_date >= a.balance_start_date
           AND t.transaction_date <= (now() AT TIME ZONE 'America/Sao_Paulo')::date
       ), 0) AS current_balance
FROM public.accounts a;

REVOKE ALL ON public.account_balances FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.account_balances TO authenticated;

COMMIT;
