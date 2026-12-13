-- =====================================================================
-- Aura Financial · SHADOW — Esquema de base de datos para Supabase
-- Ejecutar completo en: Supabase → SQL Editor → New query → Run.
-- Es idempotente: se puede volver a ejecutar sin perder datos.
--
-- Modelo: cada fila pertenece a un usuario de Supabase Auth (auth.users).
-- Row Level Security (RLS) garantiza que cada persona solo ve y modifica
-- sus propios datos, aunque la anon key sea pública en el frontend.
-- Los ids (uuid) los puede generar el cliente: así la cola offline puede
-- reintentar escrituras con upsert sin duplicar registros.
-- =====================================================================


-- ---------------------------------------------------------------------
-- Utilidad: mantener updated_at
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Perfil y diagnóstico general (1 fila por usuario)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id                       uuid primary key references auth.users (id) on delete cascade,
  display_name             text,
  currency                 text not null default 'COP' check (char_length(currency) = 3),
  onboarding_done          boolean not null default false,
  -- Regla 50/30/20 adaptada (porcentajes editables, deben sumar 100)
  pct_basicos              numeric(5,2) not null default 50 check (pct_basicos between 0 and 100),
  pct_ahorro_deuda         numeric(5,2) not null default 30 check (pct_ahorro_deuda between 0 and 100),
  pct_ocio                 numeric(5,2) not null default 20 check (pct_ocio between 0 and 100),
  -- Deudas
  debt_strategy            text not null default 'avalancha' check (debt_strategy in ('bola_nieve', 'avalancha')),
  extra_debt_payment       numeric(16,2) not null default 0 check (extra_debt_payment >= 0),
  -- Fondo de emergencia
  emergency_months_target  smallint not null default 6 check (emergency_months_target between 3 and 12),
  -- Umbral para detectar gastos hormiga (en la moneda del perfil)
  hormiga_threshold        numeric(16,2) not null default 25000 check (hormiga_threshold >= 0),
  plan_start_date          date not null default current_date,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint profiles_pct_sum check (pct_basicos + pct_ahorro_deuda + pct_ocio = 100)
);

-- ---------------------------------------------------------------------
-- 2. Fuentes de ingreso (ingreso neto mensual = suma)
-- ---------------------------------------------------------------------
create table if not exists public.income_sources (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  amount      numeric(16,2) not null check (amount >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. Presupuesto: gastos fijos y variables planeados
--    bucket = a qué parte de la regla 50/30/20 pertenece
-- ---------------------------------------------------------------------
create table if not exists public.budget_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  category    text not null default 'Otros',
  amount      numeric(16,2) not null check (amount >= 0),
  kind        text not null default 'fijo' check (kind in ('fijo', 'variable')),
  bucket      text not null default 'basicos' check (bucket in ('basicos', 'ahorro_deuda', 'ocio')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. Deudas
-- ---------------------------------------------------------------------
create table if not exists public.debts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  balance      numeric(16,2) not null check (balance >= 0),
  rate         numeric(7,4) not null default 0 check (rate >= 0 and rate <= 1000), -- en %
  rate_type    text not null default 'EA' check (rate_type in ('EA', 'EM')),
  min_payment  numeric(16,2) not null default 0 check (min_payment >= 0),
  closed       boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. Activos / patrimonio (con nivel de la escalera de riesgo)
-- ---------------------------------------------------------------------
create table if not exists public.assets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  kind        text not null default 'liquidez' check (kind in ('liquidez', 'inversion', 'propiedad', 'otro')),
  value       numeric(16,2) not null check (value >= 0),
  risk_level  smallint check (risk_level between 1 and 3),
  is_emergency_fund boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. Movimientos (registros por voz, texto o edición manual)
-- ---------------------------------------------------------------------
create table if not exists public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  occurred_at     timestamptz not null default now(),
  type            text not null check (type in ('ingreso', 'egreso')),
  amount          numeric(16,2) not null check (amount > 0),
  category        text not null default 'Otros',
  bucket          text check (bucket in ('basicos', 'ahorro_deuda', 'ocio')),
  payment_method  text not null default 'efectivo'
                  check (payment_method in ('efectivo', 'debito', 'credito', 'transferencia', 'nequi', 'daviplata', 'otro')),
  description     text check (char_length(description) <= 280),
  source          text not null default 'manual' check (source in ('voz', 'texto', 'manual')),
  raw_input       text check (char_length(raw_input) <= 500),
  is_hormiga      boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 7. Metas (corto / mediano / largo plazo)
-- ---------------------------------------------------------------------
create table if not exists public.goals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 120),
  horizon         text not null default 'corto' check (horizon in ('corto', 'mediano', 'largo')),
  target_amount   numeric(16,2) check (target_amount >= 0),
  current_amount  numeric(16,2) not null default 0 check (current_amount >= 0),
  due_date        date,
  done            boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 8. Hoja de ruta operativa a 12 meses (hitos por mes)
-- ---------------------------------------------------------------------
create table if not exists public.roadmap_milestones (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month       smallint not null check (month between 1 and 12),
  phase       text not null check (phase in ('diagnostico', 'deudas', 'fondo', 'inversion')),
  title       text not null check (char_length(title) between 1 and 160),
  done        boolean not null default false,
  done_at     timestamptz,
  sort_order  smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 9. Regla de 48 horas (lista de deseos en pausa)
-- ---------------------------------------------------------------------
create table if not exists public.wishlist_48h (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item        text not null check (char_length(item) between 1 and 120),
  amount      numeric(16,2) not null default 0 check (amount >= 0),
  reason      text check (char_length(reason) <= 280),
  status      text not null default 'en_espera' check (status in ('en_espera', 'comprado', 'descartado')),
  release_at  timestamptz not null default (now() + interval '48 hours'),
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Índices (todas las consultas filtran por user_id; RLS también)
-- ---------------------------------------------------------------------
create index if not exists income_sources_user_idx     on public.income_sources (user_id);
create index if not exists budget_items_user_idx       on public.budget_items (user_id, bucket);
create index if not exists debts_user_idx              on public.debts (user_id) where not closed;
create index if not exists assets_user_idx             on public.assets (user_id);
create index if not exists transactions_user_date_idx  on public.transactions (user_id, occurred_at desc);
create index if not exists transactions_user_cat_idx   on public.transactions (user_id, category);
create index if not exists goals_user_idx              on public.goals (user_id, horizon);
create index if not exists roadmap_user_month_idx      on public.roadmap_milestones (user_id, month, sort_order);
create index if not exists wishlist_user_status_idx    on public.wishlist_48h (user_id, status, release_at);

-- ---------------------------------------------------------------------
-- Triggers updated_at
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','income_sources','budget_items','debts','assets',
                           'transactions','goals','roadmap_milestones','wishlist_48h']
  loop
    execute format('drop trigger if exists %I_updated_at on public.%I', t, t);
    execute format('create trigger %I_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security: cada usuario solo accede a sus filas
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

do $$
declare t text;
begin
  foreach t in array array['income_sources','budget_items','debts','assets',
                           'transactions','goals','roadmap_milestones','wishlist_48h']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s_select_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_insert_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_update_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_delete_own" on public.%I', t, t);
    execute format('create policy "%s_select_own" on public.%I for select to authenticated
                    using ((select auth.uid()) = user_id)', t, t);
    execute format('create policy "%s_insert_own" on public.%I for insert to authenticated
                    with check ((select auth.uid()) = user_id)', t, t);
    execute format('create policy "%s_update_own" on public.%I for update to authenticated
                    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t, t);
    execute format('create policy "%s_delete_own" on public.%I for delete to authenticated
                    using ((select auth.uid()) = user_id)', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Alta de usuario: crea el perfil y siembra la hoja de ruta de 12 meses
-- ---------------------------------------------------------------------
create or replace function public.seed_roadmap(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.roadmap_milestones (user_id, month, phase, title, sort_order)
  select p_user, m.month, m.phase, m.title, m.sort_order
  from (values
    (1,  'diagnostico', 'Completar el diagnóstico: ingresos, gastos, deudas y activos', 1),
    (1,  'diagnostico', 'Registrar todos los movimientos durante 30 días', 2),
    (2,  'diagnostico', 'Ajustar el presupuesto base 50/30/20 con datos reales', 1),
    (2,  'diagnostico', 'Crear el fondo de arranque (1 mes de gastos fijos)', 2),
    (3,  'deudas',      'Elegir estrategia: Bola de Nieve o Avalancha', 1),
    (3,  'deudas',      'Automatizar los pagos mínimos de todas las deudas', 2),
    (4,  'deudas',      'Destinar el aporte extra a la deuda prioritaria', 1),
    (5,  'deudas',      'Liquidar la primera deuda y pasar su cuota a la siguiente', 1),
    (6,  'deudas',      'Revisar tasas y negociar o recoger cartera cara', 1),
    (7,  'fondo',       'Llevar el fondo de emergencia a 3 meses de gastos fijos', 1),
    (8,  'fondo',       'Mover el fondo a una cuenta remunerada o CDT de corto plazo', 1),
    (9,  'fondo',       'Completar el fondo de emergencia (meta de 3 a 6 meses)', 1),
    (10, 'inversion',   'Abrir cuenta de inversión y definir la escalera de riesgo', 1),
    (10, 'inversion',   'Programar un aporte automático mensual', 2),
    (11, 'inversion',   'Diversificar: fondo indexado global o S&P 500', 1),
    (12, 'inversion',   'Explorar una fuente de ingreso adicional', 1),
    (12, 'inversion',   'Revisión anual: patrimonio neto, metas y nuevo plan', 2)
  ) as m(month, phase, title, sort_order)
  where not exists (select 1 from public.roadmap_milestones r where r.user_id = p_user);
$$;

revoke all on function public.seed_roadmap(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  perform public.seed_roadmap(new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Usuarios que ya existían antes de correr este script
insert into public.profiles (id, display_name)
select u.id, split_part(u.email, '@', 1) from auth.users u
on conflict (id) do nothing;

do $$
declare u record;
begin
  for u in select id from auth.users loop
    perform public.seed_roadmap(u.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Vista de resumen (respeta RLS gracias a security_invoker)
-- ---------------------------------------------------------------------
create or replace view public.v_net_worth
with (security_invoker = true) as
select
  p.id as user_id,
  coalesce((select sum(a.value)   from public.assets a where a.user_id = p.id), 0) as total_assets,
  coalesce((select sum(d.balance) from public.debts  d where d.user_id = p.id and not d.closed), 0) as total_debts,
  coalesce((select sum(a.value)   from public.assets a where a.user_id = p.id), 0)
    - coalesce((select sum(d.balance) from public.debts d where d.user_id = p.id and not d.closed), 0) as net_worth
from public.profiles p;

-- Permisos estándar de la API de Supabase
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.v_net_worth to authenticated;
