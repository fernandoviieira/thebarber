-- =====================================================================
-- Baseline do schema remoto (projeto qqoblhlnefpgdrzeatxj), gerado com
-- `supabase db dump --linked` em 2026-12-17, já com o endurecimento de RLS.
--
-- Esta migration representa o banco de produção como ele já existe: no
-- remoto ela é marcada como aplicada (supabase migration repair), não executada.
-- Serve para recriar o banco do zero (ambiente local/staging) e como fonte
-- de verdade versionada daqui para frente: toda mudança de schema nova
-- deve ser uma migration nova em supabase/migrations/.
-- =====================================================================




SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."appointments_client_guard"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.is_client_request() then return new; end if;
  if public.is_shop_admin(old.barbershop_id) and public.is_shop_admin(new.barbershop_id) then
    return new;
  end if;

  if new.status is distinct from 'cancelado' or old.status not in ('pendente', 'confirmado') then
    raise exception 'Cliente só pode cancelar o próprio agendamento' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
    raise exception 'Cliente só pode alterar o status do agendamento' using errcode = '42501';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."appointments_client_guard"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."barbershops_billing_guard"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.is_client_request() then return new; end if;

  if tg_op = 'INSERT' then
    new.subscription_status := 'trialing';
    new.trial_ends_at       := now() + interval '20 days';
    new.expires_at          := new.trial_ends_at;
    new.current_plan        := null;
    new.subscription_id     := null;
    new.stripe_customer_id  := null;
  else
    new.owner_id            := old.owner_id;
    new.subscription_status := old.subscription_status;
    new.trial_ends_at       := old.trial_ends_at;
    new.expires_at          := old.expires_at;
    new.current_plan        := old.current_plan;
    new.subscription_id     := old.subscription_id;
    new.stripe_customer_id  := old.stripe_customer_id;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."barbershops_billing_guard"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_admin"() RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 
    FROM profiles -- ou sua tabela de admins
    WHERE id = auth.uid() 
    AND role = 'admin' -- ou a lógica que você usa
  );
END;
$$;


ALTER FUNCTION "public"."check_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_appointment_validity"("appointment_time" timestamp without time zone, "barber_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Sua lógica de validação aqui
END;
$$;


ALTER FUNCTION "public"."check_appointment_validity"("appointment_time" timestamp without time zone, "barber_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_appointment_safe"("p_customer_name" "text", "p_customer_phone" "text", "p_service" "text", "p_barber" "text", "p_barber_id" "uuid", "p_date" "date", "p_time" "text", "p_price" numeric, "p_original_price" numeric, "p_status" "text", "p_barbershop_id" "uuid", "p_user_id" "uuid" DEFAULT NULL::"uuid", "p_duration" integer DEFAULT NULL::integer, "p_created_by_admin" boolean DEFAULT false, "p_tip_amount" numeric DEFAULT 0, "p_payment_method" "text" DEFAULT NULL::"text", "p_venda_id" "uuid" DEFAULT NULL::"uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_uid       uuid := auth.uid();
  v_is_admin  boolean;
  v_status    text    := p_status;
  v_user      uuid    := p_user_id;
  v_price     numeric := p_price;
  v_original  numeric := p_original_price;
  v_duration  integer := coalesce(p_duration, 30);
  v_payment   text    := p_payment_method;
  v_tip       numeric := p_tip_amount;
  v_venda     uuid    := p_venda_id;
  v_by_admin  boolean := p_created_by_admin;
  v_names     text[];
  v_matched   integer;
  v_sum       numeric;
  v_dur_sum   integer;
  v_sub_id    uuid;
  v_limit     integer;
  v_used      integer;
  v_start     integer;
  v_end       integer;
  v_count     integer;
  v_new_id    uuid;
begin
  if v_uid is null then
    return json_build_object('success', false, 'error', 'Faça login para agendar.');
  end if;

  if not exists (select 1 from barbers where id = p_barber_id and barbershop_id = p_barbershop_id) then
    return json_build_object('success', false, 'error', 'Profissional inválido.');
  end if;

  v_is_admin := public.is_shop_admin(p_barbershop_id);

  if not v_is_admin then
    if p_date < (now() at time zone 'America/Sao_Paulo')::date then
      return json_build_object('success', false, 'error', 'Data inválida.');
    end if;

    -- Preço e duração vêm do cadastro de serviços ("Corte, Barba" -> 2 serviços)
    v_names := array(
      select distinct btrim(x) from unnest(string_to_array(p_service, ',')) x where btrim(x) <> ''
    );
    select count(*), coalesce(sum(price), 0), coalesce(sum(dur), 0)
      into v_matched, v_sum, v_dur_sum
      from (
        select name, min(price) as price,
               min(coalesce(nullif(regexp_replace(duration, '\D', '', 'g'), '')::integer, 0)) as dur
        from services
        where barbershop_id = p_barbershop_id and name = any(v_names)
        group by name
      ) t;

    if v_matched <> coalesce(cardinality(v_names), 0) or v_matched = 0 then
      -- Fallback: nome de serviço que contém vírgula
      select count(*), coalesce(sum(price), 0), coalesce(sum(dur), 0)
        into v_matched, v_sum, v_dur_sum
        from (
          select name, min(price) as price,
                 min(coalesce(nullif(regexp_replace(duration, '\D', '', 'g'), '')::integer, 0)) as dur
          from services
          where barbershop_id = p_barbershop_id and name = btrim(p_service)
          group by name
        ) t;
      if v_matched <> 1 then
        return json_build_object('success', false, 'error', 'Serviço inválido.');
      end if;
    end if;

    v_status   := 'pendente';
    v_user     := v_uid;
    v_by_admin := false;
    v_tip      := 0;
    v_venda    := null;
    v_original := v_sum;
    v_price    := v_sum;
    v_duration := case when v_dur_sum > 0 then v_dur_sum else 30 end;
    v_payment  := null;

    if p_payment_method = 'plano' then
      select s.id, coalesce(pl.limit_services, 0)
        into v_sub_id, v_limit
        from club_subscriptions s
        join club_plans pl on pl.id = s.plan_id
       where s.customer_id = v_uid
         and s.barbershop_id = p_barbershop_id
         and s.status = 'active'
       order by s.created_at desc
       limit 1
       for update of s;

      if v_sub_id is null then
        return json_build_object('success', false, 'error', 'Você não possui um plano ativo nesta barbearia.');
      end if;

      select count(*) into v_used from club_usage_history where subscription_id = v_sub_id;
      if v_used >= v_limit then
        return json_build_object('success', false, 'error', 'Seu plano não possui mais créditos disponíveis. Agende sem o plano.');
      end if;

      v_price   := 0;
      v_payment := 'plano';
    end if;
  end if;

  -- Serializa reservas do mesmo barbeiro/dia (evita agendamento em dobro)
  perform pg_advisory_xact_lock(hashtext(p_barber_id::text || p_date::text));

  v_start := (split_part(p_time, ':', 1)::integer * 60) + split_part(p_time, ':', 2)::integer;
  v_end   := v_start + v_duration;

  select count(*) into v_count
    from appointments
   where barber_id = p_barber_id
     and date = p_date
     and status in ('pendente', 'confirmado')
     and v_start < ((split_part(time, ':', 1)::integer * 60) + split_part(time, ':', 2)::integer + coalesce(duration, 30))
     and v_end   > ((split_part(time, ':', 1)::integer * 60) + split_part(time, ':', 2)::integer);

  if v_count > 0 then
    return json_build_object('success', false, 'error', 'Este horário entra em conflito com outro agendamento já existente.');
  end if;

  insert into appointments (
    customer_name, customer_phone, service, barber, barber_id,
    date, time, price, original_price, status, barbershop_id,
    user_id, duration, created_by_admin, tip_amount, payment_method, venda_id
  ) values (
    p_customer_name, p_customer_phone, p_service, p_barber, p_barber_id,
    p_date, p_time, v_price, v_original, v_status, p_barbershop_id,
    v_user, v_duration, v_by_admin, v_tip, v_payment, v_venda
  )
  returning id into v_new_id;

  if v_sub_id is not null then
    insert into club_usage_history (subscription_id, appointment_id, used_at)
    values (v_sub_id, v_new_id, now());
  end if;

  -- 'appointment_id' é o nome que o frontend lê; 'id' mantido por compatibilidade
  return json_build_object('success', true, 'id', v_new_id, 'appointment_id', v_new_id);
end;
$$;


ALTER FUNCTION "public"."create_appointment_safe"("p_customer_name" "text", "p_customer_phone" "text", "p_service" "text", "p_barber" "text", "p_barber_id" "uuid", "p_date" "date", "p_time" "text", "p_price" numeric, "p_original_price" numeric, "p_status" "text", "p_barbershop_id" "uuid", "p_user_id" "uuid", "p_duration" integer, "p_created_by_admin" boolean, "p_tip_amount" numeric, "p_payment_method" "text", "p_venda_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_busy_slots"("p_barbershop_id" "uuid", "p_from" "date" DEFAULT NULL::"date") RETURNS TABLE("barber_id" "uuid", "barber" "text", "date" "date", "time" "text", "duration" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select a.barber_id, a.barber, a.date, a.time, coalesce(a.duration, 30)
    from appointments a
   where a.barbershop_id = p_barbershop_id
     and a.status <> 'cancelado'
     and a.date >= coalesce(p_from, (now() at time zone 'America/Sao_Paulo')::date);
$$;


ALTER FUNCTION "public"."get_busy_slots"("p_barbershop_id" "uuid", "p_from" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_role text := case when new.raw_user_meta_data->>'role' = 'admin' then 'admin' else 'client' end;
  v_shop uuid;
begin
  begin
    v_shop := nullif(new.raw_user_meta_data->>'barbershop_id', '')::uuid;
  exception when others then
    v_shop := null;
  end;

  -- Admin recém-cadastrado ainda não tem barbearia (cria em /registrar)
  if v_role = 'admin' then v_shop := null; end if;
  if v_shop is not null and not exists (select 1 from barbershops where id = v_shop) then
    v_shop := null;
  end if;

  insert into public.profiles (id, full_name, role, barbershop_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', 'Usuário Novo'),
    v_role,
    v_shop
  );
  return new;
end;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin_of"("p_user" "uuid", "p_barbershop" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select p_user is not null and p_barbershop is not null and (
    exists (select 1 from barbershops b where b.id = p_barbershop and b.owner_id = p_user)
    or exists (select 1 from barbershop_admins a where a.barbershop_id = p_barbershop and a.user_id = p_user)
  );
$$;


ALTER FUNCTION "public"."is_admin_of"("p_user" "uuid", "p_barbershop" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_client_request"() RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  select coalesce(auth.role(), '') in ('authenticated', 'anon');
$$;


ALTER FUNCTION "public"."is_client_request"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_shop_admin"("p_barbershop" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select public.is_admin_of(auth.uid(), p_barbershop);
$$;


ALTER FUNCTION "public"."is_shop_admin"("p_barbershop" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."profiles_guard"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.is_client_request() then return new; end if;

  if tg_op = 'UPDATE' and new.id is distinct from old.id then
    raise exception 'Não é permitido alterar o id do perfil' using errcode = '42501';
  end if;

  if new.role is null or new.role not in ('admin', 'client') then
    raise exception 'role inválido' using errcode = '42501';
  end if;

  if new.role = 'admin'
     and new.barbershop_id is not null
     and (tg_op = 'INSERT'
          or new.role is distinct from old.role
          or new.barbershop_id is distinct from old.barbershop_id)
     and not public.is_admin_of(new.id, new.barbershop_id) then
    raise exception 'Somente o dono pode ser admin desta barbearia' using errcode = '42501';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."profiles_guard"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."appointments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "customer_name" "text" NOT NULL,
    "customer_phone" "text" NOT NULL,
    "service" "text" NOT NULL,
    "barber" "text" NOT NULL,
    "date" "date" NOT NULL,
    "time" "text" NOT NULL,
    "price" numeric NOT NULL,
    "status" "text" DEFAULT 'confirmado'::"text",
    "user_id" "uuid" DEFAULT "auth"."uid"(),
    "barbershop_id" "uuid",
    "payment_method" "text" DEFAULT 'dinheiro'::"text",
    "gateway_fee" numeric(10,2) DEFAULT 0,
    "product_commission" numeric DEFAULT 0,
    "tip_amount" numeric DEFAULT 0,
    "is_package_redemption" boolean DEFAULT false,
    "duration" integer DEFAULT 30,
    "venda_id" "text",
    "created_by_admin" boolean DEFAULT false,
    "barber_id" "uuid",
    "original_price" numeric(10,2)
);

ALTER TABLE ONLY "public"."appointments" REPLICA IDENTITY FULL;


ALTER TABLE "public"."appointments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."barber_advances" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "barbershop_id" "uuid" NOT NULL,
    "barber_id" "uuid" NOT NULL,
    "description" "text" NOT NULL,
    "amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."barber_advances" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."barbers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "name" "text" NOT NULL,
    "specialties" "text"[],
    "rating" double precision DEFAULT 5.0,
    "photo" "text",
    "barbershop_id" "uuid",
    "commission_rate" numeric DEFAULT 0,
    "expenses" numeric DEFAULT 0,
    "work_days" "jsonb" DEFAULT '{"0": {"end": "19:00", "start": "09:00", "active": false}, "1": {"end": "19:00", "start": "09:00", "active": true}, "2": {"end": "19:00", "start": "09:00", "active": true}, "3": {"end": "19:00", "start": "09:00", "active": true}, "4": {"end": "19:00", "start": "09:00", "active": true}, "5": {"end": "19:00", "start": "09:00", "active": true}, "6": {"end": "19:00", "start": "09:00", "active": true}}'::"jsonb"
);


ALTER TABLE "public"."barbers" OWNER TO "postgres";


COMMENT ON COLUMN "public"."barbers"."expenses" IS 'Valor de vales ou adiantamentos pendentes do profissional';



CREATE TABLE IF NOT EXISTS "public"."barbershop_admins" (
    "barbershop_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."barbershop_admins" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."barbershop_settings" (
    "barbershop_id" "uuid" NOT NULL,
    "fee_debito" numeric(10,2) DEFAULT 1.99,
    "fee_credito" numeric(10,2) DEFAULT 4.99,
    "fee_pix" numeric(10,2) DEFAULT 0,
    "fee_dinheiro" numeric(10,2) DEFAULT 0,
    "is_closed" boolean DEFAULT false,
    "opening_time" "text" DEFAULT '08:00'::"text",
    "closing_time" "text" DEFAULT '20:00'::"text"
);


ALTER TABLE "public"."barbershop_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."barbershops" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "owner_id" "uuid",
    "address" "text",
    "stripe_customer_id" "text",
    "subscription_id" "text",
    "subscription_status" "text" DEFAULT 'trialing'::"text",
    "current_plan" "text",
    "trial_ends_at" timestamp with time zone DEFAULT ("now"() + '7 days'::interval),
    "expires_at" timestamp with time zone,
    "phone" "text"
);


ALTER TABLE "public"."barbershops" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cash_flow" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "barbershop_id" "uuid",
    "opened_at" timestamp with time zone DEFAULT "now"(),
    "closed_at" timestamp with time zone,
    "initial_value" numeric(10,2) DEFAULT 0.00,
    "expected_value" numeric(10,2) DEFAULT 0.00,
    "final_value" numeric(10,2) DEFAULT 0.00,
    "status" "text" DEFAULT 'open'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "type" "text",
    "description" "text",
    "payment_method" "text",
    "cash_flow_id" "uuid",
    CONSTRAINT "cash_flow_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'closed'::"text"])))
);


ALTER TABLE "public"."cash_flow" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cash_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cash_flow_id" "uuid",
    "barbershop_id" "uuid",
    "amount" numeric(10,2) NOT NULL,
    "type" "text" DEFAULT 'venda'::"text",
    "description" "text",
    "payment_method" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."cash_transactions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."club_plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "barbershop_id" "uuid",
    "name" "text" NOT NULL,
    "description" "text",
    "price" numeric(10,2) NOT NULL,
    "interval" "text" DEFAULT 'month'::"text",
    "limit_services" integer NOT NULL,
    "stripe_price_id" "text",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "stripe_product_id" "text"
);


ALTER TABLE "public"."club_plans" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."club_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "barbershop_id" "uuid",
    "customer_id" "uuid",
    "plan_id" "uuid",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "current_period_start" timestamp with time zone DEFAULT "now"() NOT NULL,
    "current_period_end" timestamp with time zone NOT NULL,
    "stripe_subscription_id" "text",
    "cancel_at_period_end" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."club_subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."club_usage_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "subscription_id" "uuid",
    "appointment_id" "uuid",
    "used_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."club_usage_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."customer_packages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "customer_id" "uuid",
    "barbershop_id" "uuid",
    "package_name" "text" NOT NULL,
    "total_credits" integer NOT NULL,
    "used_credits" integer DEFAULT 0,
    "price_paid" numeric(10,2),
    "expires_at" "date",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."customer_packages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."customers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "barbershop_id" "uuid",
    "name" "text" NOT NULL,
    "phone" "text",
    "email" "text",
    "total_spent" numeric(10,2) DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "birth_date" "date"
);


ALTER TABLE "public"."customers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expenses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "barbershop_id" "uuid",
    "description" "text" NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "category" "text" DEFAULT 'Geral'::"text",
    "date" "date" DEFAULT CURRENT_DATE,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "payment_method" "text" DEFAULT 'dinheiro'::"text"
);


ALTER TABLE "public"."expenses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."inventory" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "barbershop_id" "uuid",
    "name" "text" NOT NULL,
    "category" "text",
    "current_stock" integer DEFAULT 0,
    "min_stock" integer DEFAULT 5,
    "price_cost" numeric(10,2),
    "price_sell" numeric(10,2),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "commission_rate" numeric DEFAULT 0
);

ALTER TABLE ONLY "public"."inventory" REPLICA IDENTITY FULL;


ALTER TABLE "public"."inventory" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text",
    "role" "text" DEFAULT 'client'::"text",
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "barbershop_id" "uuid",
    "phone" "text",
    CONSTRAINT "profiles_role_check" CHECK (("role" = ANY (ARRAY['admin'::"text", 'client'::"text"])))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."services" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "name" "text" NOT NULL,
    "price" numeric NOT NULL,
    "duration" "text" NOT NULL,
    "barbershop_id" "uuid"
);


ALTER TABLE "public"."services" OWNER TO "postgres";


ALTER TABLE ONLY "public"."appointments"
    ADD CONSTRAINT "appointments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."barber_advances"
    ADD CONSTRAINT "barber_advances_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."barbers"
    ADD CONSTRAINT "barbers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."barbershop_admins"
    ADD CONSTRAINT "barbershop_admins_pkey" PRIMARY KEY ("barbershop_id", "user_id");



ALTER TABLE ONLY "public"."barbershop_settings"
    ADD CONSTRAINT "barbershop_settings_pkey" PRIMARY KEY ("barbershop_id");



ALTER TABLE ONLY "public"."barbershops"
    ADD CONSTRAINT "barbershops_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."barbershops"
    ADD CONSTRAINT "barbershops_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."barbershops"
    ADD CONSTRAINT "barbershops_stripe_customer_id_key" UNIQUE ("stripe_customer_id");



ALTER TABLE ONLY "public"."barbershops"
    ADD CONSTRAINT "barbershops_subscription_id_key" UNIQUE ("subscription_id");



ALTER TABLE ONLY "public"."cash_flow"
    ADD CONSTRAINT "cash_flow_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cash_transactions"
    ADD CONSTRAINT "cash_transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."club_plans"
    ADD CONSTRAINT "club_plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."club_subscriptions"
    ADD CONSTRAINT "club_subscriptions_customer_id_key" UNIQUE ("customer_id");



ALTER TABLE ONLY "public"."club_subscriptions"
    ADD CONSTRAINT "club_subscriptions_customer_id_unique" UNIQUE ("customer_id");



ALTER TABLE ONLY "public"."club_subscriptions"
    ADD CONSTRAINT "club_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."club_usage_history"
    ADD CONSTRAINT "club_usage_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."customer_packages"
    ADD CONSTRAINT "customer_packages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."customers"
    ADD CONSTRAINT "customers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inventory"
    ADD CONSTRAINT "inventory_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_appointments_barber_id" ON "public"."appointments" USING "btree" ("barber_id");



CREATE INDEX "idx_appointments_date" ON "public"."appointments" USING "btree" ("date");



CREATE INDEX "idx_barbershops_stripe_customer" ON "public"."barbershops" USING "btree" ("stripe_customer_id");



CREATE INDEX "idx_cash_flow_status" ON "public"."cash_flow" USING "btree" ("barbershop_id", "status");



CREATE INDEX "idx_cash_transactions_flow" ON "public"."cash_transactions" USING "btree" ("cash_flow_id");



CREATE INDEX "idx_club_plans_barbershop" ON "public"."club_plans" USING "btree" ("barbershop_id");



CREATE INDEX "idx_club_subs_barbershop" ON "public"."club_subscriptions" USING "btree" ("barbershop_id");



CREATE INDEX "idx_club_subs_customer" ON "public"."club_subscriptions" USING "btree" ("customer_id");



CREATE INDEX "idx_expenses_date" ON "public"."expenses" USING "btree" ("date");



CREATE UNIQUE INDEX "idx_no_double_booking" ON "public"."appointments" USING "btree" ("barber", "date", "time", "barbershop_id") WHERE ("status" = ANY (ARRAY['confirmado'::"text", 'pendente'::"text"]));



CREATE INDEX "idx_venda_id" ON "public"."appointments" USING "btree" ("venda_id");



CREATE UNIQUE INDEX "unique_appointment_slot" ON "public"."appointments" USING "btree" ("barber_id", "date", "time") WHERE ("status" = ANY (ARRAY['pendente'::"text", 'confirmado'::"text"]));



CREATE OR REPLACE TRIGGER "appointments_client_guard" BEFORE UPDATE ON "public"."appointments" FOR EACH ROW EXECUTE FUNCTION "public"."appointments_client_guard"();



CREATE OR REPLACE TRIGGER "barbershops_billing_guard" BEFORE INSERT OR UPDATE ON "public"."barbershops" FOR EACH ROW EXECUTE FUNCTION "public"."barbershops_billing_guard"();



CREATE OR REPLACE TRIGGER "profiles_guard" BEFORE INSERT OR UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."profiles_guard"();



ALTER TABLE ONLY "public"."appointments"
    ADD CONSTRAINT "appointments_barber_id_fkey" FOREIGN KEY ("barber_id") REFERENCES "public"."barbers"("id");



ALTER TABLE ONLY "public"."appointments"
    ADD CONSTRAINT "appointments_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id");



ALTER TABLE ONLY "public"."appointments"
    ADD CONSTRAINT "appointments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."barber_advances"
    ADD CONSTRAINT "barber_advances_barber_id_fkey" FOREIGN KEY ("barber_id") REFERENCES "public"."barbers"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."barber_advances"
    ADD CONSTRAINT "barber_advances_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."barbers"
    ADD CONSTRAINT "barbers_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id");



ALTER TABLE ONLY "public"."barbershop_admins"
    ADD CONSTRAINT "barbershop_admins_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."barbershop_admins"
    ADD CONSTRAINT "barbershop_admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."barbershop_settings"
    ADD CONSTRAINT "barbershop_settings_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."barbershops"
    ADD CONSTRAINT "barbershops_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."cash_flow"
    ADD CONSTRAINT "cash_flow_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cash_transactions"
    ADD CONSTRAINT "cash_transactions_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id");



ALTER TABLE ONLY "public"."cash_transactions"
    ADD CONSTRAINT "cash_transactions_cash_flow_id_fkey" FOREIGN KEY ("cash_flow_id") REFERENCES "public"."cash_flow"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_plans"
    ADD CONSTRAINT "club_plans_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_subscriptions"
    ADD CONSTRAINT "club_subscriptions_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_subscriptions"
    ADD CONSTRAINT "club_subscriptions_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_subscriptions"
    ADD CONSTRAINT "club_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."club_plans"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_usage_history"
    ADD CONSTRAINT "club_usage_history_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_usage_history"
    ADD CONSTRAINT "club_usage_history_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "public"."club_subscriptions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."customer_packages"
    ADD CONSTRAINT "customer_packages_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."customer_packages"
    ADD CONSTRAINT "customer_packages_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."customers"
    ADD CONSTRAINT "customers_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inventory"
    ADD CONSTRAINT "inventory_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_barbershop_id_fkey" FOREIGN KEY ("barbershop_id") REFERENCES "public"."barbershops"("id") ON DELETE CASCADE;



ALTER TABLE "public"."appointments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "appointments_admin_delete" ON "public"."appointments" FOR DELETE TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id"));



CREATE POLICY "appointments_admin_insert" ON "public"."appointments" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



CREATE POLICY "appointments_select" ON "public"."appointments" FOR SELECT TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_shop_admin"("barbershop_id")));



CREATE POLICY "appointments_update" ON "public"."appointments" FOR UPDATE TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_shop_admin"("barbershop_id"))) WITH CHECK ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_shop_admin"("barbershop_id")));



ALTER TABLE "public"."barber_advances" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "barber_advances_admin_all" ON "public"."barber_advances" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



ALTER TABLE "public"."barbers" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "barbers_admin_all" ON "public"."barbers" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



CREATE POLICY "barbers_select_public" ON "public"."barbers" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."barbershop_admins" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "barbershop_admins_select_own" ON "public"."barbershop_admins" FOR SELECT TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_shop_admin"("barbershop_id")));



ALTER TABLE "public"."barbershop_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."barbershops" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "barbershops_delete_owner" ON "public"."barbershops" FOR DELETE TO "authenticated" USING (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "barbershops_insert_owner" ON "public"."barbershops" FOR INSERT TO "authenticated" WITH CHECK (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "barbershops_select_public" ON "public"."barbershops" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "barbershops_update_admin" ON "public"."barbershops" FOR UPDATE TO "authenticated" USING ("public"."is_shop_admin"("id")) WITH CHECK ("public"."is_shop_admin"("id"));



ALTER TABLE "public"."cash_flow" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cash_flow_admin_all" ON "public"."cash_flow" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



ALTER TABLE "public"."cash_transactions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cash_transactions_admin_all" ON "public"."cash_transactions" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



ALTER TABLE "public"."club_plans" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "club_plans_admin_all" ON "public"."club_plans" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



CREATE POLICY "club_plans_select" ON "public"."club_plans" FOR SELECT TO "authenticated", "anon" USING ((("is_active" = true) OR "public"."is_shop_admin"("barbershop_id") OR (EXISTS ( SELECT 1
   FROM "public"."club_subscriptions" "s"
  WHERE (("s"."plan_id" = "club_plans"."id") AND ("s"."customer_id" = ( SELECT "auth"."uid"() AS "uid")))))));



ALTER TABLE "public"."club_subscriptions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "club_subscriptions_admin_all" ON "public"."club_subscriptions" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



CREATE POLICY "club_subscriptions_select" ON "public"."club_subscriptions" FOR SELECT TO "authenticated" USING ((("customer_id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_shop_admin"("barbershop_id")));



CREATE POLICY "club_usage_admin_all" ON "public"."club_usage_history" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."club_subscriptions" "s"
  WHERE (("s"."id" = "club_usage_history"."subscription_id") AND "public"."is_shop_admin"("s"."barbershop_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."club_subscriptions" "s"
  WHERE (("s"."id" = "club_usage_history"."subscription_id") AND "public"."is_shop_admin"("s"."barbershop_id")))));



ALTER TABLE "public"."club_usage_history" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "club_usage_select" ON "public"."club_usage_history" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."club_subscriptions" "s"
  WHERE (("s"."id" = "club_usage_history"."subscription_id") AND (("s"."customer_id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_shop_admin"("s"."barbershop_id"))))));



ALTER TABLE "public"."customer_packages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "customer_packages_admin_all" ON "public"."customer_packages" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



ALTER TABLE "public"."customers" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "customers_admin_all" ON "public"."customers" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



CREATE POLICY "customers_select_own" ON "public"."customers" FOR SELECT TO "authenticated" USING (("email" = ( SELECT ("auth"."jwt"() ->> 'email'::"text"))));



ALTER TABLE "public"."expenses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expenses_admin_all" ON "public"."expenses" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



ALTER TABLE "public"."inventory" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "inventory_admin_all" ON "public"."inventory" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_insert_self" ON "public"."profiles" FOR INSERT TO "authenticated" WITH CHECK (("id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "profiles_select" ON "public"."profiles" FOR SELECT TO "authenticated" USING ((("id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_shop_admin"("barbershop_id") OR (EXISTS ( SELECT 1
   FROM "public"."club_subscriptions" "s"
  WHERE (("s"."customer_id" = "profiles"."id") AND "public"."is_shop_admin"("s"."barbershop_id"))))));



CREATE POLICY "profiles_update_self" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."services" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "services_admin_all" ON "public"."services" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



CREATE POLICY "services_select_public" ON "public"."services" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "settings_admin_all" ON "public"."barbershop_settings" TO "authenticated" USING ("public"."is_shop_admin"("barbershop_id")) WITH CHECK ("public"."is_shop_admin"("barbershop_id"));



CREATE POLICY "settings_select_public" ON "public"."barbershop_settings" FOR SELECT TO "authenticated", "anon" USING (true);





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";









GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































GRANT ALL ON FUNCTION "public"."appointments_client_guard"() TO "anon";
GRANT ALL ON FUNCTION "public"."appointments_client_guard"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."appointments_client_guard"() TO "service_role";



GRANT ALL ON FUNCTION "public"."barbershops_billing_guard"() TO "anon";
GRANT ALL ON FUNCTION "public"."barbershops_billing_guard"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."barbershops_billing_guard"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_appointment_validity"("appointment_time" timestamp without time zone, "barber_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."check_appointment_validity"("appointment_time" timestamp without time zone, "barber_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_appointment_validity"("appointment_time" timestamp without time zone, "barber_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_appointment_safe"("p_customer_name" "text", "p_customer_phone" "text", "p_service" "text", "p_barber" "text", "p_barber_id" "uuid", "p_date" "date", "p_time" "text", "p_price" numeric, "p_original_price" numeric, "p_status" "text", "p_barbershop_id" "uuid", "p_user_id" "uuid", "p_duration" integer, "p_created_by_admin" boolean, "p_tip_amount" numeric, "p_payment_method" "text", "p_venda_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_appointment_safe"("p_customer_name" "text", "p_customer_phone" "text", "p_service" "text", "p_barber" "text", "p_barber_id" "uuid", "p_date" "date", "p_time" "text", "p_price" numeric, "p_original_price" numeric, "p_status" "text", "p_barbershop_id" "uuid", "p_user_id" "uuid", "p_duration" integer, "p_created_by_admin" boolean, "p_tip_amount" numeric, "p_payment_method" "text", "p_venda_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_appointment_safe"("p_customer_name" "text", "p_customer_phone" "text", "p_service" "text", "p_barber" "text", "p_barber_id" "uuid", "p_date" "date", "p_time" "text", "p_price" numeric, "p_original_price" numeric, "p_status" "text", "p_barbershop_id" "uuid", "p_user_id" "uuid", "p_duration" integer, "p_created_by_admin" boolean, "p_tip_amount" numeric, "p_payment_method" "text", "p_venda_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_busy_slots"("p_barbershop_id" "uuid", "p_from" "date") TO "anon";
GRANT ALL ON FUNCTION "public"."get_busy_slots"("p_barbershop_id" "uuid", "p_from" "date") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_busy_slots"("p_barbershop_id" "uuid", "p_from" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_admin_of"("p_user" "uuid", "p_barbershop" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin_of"("p_user" "uuid", "p_barbershop" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_client_request"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_client_request"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_client_request"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_shop_admin"("p_barbershop" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_shop_admin"("p_barbershop" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_shop_admin"("p_barbershop" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."profiles_guard"() TO "anon";
GRANT ALL ON FUNCTION "public"."profiles_guard"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."profiles_guard"() TO "service_role";


















GRANT ALL ON TABLE "public"."appointments" TO "anon";
GRANT ALL ON TABLE "public"."appointments" TO "authenticated";
GRANT ALL ON TABLE "public"."appointments" TO "service_role";



GRANT ALL ON TABLE "public"."barber_advances" TO "anon";
GRANT ALL ON TABLE "public"."barber_advances" TO "authenticated";
GRANT ALL ON TABLE "public"."barber_advances" TO "service_role";



GRANT ALL ON TABLE "public"."barbers" TO "anon";
GRANT ALL ON TABLE "public"."barbers" TO "authenticated";
GRANT ALL ON TABLE "public"."barbers" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."barbershop_admins" TO "anon";
GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."barbershop_admins" TO "authenticated";
GRANT ALL ON TABLE "public"."barbershop_admins" TO "service_role";



GRANT ALL ON TABLE "public"."barbershop_settings" TO "anon";
GRANT ALL ON TABLE "public"."barbershop_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."barbershop_settings" TO "service_role";



GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."barbershops" TO "anon";
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."barbershops" TO "authenticated";
GRANT ALL ON TABLE "public"."barbershops" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("id") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("name") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("name") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("slug") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("slug") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("owner_id") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("owner_id") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("address") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("address") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("subscription_status") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("subscription_status") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("current_plan") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("current_plan") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("trial_ends_at") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("trial_ends_at") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("expires_at") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("expires_at") ON TABLE "public"."barbershops" TO "authenticated";



GRANT SELECT("phone") ON TABLE "public"."barbershops" TO "anon";
GRANT SELECT("phone") ON TABLE "public"."barbershops" TO "authenticated";



GRANT ALL ON TABLE "public"."cash_flow" TO "anon";
GRANT ALL ON TABLE "public"."cash_flow" TO "authenticated";
GRANT ALL ON TABLE "public"."cash_flow" TO "service_role";



GRANT ALL ON TABLE "public"."cash_transactions" TO "anon";
GRANT ALL ON TABLE "public"."cash_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."cash_transactions" TO "service_role";



GRANT ALL ON TABLE "public"."club_plans" TO "anon";
GRANT ALL ON TABLE "public"."club_plans" TO "authenticated";
GRANT ALL ON TABLE "public"."club_plans" TO "service_role";



GRANT ALL ON TABLE "public"."club_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."club_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."club_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."club_usage_history" TO "anon";
GRANT ALL ON TABLE "public"."club_usage_history" TO "authenticated";
GRANT ALL ON TABLE "public"."club_usage_history" TO "service_role";



GRANT ALL ON TABLE "public"."customer_packages" TO "anon";
GRANT ALL ON TABLE "public"."customer_packages" TO "authenticated";
GRANT ALL ON TABLE "public"."customer_packages" TO "service_role";



GRANT ALL ON TABLE "public"."customers" TO "anon";
GRANT ALL ON TABLE "public"."customers" TO "authenticated";
GRANT ALL ON TABLE "public"."customers" TO "service_role";



GRANT ALL ON TABLE "public"."expenses" TO "anon";
GRANT ALL ON TABLE "public"."expenses" TO "authenticated";
GRANT ALL ON TABLE "public"."expenses" TO "service_role";



GRANT ALL ON TABLE "public"."inventory" TO "anon";
GRANT ALL ON TABLE "public"."inventory" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."services" TO "anon";
GRANT ALL ON TABLE "public"."services" TO "authenticated";
GRANT ALL ON TABLE "public"."services" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
































-- =====================================================================
-- Itens fora dos schemas exportados pelo `db dump`
-- =====================================================================

-- Cria o profile no cadastro (função public.handle_new_user, acima)
DROP TRIGGER IF EXISTS "on_auth_user_created" ON "auth"."users";
CREATE TRIGGER "on_auth_user_created"
  AFTER INSERT ON "auth"."users"
  FOR EACH ROW EXECUTE FUNCTION "public"."handle_new_user"();

-- Realtime: tabelas que o app escuta (BookingContext).
-- Em produção a publicação está como FOR ALL TABLES; num banco novo
-- publicamos só o necessário.
DO $$
BEGIN
  IF NOT (SELECT puballtables FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION "supabase_realtime" ADD TABLE
      "public"."appointments", "public"."club_subscriptions", "public"."club_usage_history";
  END IF;
END $$;
