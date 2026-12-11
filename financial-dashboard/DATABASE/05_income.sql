-- Requer migrações 01 a 04. Executar uma vez, em ambiente de teste primeiro.
BEGIN;
-- FK composta protege também o tipo da categoria, inclusive após sua edição.
ALTER TABLE public.categories ADD CONSTRAINT categories_owner_id_type_unique UNIQUE (user_id,id,type);
CREATE TABLE public.income_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
 category_id uuid NOT NULL,
 category_type text GENERATED ALWAYS AS ('income'::text) STORED,
 amount numeric(14,2) NOT NULL CHECK (amount > 0 AND amount < 1000000000000),
 first_date date NOT NULL CHECK (first_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 frequency text NOT NULL CHECK (frequency IN ('once','weekly','fortnightly','monthly','yearly')),
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,id),
 FOREIGN KEY (user_id,category_id,category_type) REFERENCES public.categories(user_id,id,type) ON DELETE RESTRICT
);
CREATE TABLE public.income_occurrences (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 source_id uuid NOT NULL, name text NOT NULL, category_id uuid NOT NULL,
 category_type text GENERATED ALWAYS AS ('income'::text) STORED,
 planned_date date NOT NULL, planned_amount numeric(14,2) NOT NULL CHECK (planned_amount > 0 AND planned_amount < 1000000000000),
 transaction_id uuid,
 UNIQUE(user_id,source_id,planned_date), UNIQUE(user_id,transaction_id),
 FOREIGN KEY (user_id,source_id) REFERENCES public.income_sources(user_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (user_id,category_id,category_type) REFERENCES public.categories(user_id,id,type) ON DELETE RESTRICT,
 CONSTRAINT income_occurrences_transaction_fk FOREIGN KEY (user_id,transaction_id) REFERENCES public.transactions(user_id,id) ON DELETE RESTRICT
);
CREATE INDEX income_occurrences_owner_date_idx ON public.income_occurrences(user_id,planned_date);
CREATE INDEX income_sources_category_idx ON public.income_sources(user_id,category_id);
CREATE INDEX income_occurrences_category_idx ON public.income_occurrences(user_id,category_id);
ALTER TABLE public.income_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.income_occurrences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.income_sources,public.income_occurrences FROM PUBLIC,anon,authenticated;
GRANT SELECT,DELETE ON public.income_sources TO authenticated;
GRANT INSERT (name,category_id,amount,first_date,frequency,is_active), UPDATE (name,category_id,amount,first_date,frequency,is_active) ON public.income_sources TO authenticated;
GRANT SELECT ON public.income_occurrences TO authenticated;
CREATE POLICY owner_select ON public.income_sources FOR SELECT TO authenticated USING ((SELECT public.is_financial_owner()) AND user_id=(SELECT auth.uid()));
CREATE POLICY owner_insert ON public.income_sources FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_financial_owner()) AND user_id=(SELECT auth.uid()));
CREATE POLICY owner_update ON public.income_sources FOR UPDATE TO authenticated USING ((SELECT public.is_financial_owner()) AND user_id=(SELECT auth.uid())) WITH CHECK ((SELECT public.is_financial_owner()) AND user_id=(SELECT auth.uid()));
CREATE POLICY owner_delete ON public.income_sources FOR DELETE TO authenticated USING ((SELECT public.is_financial_owner()) AND user_id=(SELECT auth.uid()));
CREATE POLICY owner_select ON public.income_occurrences FOR SELECT TO authenticated USING ((SELECT public.is_financial_owner()) AND user_id=(SELECT auth.uid()));
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.income_sources FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
CREATE FUNCTION private.validate_income_source() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' OR NEW.category_id IS DISTINCT FROM OLD.category_id OR (NEW.is_active AND NOT OLD.is_active) THEN
   PERFORM 1 FROM public.categories WHERE user_id=NEW.user_id AND id=NEW.category_id AND type='income' AND is_active FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Selecione uma categoria de receita ativa.' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION private.validate_income_source() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_income_source BEFORE INSERT OR UPDATE ON public.income_sources FOR EACH ROW EXECUTE FUNCTION private.validate_income_source();
-- Impedir que uma receita vinculada vire uma despesa/transferência. Edições de
-- valor, data e conta seguem as validações existentes; a leitura usa o registro real.
CREATE FUNCTION private.guard_income_transaction() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.type <> 'income' AND EXISTS (SELECT 1 FROM public.income_occurrences o WHERE o.user_id=OLD.user_id AND o.transaction_id=OLD.id) THEN
   RAISE EXCEPTION 'Uma movimentação vinculada a rendimento deve continuar sendo receita.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION private.guard_income_transaction() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_income_transaction BEFORE UPDATE OF type ON public.transactions FOR EACH ROW EXECUTE FUNCTION private.guard_income_transaction();
-- Geração explícita, serializada por origem. Um mês já materializado para uma
-- origem permanece como snapshot, inclusive após alterações de frequência/valor.
CREATE FUNCTION public.generate_income_month(p_month date) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); s public.income_sources%ROWTYPE; d date; month_end date; n integer:=0;
BEGIN
 IF u IS NULL OR NOT public.is_financial_owner() THEN RAISE EXCEPTION 'Acesso negado.' USING ERRCODE='42501'; END IF;
 IF p_month IS NULL OR p_month NOT BETWEEN DATE '1900-01-01' AND DATE '9999-12-01' OR extract(day FROM p_month)<>1 THEN RAISE EXCEPTION 'Mês inválido.' USING ERRCODE='22023'; END IF;
 month_end:=(p_month+interval '1 month')::date-1;
 FOR s IN SELECT * FROM public.income_sources WHERE user_id=u AND is_active AND first_date<=month_end ORDER BY id FOR UPDATE LOOP
   IF EXISTS (SELECT 1 FROM public.income_occurrences WHERE user_id=u AND source_id=s.id AND planned_date BETWEEN p_month AND month_end) THEN CONTINUE; END IF;
   PERFORM 1 FROM public.categories WHERE user_id=u AND id=s.category_id AND type='income' AND is_active FOR SHARE;
   IF NOT FOUND THEN CONTINUE; END IF;
   FOR d IN SELECT p_month+i FROM generate_series(0,month_end-p_month) AS g(i) LOOP
     IF d<s.first_date THEN CONTINUE; END IF;
     IF (s.frequency='once' AND d=s.first_date)
       OR (s.frequency='weekly' AND (d-s.first_date)%7=0)
       OR (s.frequency='fortnightly' AND (d-s.first_date)%14=0)
       OR (s.frequency IN ('monthly','yearly') AND extract(day FROM d)=least(extract(day FROM s.first_date),extract(day FROM month_end)) AND (s.frequency='monthly' OR extract(month FROM d)=extract(month FROM s.first_date))) THEN
       INSERT INTO public.income_occurrences(user_id,source_id,name,category_id,planned_date,planned_amount) VALUES(u,s.id,s.name,s.category_id,d,s.amount);
       n:=n+1;
     END IF;
   END LOOP;
 END LOOP;
 RETURN n;
END; $$;
-- Confirmação atômica: lock da previsão + INSERT + vínculo na mesma transação.
-- Repetir após perda da resposta devolve o ID existente, sem criar nova receita.
CREATE FUNCTION public.receive_income(p_occurrence uuid,p_account uuid,p_date date,p_amount numeric,p_payment text,p_category uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); o public.income_occurrences%ROWTYPE; t uuid;
BEGIN
 IF u IS NULL OR NOT public.is_financial_owner() THEN RAISE EXCEPTION 'Acesso negado.' USING ERRCODE='42501'; END IF;
 SELECT * INTO o FROM public.income_occurrences WHERE id=p_occurrence AND user_id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Previsão indisponível.' USING ERRCODE='22023'; END IF;
 IF o.transaction_id IS NOT NULL THEN RETURN o.transaction_id; END IF;
 IF p_amount IS NULL OR NOT (p_amount>0 AND p_amount<1000000000000) OR p_amount<>round(p_amount,2) OR p_date IS NULL OR NOT isfinite(p_date) OR p_date> (now() AT TIME ZONE 'America/Sao_Paulo')::date OR p_payment IS NULL THEN
   RAISE EXCEPTION 'Dados de recebimento inválidos.' USING ERRCODE='22023';
 END IF;
 -- A categoria efetiva pode diferir da prevista; a previsão permanece intacta.
 PERFORM 1 FROM public.categories WHERE user_id=u AND id=p_category AND type='income' AND is_active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Selecione uma categoria de receita ativa.' USING ERRCODE='23514'; END IF;
 INSERT INTO public.transactions(user_id,type,description,amount,transaction_date,account_id,category_id,payment_method) VALUES(u,'income',o.name,p_amount,p_date,p_account,p_category,p_payment) RETURNING id INTO t;
 UPDATE public.income_occurrences SET transaction_id=t WHERE id=o.id AND user_id=u;
 RETURN t;
END; $$;
-- Desfaz um recebimento incorreto de forma explícita, restaurando a previsão.
-- O ID esperado impede apagar uma nova confirmação por repetição de requisição.
CREATE FUNCTION public.undo_income_receipt(p_occurrence uuid,p_transaction uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); o public.income_occurrences%ROWTYPE;
BEGIN
 IF u IS NULL OR NOT public.is_financial_owner() THEN RAISE EXCEPTION 'Acesso negado.' USING ERRCODE='42501'; END IF;
 SELECT * INTO o FROM public.income_occurrences WHERE id=p_occurrence AND user_id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Previsão indisponível.' USING ERRCODE='22023'; END IF;
 IF o.transaction_id IS NULL THEN RETURN false; END IF;
 IF p_transaction IS DISTINCT FROM o.transaction_id THEN RAISE EXCEPTION 'Recebimento mudou. Atualize a lista.' USING ERRCODE='22023'; END IF;
 UPDATE public.income_occurrences SET transaction_id=NULL WHERE id=o.id AND user_id=u;
 DELETE FROM public.transactions WHERE id=p_transaction AND user_id=u AND type='income';
 IF NOT FOUND THEN RAISE EXCEPTION 'Movimentação indisponível.'; END IF;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.generate_income_month(date),public.receive_income(uuid,uuid,date,numeric,text,uuid),public.undo_income_receipt(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.generate_income_month(date),public.receive_income(uuid,uuid,date,numeric,text,uuid),public.undo_income_receipt(uuid,uuid) TO authenticated;
COMMIT;
