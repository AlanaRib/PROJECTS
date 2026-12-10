-- Verificação de leitura após 04_integrity.sql. Executar como administrador.
-- Não cria usuários, não altera registros e não retorna informações financeiras.
-- Erro em qualquer assert indica falha; não confundir com testes reais de RLS.
BEGIN READ ONLY;
DO $$
DECLARE
  t text;
  c text;
  r record;
BEGIN
  FOREACH t IN ARRAY ARRAY['accounts','categories','user_settings','transactions'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_class k
      JOIN pg_catalog.pg_namespace n ON n.oid = k.relnamespace
      WHERE n.nspname = 'public' AND k.relname = t AND k.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'RLS ausente em %', t;
    END IF;
    IF has_table_privilege('authenticated', 'public.' || t, 'INSERT') THEN
      RAISE EXCEPTION 'INSERT amplo ainda permitido em %', t;
    END IF;
    FOREACH c IN ARRAY ARRAY['user_id','created_at','updated_at'] LOOP
      IF has_column_privilege('authenticated', 'public.' || t, c, 'INSERT')
        OR has_column_privilege('authenticated', 'public.' || t, c, 'UPDATE') THEN
        RAISE EXCEPTION 'Metadado editável em %.%', t, c;
      END IF;
    END LOOP;
    IF t <> 'user_settings' AND (
      has_column_privilege('authenticated', 'public.' || t, 'id', 'INSERT')
      OR has_column_privilege('authenticated', 'public.' || t, 'id', 'UPDATE')
    ) THEN
      RAISE EXCEPTION 'Identificador editável em %', t;
    END IF;
    IF has_any_column_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE')
      OR has_table_privilege('anon', 'public.' || t, 'DELETE') THEN
      RAISE EXCEPTION 'Permissão financeira anônima em %', t;
    END IF;
  END LOOP;

  -- Verificar a permissão dos campos que os serviços precisam escrever.
  FOR r IN SELECT * FROM (VALUES
    ('accounts', ARRAY['name','type','initial_balance','balance_start_date','is_active']),
    ('categories', ARRAY['name','type','color','icon','is_active']),
    ('user_settings', ARRAY['timezone','animations_enabled']),
    ('transactions', ARRAY['type','description','amount','transaction_date','account_id',
      'destination_account_id','category_id','payment_method','notes'])
  ) AS fields(table_name, columns) LOOP
    FOREACH c IN ARRAY r.columns LOOP
      IF NOT has_column_privilege('authenticated', 'public.' || r.table_name, c, 'INSERT') THEN
        RAISE EXCEPTION 'INSERT necessário ausente em %.%', r.table_name, c;
      END IF;
    END LOOP;
  END LOOP;

  IF EXISTS (SELECT 1 FROM public.accounts WHERE initial_balance = 'NaN'::numeric
    OR NOT isfinite(balance_start_date)
    OR balance_start_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date) THEN
    RAISE EXCEPTION 'Conta com saldo inicial ou data inválida';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid = 'public.accounts'::regclass
      AND tgname = 'validate_account_reference_date' AND tgenabled IN ('O','A')
  ) THEN
    RAISE EXCEPTION 'Trigger de data de referência ausente ou desabilitado';
  END IF;
  IF (SELECT count(*) FROM pg_catalog.pg_constraint
      WHERE conrelid = 'public.accounts'::regclass AND contype = 'c' AND convalidated
        AND conname IN ('accounts_initial_balance_finite','accounts_balance_start_date_finite')) <> 2 THEN
    RAISE EXCEPTION 'Restrições de conta ausentes ou não validadas';
  END IF;

  -- As três FKs de origem/destino/categoria devem preservar vínculos.
  IF (SELECT count(*) FROM pg_catalog.pg_constraint
      WHERE conrelid = 'public.transactions'::regclass AND contype = 'f'
        AND confrelid IN ('public.accounts'::regclass,'public.categories'::regclass)
        AND confdeltype = 'r' AND convalidated AND cardinality(conkey) = 2) <> 3 THEN
    RAISE EXCEPTION 'FKs financeiras compostas com RESTRICT não conferem';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class
    WHERE oid = 'public.account_balances'::regclass
      AND 'security_invoker=true' = ANY(reloptions))
    OR NOT has_table_privilege('authenticated', 'public.account_balances', 'SELECT')
    OR has_any_column_privilege('anon', 'public.account_balances', 'SELECT') THEN
    RAISE EXCEPTION 'Segurança ou permissão da view de saldos não confere';
  END IF;

  -- Conferência independente: transferências aparecem em duas pontas,
  -- entradas e despesas em uma; comparar cada saldo com a view existente.
  IF EXISTS (
    WITH ledger AS (
      SELECT user_id, account_id, transaction_date,
        CASE WHEN type = 'income' THEN amount ELSE -amount END AS delta
      FROM public.transactions
      UNION ALL
      SELECT user_id, destination_account_id, transaction_date, amount
      FROM public.transactions WHERE type = 'transfer'
    ), expected AS (
      SELECT a.user_id, a.id, a.initial_balance + COALESCE(sum(l.delta), 0) AS balance
      FROM public.accounts a LEFT JOIN ledger l
        ON l.user_id = a.user_id AND l.account_id = a.id
        AND l.transaction_date BETWEEN a.balance_start_date
          AND (now() AT TIME ZONE 'America/Sao_Paulo')::date
      GROUP BY a.user_id, a.id, a.initial_balance
    )
    SELECT 1 FROM expected e FULL JOIN public.account_balances v
      ON e.user_id = v.user_id AND e.id = v.id
    WHERE e.id IS NULL OR v.id IS NULL OR e.balance IS DISTINCT FROM v.current_balance
  ) THEN
    RAISE EXCEPTION 'Divergência no cálculo de saldo';
  END IF;
  RAISE NOTICE 'Verificações estruturais e de saldo concluídas.';
END;
$$;
ROLLBACK;
