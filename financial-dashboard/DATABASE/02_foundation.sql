-- Fundação financeira. Requer 01_security.sql executado.
-- Executar uma vez no SQL Editor. Não contém dados pessoais.
BEGIN;

CREATE TABLE public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  type text NOT NULL CHECK (type IN ('checking','savings','cash','digital','other')),
  initial_balance numeric(14,2) NOT NULL DEFAULT 0,
  balance_start_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id)
);

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  type text NOT NULL CHECK (type IN ('income','expense')),
  color text CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text CHECK (icon IS NULL OR length(icon) <= 120),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id)
);
CREATE UNIQUE INDEX categories_owner_type_name_idx
  ON public.categories (user_id, type, lower(btrim(name)));

CREATE TABLE public.user_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  currency text NOT NULL DEFAULT 'BRL' CHECK (currency = 'BRL'),
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo' CHECK (length(btrim(timezone)) BETWEEN 1 AND 100),
  animations_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX accounts_owner_idx ON public.accounts (user_id);
CREATE INDEX categories_owner_idx ON public.categories (user_id);

-- A função é interna; não é exposta pela Data API.
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC, anon, authenticated;

-- Revogar permissões padrão antes de conceder apenas as necessárias.
-- Sem DELETE no cliente: desativar contas/categorias preserva referências históricas.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['accounts','categories','user_settings'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO authenticated', t);
    EXECUTE format(
      'CREATE POLICY owner_select ON public.%I FOR SELECT TO authenticated USING ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()))', t);
    EXECUTE format(
      'CREATE POLICY owner_insert ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()))', t);
    EXECUTE format(
      'CREATE POLICY owner_update ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid())) WITH CHECK ((SELECT public.is_financial_owner()) AND user_id = (SELECT auth.uid()))', t);
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.set_updated_at()', t);
  END LOOP;
END;
$$;

-- Propriedade, identificadores e datas de criação não são editáveis pelo cliente.
GRANT UPDATE (name, type, initial_balance, balance_start_date, is_active) ON public.accounts TO authenticated;
GRANT UPDATE (name, type, color, icon, is_active) ON public.categories TO authenticated;
GRANT UPDATE (timezone, animations_enabled) ON public.user_settings TO authenticated;

-- Inicializar preferências exclusivamente para os usuários já autorizados.
INSERT INTO public.user_settings (user_id)
SELECT user_id FROM private.authorized_users
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
