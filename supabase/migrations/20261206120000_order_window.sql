-- The Order Window: pre-order shop, orders, customers and the owner dashboard.
-- Times are stored in UTC (timestamptz); the site displays them in America/New_York.
--
-- Security model: row level security is enabled on every table and there are NO policies for
-- the anon or authenticated roles, so the public (anon) key can read nothing here. The website
-- talks to this schema only from the server, with the service role, after its own checks.

create extension if not exists citext;

-- ── Types ────────────────────────────────────────────────────────────────
create type public.drop_kind as enum ('weekly', 'one_off');
create type public.drop_status as enum ('draft', 'scheduled', 'open', 'closed', 'archived');
create type public.payment_mode as enum ('online', 'at_pickup', 'both');
create type public.order_status as enum ('pending_payment', 'paid', 'pay_at_pickup', 'picked_up', 'cancelled', 'refunded');
create type public.option_kind as enum ('checkbox', 'radio');

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ── Menu ─────────────────────────────────────────────────────────────────
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (length(name) between 1 and 120),
  description text not null default '',
  base_price_cents integer not null check (base_price_cents >= 0),
  allergens text[] not null default '{}',
  -- false until she confirms the allergen list; the shop then says "ask me about allergens"
  allergens_confirmed boolean not null default false,
  -- "site:<image id>" for a photo from the website, otherwise a path in the product-photos bucket
  photo_paths text[] not null default '{}',
  photo_is_example boolean not null default false,
  photo_caption text,
  needs_review boolean not null default true,
  review_note text,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();

create table public.product_options (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9-]+$'),
  group_label text not null default 'Extras',
  label text not null,
  help_text text,
  -- what the bake list calls the item without this option, e.g. "Boule"
  off_label text,
  price_delta_cents integer not null default 0,
  kind public.option_kind not null default 'checkbox',
  sort integer not null default 0,
  unique (product_id, key)
);
create index on public.product_options (product_id);

-- ── Drops ────────────────────────────────────────────────────────────────
create table public.drop_templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  basket_label text not null,
  pickup_weekday smallint not null check (pickup_weekday between 0 and 6),
  pickup_window_start time,
  pickup_window_end time,
  close_weekday smallint not null check (close_weekday between 0 and 6),
  close_time time not null default '23:59:59',
  open_weekday smallint not null check (open_weekday between 0 and 6),
  open_time time not null default '00:00:00',
  pickup_place text not null default 'Pearl Bakery Farmstand',
  pickup_address text not null default '40960 Medley''s Neck Rd, Leonardtown, MD 20650',
  payment_mode public.payment_mode not null default 'online',
  tips_enabled boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger drop_templates_touch before update on public.drop_templates for each row execute function public.touch_updated_at();

create table public.drop_template_items (
  template_id uuid not null references public.drop_templates (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  price_override_cents integer check (price_override_cents >= 0),
  max_qty integer check (max_qty >= 0),
  disabled_option_ids uuid[] not null default '{}',
  sort integer not null default 0,
  primary key (template_id, product_id)
);

create table public.drops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  basket_label text not null,
  kind public.drop_kind not null default 'one_off',
  template_id uuid references public.drop_templates (id) on delete set null,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  pickup_date date not null,
  pickup_window_start time,
  pickup_window_end time,
  pickup_place text not null default 'Pearl Bakery Farmstand',
  pickup_address text not null default '40960 Medley''s Neck Rd, Leonardtown, MD 20650',
  -- defaults to closes_at (see effective_cancel_until)
  cancel_until timestamptz,
  payment_mode public.payment_mode not null default 'online',
  tips_enabled boolean not null default true,
  status public.drop_status not null default 'draft',
  intro text,
  notes text,
  announced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (closes_at > opens_at)
);
create index on public.drops (status, closes_at);
create trigger drops_touch before update on public.drops for each row execute function public.touch_updated_at();

create table public.drop_items (
  drop_id uuid not null references public.drops (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  price_override_cents integer check (price_override_cents >= 0),
  -- null = unlimited
  max_qty integer check (max_qty >= 0),
  disabled_option_ids uuid[] not null default '{}',
  sort integer not null default 0,
  primary key (drop_id, product_id)
);

-- ── People ───────────────────────────────────────────────────────────────
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  -- one of email or phone is required; a text-only subscriber has no email yet
  email citext unique,
  -- E.164, e.g. +14436248782
  phone text unique,
  email_opt_in boolean not null default false,
  email_consent_at timestamptz,
  sms_opt_in boolean not null default false,
  sms_consent_text text,
  sms_consent_at timestamptz,
  source text not null default 'website',
  -- random token for /preferences and one-click unsubscribe links (never the email itself)
  prefs_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create trigger customers_touch before update on public.customers for each row execute function public.touch_updated_at();

-- every opt-in and opt-out, with the exact wording shown at the time
create table public.consent_events (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  channel text not null check (channel in ('email', 'sms')),
  action text not null check (action in ('opt_in', 'opt_out')),
  wording text,
  source text not null,
  created_at timestamptz not null default now()
);
create index on public.consent_events (customer_id);

-- ── Orders ───────────────────────────────────────────────────────────────
create sequence public.order_number_seq start 1001;

create table public.checkout_groups (
  id uuid primary key default gen_random_uuid(),
  -- random reference used in confirmation links
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  customer_id uuid not null references public.customers (id) on delete restrict,
  payment_method text not null check (payment_method in ('online', 'at_pickup')),
  tip_cents integer not null default 0 check (tip_cents >= 0),
  total_cents integer not null default 0,
  stripe_checkout_id text unique,
  stripe_payment_intent text,
  sms_reminder boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('PB-' || nextval('public.order_number_seq')),
  checkout_group uuid not null references public.checkout_groups (id) on delete restrict,
  customer_id uuid not null references public.customers (id) on delete restrict,
  drop_id uuid not null references public.drops (id) on delete restrict,
  status public.order_status not null,
  payment_method text not null check (payment_method in ('online', 'at_pickup')),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  tip_cents integer not null default 0 check (tip_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  refunded_cents integer not null default 0,
  stripe_checkout_id text,
  stripe_payment_intent text,
  stripe_refund_id text,
  notes text,
  sms_reminder boolean not null default false,
  -- stock is held until then while the customer pays online
  reservation_expires_at timestamptz,
  reminder_sent_at timestamptz,
  morning_reminder_sent_at timestamptz,
  paid_at timestamptz,
  picked_up_at timestamptz,
  cancelled_at timestamptz,
  cancelled_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.orders (drop_id, status);
create index on public.orders (customer_id);
create index on public.orders (checkout_group);
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  name_snapshot text not null,
  -- [{ "id", "key", "group", "label", "price_delta_cents" }]
  options_snapshot jsonb not null default '[]',
  unit_price_cents integer not null check (unit_price_cents >= 0),
  qty integer not null check (qty > 0)
);
create index on public.order_items (order_id);
create index on public.order_items (product_id);

-- ── Quotes, announcements, messages, settings ────────────────────────────
create table public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cake', 'custom', 'preorder')),
  customer_id uuid references public.customers (id) on delete set null,
  name text not null,
  email citext not null,
  phone text,
  details text not null default '',
  notes text not null default '',
  status text not null default 'new' check (status in ('new', 'quoted', 'deposit_paid', 'declined', 'done')),
  quoted_cents integer check (quoted_cents >= 0),
  deposit_cents integer check (deposit_cents >= 0),
  stripe_payment_link text,
  stripe_payment_link_id text,
  reply_message text,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger quote_requests_touch before update on public.quote_requests for each row execute function public.touch_updated_at();

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  drop_id uuid references public.drops (id) on delete set null,
  kind text not null default 'news' check (kind in ('orders_open', 'running_late', 'news')),
  subject text not null,
  body text not null,
  channels text[] not null default '{email}',
  sent_at timestamptz,
  recipients_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- outbox: every email and text the system tried to send (body kept so she can see what went out)
create table public.messages (
  id bigint generated always as identity primary key,
  customer_id uuid references public.customers (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  announcement_id uuid references public.announcements (id) on delete set null,
  channel text not null check (channel in ('email', 'sms')),
  kind text not null,
  to_address text not null,
  subject text,
  body_text text,
  status text not null check (status in ('sent', 'skipped', 'failed')),
  provider_id text,
  error text,
  created_at timestamptz not null default now()
);
create index on public.messages (order_id);
create index on public.messages (kind, created_at);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- webhook idempotency
create table public.processed_events (
  id text primary key,
  source text not null,
  type text not null,
  received_at timestamptz not null default now()
);

-- ── Row level security: on everywhere, no public policies ────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'products', 'product_options', 'drop_templates', 'drop_template_items', 'drops', 'drop_items',
    'customers', 'consent_events', 'checkout_groups', 'orders', 'order_items', 'quote_requests',
    'announcements', 'messages', 'settings', 'processed_events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
-- the service role (server only) bypasses RLS and keeps full access
revoke usage, select on sequence public.order_number_seq from anon, authenticated;

-- ── Stock ────────────────────────────────────────────────────────────────
-- An order line holds stock when it is paid, reserved at pickup, picked up, or still inside its
-- 30-minute online payment window.
create or replace function public.order_holds_stock(o public.orders) returns boolean
language sql stable set search_path = '' as $$
  select o.status in ('paid', 'pay_at_pickup', 'picked_up')
      or (o.status = 'pending_payment' and o.reservation_expires_at > now());
$$;

create or replace view public.drop_item_stock with (security_invoker = true) as
select di.drop_id,
       di.product_id,
       di.max_qty,
       coalesce(sum(oi.qty) filter (where public.order_holds_stock(o)), 0)::integer as held_qty,
       case when di.max_qty is null then null
            else greatest(di.max_qty - coalesce(sum(oi.qty) filter (where public.order_holds_stock(o)), 0), 0)::integer
       end as remaining
from public.drop_items di
left join public.orders o on o.drop_id = di.drop_id
left join public.order_items oi on oi.order_id = o.id and oi.product_id = di.product_id
group by di.drop_id, di.product_id, di.max_qty;
revoke all on public.drop_item_stock from anon, authenticated;

-- ── place_order: the race-safe reservation ───────────────────────────────
-- Called by the website's server (service role) with lines it has already priced from the
-- database. Locks each drop item row, checks remaining stock against every other holding
-- order, and inserts the customer, the checkout group and one order per drop in a single
-- transaction. Two buyers can never both get the last loaf: the second waits on the row lock,
-- then sees the first one's reservation.
--
-- p_lines: [{ drop_id, product_id, qty, unit_price_cents, name_snapshot, options_snapshot }]
create or replace function public.place_order(
  p_customer jsonb,
  p_lines jsonb,
  p_payment_method text,
  p_tip_cents integer default 0,
  p_notes text default null,
  p_sms_reminder boolean default false,
  p_hold_minutes integer default 35,
  -- false while no card payments are connected: online drops then take orders to pay at pickup
  p_card_available boolean default true
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_customer uuid;
  v_phone text;
  v_group uuid;
  v_token text;
  v_drop record;
  v_item record;
  v_held integer;
  v_wanted integer;
  v_order uuid;
  v_subtotal integer;
  v_tip integer := greatest(coalesce(p_tip_cents, 0), 0);
  v_first boolean := true;
  v_total integer := 0;
  v_orders jsonb := '[]'::jsonb;
  v_status public.order_status;
  v_expires timestamptz;
begin
  if p_payment_method not in ('online', 'at_pickup') then
    raise exception 'bad_payment_method' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'empty_basket' using errcode = 'P0001';
  end if;
  if (select bool_or((l ->> 'qty')::integer <= 0) from jsonb_array_elements(p_lines) l) then
    raise exception 'bad_quantity' using errcode = 'P0001';
  end if;

  -- customer: one record per email address (a text-only subscriber with the same phone is merged in)
  v_phone := nullif(p_customer ->> 'phone', '');
  select id into v_customer from public.customers where email = lower(p_customer ->> 'email');
  if v_customer is null and v_phone is not null then
    update public.customers set email = lower(p_customer ->> 'email')
     where phone = v_phone and email is null
    returning id into v_customer;
  end if;
  if v_customer is null then
    insert into public.customers (name, email, phone, source)
    values (p_customer ->> 'name', lower(p_customer ->> 'email'),
            case when exists (select 1 from public.customers where phone = v_phone) then null else v_phone end, 'order')
    on conflict (email) do update set name = public.customers.name
    returning id into v_customer;
  end if;
  update public.customers
     set name = coalesce(nullif(p_customer ->> 'name', ''), name),
         phone = case when v_phone is null or exists (select 1 from public.customers c where c.phone = v_phone and c.id <> v_customer)
                      then phone else v_phone end
   where id = v_customer;

  if p_payment_method = 'online' then
    v_status := 'pending_payment';
    v_expires := now() + make_interval(mins => p_hold_minutes);
  else
    v_status := 'pay_at_pickup';
    v_expires := null;
  end if;

  insert into public.checkout_groups (customer_id, payment_method, tip_cents, sms_reminder)
  values (v_customer, p_payment_method, v_tip, coalesce(p_sms_reminder, false))
  returning id, token into v_group, v_token;

  -- one order per drop, earliest pickup first (the tip rides on the first order)
  for v_drop in
    select d.*
    from public.drops d
    where d.id in (select distinct (l ->> 'drop_id')::uuid from jsonb_array_elements(p_lines) l)
    order by d.pickup_date, d.closes_at
    for share of d
  loop
    if v_drop.status in ('draft', 'archived', 'closed') or now() < v_drop.opens_at or now() >= v_drop.closes_at then
      raise exception 'drop_closed:%', v_drop.slug using errcode = 'P0001';
    end if;
    if p_payment_method = 'online' and v_drop.payment_mode = 'at_pickup' then
      raise exception 'payment_mode:%', v_drop.slug using errcode = 'P0001';
    end if;
    if p_payment_method = 'at_pickup' and v_drop.payment_mode = 'online' and coalesce(p_card_available, true) then
      raise exception 'payment_mode:%', v_drop.slug using errcode = 'P0001';
    end if;

    -- lock the drop's item rows in a stable order, then check every limited line
    for v_item in
      select di.*
      from public.drop_items di
      where di.drop_id = v_drop.id
        and di.product_id in (
          select (l ->> 'product_id')::uuid from jsonb_array_elements(p_lines) l
          where (l ->> 'drop_id')::uuid = v_drop.id)
      order by di.product_id
      for update
    loop
      select coalesce(sum((l ->> 'qty')::integer), 0) into v_wanted
      from jsonb_array_elements(p_lines) l
      where (l ->> 'drop_id')::uuid = v_drop.id and (l ->> 'product_id')::uuid = v_item.product_id;

      if v_item.max_qty is not null then
        select coalesce(sum(oi.qty), 0) into v_held
        from public.order_items oi
        join public.orders o on o.id = oi.order_id
        where o.drop_id = v_drop.id and oi.product_id = v_item.product_id and public.order_holds_stock(o);
        if v_held + v_wanted > v_item.max_qty then
          raise exception 'sold_out:%:%', v_drop.slug, v_item.product_id using errcode = 'P0001';
        end if;
      end if;
    end loop;

    -- every line must be on the drop's menu
    if exists (
      select 1 from jsonb_array_elements(p_lines) l
      where (l ->> 'drop_id')::uuid = v_drop.id
        and not exists (select 1 from public.drop_items di
                        where di.drop_id = v_drop.id and di.product_id = (l ->> 'product_id')::uuid)
    ) then
      raise exception 'not_on_menu:%', v_drop.slug using errcode = 'P0001';
    end if;

    select coalesce(sum((l ->> 'qty')::integer * (l ->> 'unit_price_cents')::integer), 0) into v_subtotal
    from jsonb_array_elements(p_lines) l
    where (l ->> 'drop_id')::uuid = v_drop.id;

    insert into public.orders (checkout_group, customer_id, drop_id, status, payment_method, subtotal_cents,
                               tip_cents, total_cents, notes, sms_reminder, reservation_expires_at)
    values (v_group, v_customer, v_drop.id, v_status, p_payment_method, v_subtotal,
            case when v_first then v_tip else 0 end,
            v_subtotal + case when v_first then v_tip else 0 end,
            nullif(p_notes, ''), coalesce(p_sms_reminder, false), v_expires)
    returning id into v_order;

    insert into public.order_items (order_id, product_id, name_snapshot, options_snapshot, unit_price_cents, qty)
    select v_order, (l ->> 'product_id')::uuid, l ->> 'name_snapshot', coalesce(l -> 'options_snapshot', '[]'::jsonb),
           (l ->> 'unit_price_cents')::integer, (l ->> 'qty')::integer
    from jsonb_array_elements(p_lines) l
    where (l ->> 'drop_id')::uuid = v_drop.id;

    v_total := v_total + v_subtotal + case when v_first then v_tip else 0 end;
    v_orders := v_orders || jsonb_build_object(
      'id', v_order,
      'number', (select number from public.orders where id = v_order),
      'drop_id', v_drop.id,
      'subtotal_cents', v_subtotal);
    v_first := false;
  end loop;

  if jsonb_array_length(v_orders) = 0 then
    raise exception 'empty_basket' using errcode = 'P0001';
  end if;

  update public.checkout_groups set total_cents = v_total where id = v_group;

  return jsonb_build_object(
    'group_id', v_group,
    'token', v_token,
    'customer_id', v_customer,
    'total_cents', v_total,
    'reservation_expires_at', v_expires,
    'orders', v_orders);
end $$;

-- Payment came through: pending orders in the group become paid (idempotent).
create or replace function public.confirm_checkout(p_group uuid, p_payment_intent text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.orders
     set status = 'paid', paid_at = coalesce(paid_at, now()), stripe_payment_intent = coalesce(p_payment_intent, stripe_payment_intent),
         reservation_expires_at = null
   where checkout_group = p_group and status in ('pending_payment', 'cancelled')
     and (status = 'pending_payment' or cancelled_reason = 'payment_expired');
  get diagnostics n = row_count;
  update public.checkout_groups set stripe_payment_intent = coalesce(p_payment_intent, stripe_payment_intent) where id = p_group;
  return n;
end $$;

-- Checkout abandoned or expired: give the stock back.
create or replace function public.release_checkout(p_group uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.orders
     set status = 'cancelled', cancelled_at = now(), cancelled_reason = 'payment_expired', reservation_expires_at = null
   where checkout_group = p_group and status = 'pending_payment';
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.release_expired_reservations() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.orders
     set status = 'cancelled', cancelled_at = now(), cancelled_reason = 'payment_expired', reservation_expires_at = null
   where status = 'pending_payment' and reservation_expires_at <= now();
  get diagnostics n = row_count;
  return n;
end $$;

-- Open and close drops by their times. Drafts never open on their own.
create or replace function public.advance_drop_statuses() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare opened jsonb; closed jsonb;
begin
  with o as (
    update public.drops set status = 'open'
     where status = 'scheduled' and opens_at <= now() and closes_at > now()
    returning id, slug)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug)), '[]') into opened from o;
  with c as (
    update public.drops set status = 'closed'
     where status in ('open', 'scheduled') and closes_at <= now()
    returning id, slug)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug)), '[]') into closed from c;
  return jsonb_build_object('opened', opened, 'closed', closed);
end $$;

revoke all on function public.place_order(jsonb, jsonb, text, integer, text, boolean, integer, boolean) from public, anon, authenticated;
revoke all on function public.confirm_checkout(uuid, text) from public, anon, authenticated;
revoke all on function public.release_checkout(uuid) from public, anon, authenticated;
revoke all on function public.release_expired_reservations() from public, anon, authenticated;
revoke all on function public.advance_drop_statuses() from public, anon, authenticated;
revoke all on function public.order_holds_stock(public.orders) from public, anon, authenticated;
grant execute on function public.place_order(jsonb, jsonb, text, integer, text, boolean, integer, boolean) to service_role;
grant execute on function public.confirm_checkout(uuid, text) to service_role;
grant execute on function public.release_checkout(uuid) to service_role;
grant execute on function public.release_expired_reservations() to service_role;
grant execute on function public.advance_drop_statuses() to service_role;
grant execute on function public.order_holds_stock(public.orders) to service_role;

-- ── Storage: product photos (public read; uploads only through the server) ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- ── Default settings ─────────────────────────────────────────────────────
insert into public.settings (key, value) values
  ('pickup', '{"place": "Pearl Bakery Farmstand", "address": "40960 Medley''s Neck Rd, Leonardtown, MD 20650"}'),
  ('reminders', '{"eveningBefore": true, "morningOf": false}'),
  ('notifications', '{"email": "pearlbakerymd@gmail.com"}'),
  ('tips', '{"presetsCents": [100, 200, 500], "defaultEnabled": true}')
on conflict (key) do nothing;
