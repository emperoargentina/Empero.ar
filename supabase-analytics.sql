-- ============================================================================
--  Empero — Analíticas propias (tabla `analytics_events`)
-- ============================================================================
--  Pegá TODO este archivo en: Supabase Dashboard → SQL Editor → Run.
--  Es idempotente: podés correrlo las veces que quieras, no borra datos.
--
--  Flujo:
--   - El sitio llama a /api/track, que valida y guarda con la SERVICE KEY.
--   - /admin/metricas y el panel de Arcynox leen SOLO totales, a través de la
--     función `analytics_summary`.
--   - Público (anon) y usuarios logueados: sin acceso directo.
--
--  Datos personales: no se guarda nombre, email, teléfono, IP, navegador ni
--  direcciones. `visitor_id` es un número al azar que genera el navegador.
--  No lee ni modifica la tabla `consultas`.
-- ============================================================================

begin;

create table if not exists public.analytics_events (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event      text not null check (char_length(event) <= 40),
  visitor_id uuid not null,
  -- Sección, botón o id de familia de productos, según el evento.
  detail     text check (char_length(detail) <= 64),
  source     text check (char_length(source) <= 40),
  device     text not null check (char_length(device) <= 20)
);

create index if not exists analytics_events_created_at_idx on public.analytics_events (created_at);

alter table public.analytics_events enable row level security;

revoke all on table public.analytics_events from anon, authenticated;
grant select, insert on table public.analytics_events to service_role;

-- Totales de los últimos `p_days` días (contando hoy) y de los `p_days` anteriores.
-- Los días y las horas son los de Argentina.
create or replace function public.analytics_summary(p_days integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with today as (
    select (now() at time zone 'America/Argentina/Buenos_Aires')::date as day
  ), bounds as (
    select day - p_days + 1 as first_day,
           (day - p_days + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires' as start,
           (day - 2 * p_days + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires' as prev_start
    from today
  ), ev as materialized (
    select e.id, e.created_at, e.event, e.visitor_id, e.detail, e.source, e.device,
           e.created_at >= b.start as cur,
           e.created_at at time zone 'America/Argentina/Buenos_Aires' as local_at
    from public.analytics_events e cross join bounds b
    where e.created_at >= b.prev_start
  ), totals as (
    select cur,
           count(distinct visitor_id) filter (where event = 'page_view') as visitors,
           count(*) filter (where event = 'page_view') as views,
           count(*) filter (where event = 'whatsapp_click') as whatsapp,
           count(*) filter (where event = 'phone_click') as phone,
           count(*) filter (where event = 'generate_lead') as leads,
           count(*) filter (where event = 'product_view') as products
    from ev group by cur
  ), gaps as (
    select id, visitor_id, created_at,
           lag(created_at) over (partition by visitor_id order by created_at, id) as before
    from ev
  ), numbered as (
    -- Una sesión se corta a los 30 minutos sin actividad.
    select visitor_id, created_at,
           count(*) filter (where before is null or created_at - before > interval '30 minutes')
             over (partition by visitor_id order by created_at, id) as n
    from gaps
  ), sessions as (
    select min(created_at) as started, count(*) as events,
           extract(epoch from max(created_at) - min(created_at)) as secs
    from numbered group by visitor_id, n
  ), session_totals as (
    -- Las sesiones de un solo evento no tienen duración: no entran en el promedio.
    select s.started >= b.start as cur, count(*) as sessions,
           coalesce(round(avg(s.secs) filter (where s.events > 1)), 0) as seconds
    from sessions s cross join bounds b group by 1
  ), periods as (
    select c.cur, jsonb_build_object(
             'visitors', coalesce(t.visitors, 0), 'views', coalesce(t.views, 0),
             'sessions', coalesce(s.sessions, 0), 'seconds', coalesce(s.seconds, 0),
             'whatsapp', coalesce(t.whatsapp, 0), 'phone', coalesce(t.phone, 0),
             'leads', coalesce(t.leads, 0), 'products', coalesce(t.products, 0)) as data
    from (values (true), (false)) as c(cur)
    left join totals t on t.cur = c.cur
    left join session_totals s on s.cur = c.cur
  ), days as (
    select d.day::date as day,
           count(distinct ev.visitor_id) as visitors, count(ev.id) as views
    from bounds b
    cross join lateral generate_series(0, p_days - 1) as i(n)
    cross join lateral (select b.first_day + i.n as day) as d
    left join ev on ev.cur and ev.event = 'page_view' and ev.local_at::date = d.day
    group by d.day
  ), people as (
    select visitor_id, min(device) as device,
           bool_or(event = 'product_view') as product,
           bool_or(event = 'form_start') as form,
           bool_or(event in ('whatsapp_click', 'phone_click', 'generate_lead')) as contact
    from ev where cur group by visitor_id having bool_or(event = 'page_view')
  )
  select jsonb_build_object(
    'current', (select data from periods where cur),
    'previous', (select data from periods where not cur),
    'days', (select jsonb_agg(jsonb_build_object('date', day, 'visitors', visitors, 'views', views) order by day) from days),
    'did', (select jsonb_build_object(
              'visitors', count(*), 'product', count(*) filter (where product),
              'form', count(*) filter (where form), 'contact', count(*) filter (where contact)) from people),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('key', device, 'count', n)), '[]')
                from (select device, count(*) as n from people group by device) x),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('key', source, 'count', views, 'contacts', contacts)), '[]')
                from (select source, count(*) filter (where event = 'page_view') as views,
                             count(*) filter (where event in ('whatsapp_click', 'phone_click', 'generate_lead')) as contacts
                      from ev where cur and source is not null group by source) x),
    'sections', (select coalesce(jsonb_agg(jsonb_build_object('key', detail, 'count', n)), '[]')
                 from (select detail, count(distinct visitor_id) as n from ev
                       where cur and event = 'section_view' group by detail) x),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('key', detail, 'count', n)), '[]')
               from (select detail, count(*) as n from ev
                     where cur and event = 'whatsapp_click' group by detail) x),
    -- El nombre sale del catálogo, no de lo que mandó el navegador.
    'products', (select coalesce(jsonb_agg(jsonb_build_object('label', nombre, 'count', n) order by n desc, nombre), '[]')
                 from (select f.nombre, count(*) as n from ev
                       join public.product_families f on f.id::text = ev.detail
                       where ev.cur and ev.event = 'product_view'
                       group by f.id, f.nombre order by n desc, f.nombre limit 10) x),
    'hours', (select coalesce(jsonb_agg(jsonb_build_object('weekday', weekday, 'hour', hour, 'count', n)), '[]')
              from (select extract(isodow from local_at)::int as weekday, extract(hour from local_at)::int as hour, count(*) as n
                    from ev where cur and event = 'page_view' group by 1, 2) x)
  );
$$;

revoke all on function public.analytics_summary(integer) from public, anon, authenticated;
grant execute on function public.analytics_summary(integer) to service_role;

notify pgrst, 'reload schema';

commit;
