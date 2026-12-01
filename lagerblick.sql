-- =====================================================================
-- LagerBlick – komplettes Datenbank-Skript für Supabase
-- Halle 53B · Kunststofflackiererei · VW Werk Wolfsburg
--
-- Einmal komplett in Supabase → SQL Editor einfügen und "Run" drücken.
-- Das Skript kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABELLEN
-- ---------------------------------------------------------------------

-- Benutzerprofile (werden automatisch beim Anlegen eines Zugangs erzeugt)
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id),
  username      text not null unique,
  display_name  text not null,
  role          text not null default 'lager' check (role in ('lager', 'leitung')),
  created_at    timestamptz not null default now()
);

-- Kategorien
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  has_expiry  boolean not null default false,   -- true = Ablaufdatum pro Charge (Filter/Atemschutz)
  sort        int not null default 100,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Einheiten
create table if not exists public.units (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Artikel
create table if not exists public.articles (
  id           uuid primary key default gen_random_uuid(),
  article_no   text not null,
  name         text not null,
  category_id  uuid not null references public.categories(id),
  unit_id      uuid not null references public.units(id),
  has_colors   boolean not null default false,
  has_sizes    boolean not null default false,
  location     text,
  price        numeric(12,2) check (price is null or price >= 0),
  supplier     text,
  supplier_no  text,
  note         text,
  archived     boolean not null default false,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists articles_article_no_uq on public.articles (lower(article_no));

-- Verpackung (z. B. Karton à 50 Stück) – freiwillig, pro Artikel
alter table public.articles add column if not exists pack_size numeric(12,2) check (pack_size is null or pack_size > 0);
alter table public.articles add column if not exists pack_name text;

-- Varianten (Farbe/Größe). Artikel ohne Farbe/Größe haben genau eine Variante ohne Angaben.
create table if not exists public.variants (
  id          uuid primary key default gen_random_uuid(),
  article_id  uuid not null references public.articles(id),
  color       text,
  size        text,
  min_stock   numeric(12,2) not null default 0 check (min_stock >= 0),
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index if not exists variants_combo_uq
  on public.variants (article_id, coalesce(lower(color), ''), coalesce(lower(size), ''));
create index if not exists variants_article_idx on public.variants (article_id);

-- Chargen (nur Kategorien mit Ablaufdatum, z. B. Filter/Atemschutz)
create table if not exists public.batches (
  id           uuid primary key default gen_random_uuid(),
  variant_id   uuid not null references public.variants(id),
  expiry_date  date not null,
  created_at   timestamptz not null default now(),
  unique (variant_id, expiry_date)
);

-- Buchungen (werden NIE geändert oder gelöscht)
create table if not exists public.movements (
  id          bigint generated always as identity primary key,
  variant_id  uuid not null references public.variants(id),
  batch_id    uuid references public.batches(id),
  kind        text not null check (kind in ('anfang', 'eingang', 'ausgabe', 'korrektur')),
  quantity    numeric(12,2) not null,           -- + = Zugang, − = Abgang
  unit_price  numeric(12,2),                    -- Preis pro Einheit zum Zeitpunkt der Buchung
  shift       smallint check (shift in (1, 2, 3)),
  note        text,
  reason      text,
  user_id     uuid not null,
  user_name   text not null,
  created_at  timestamptz not null default now()
);
create index if not exists movements_variant_idx on public.movements (variant_id);
create index if not exists movements_batch_idx on public.movements (batch_id);
create index if not exists movements_created_idx on public.movements (created_at);
create index if not exists movements_user_idx on public.movements (user_id, created_at desc);

-- "Bestellt"-Markierungen
create table if not exists public.order_marks (
  id               uuid primary key default gen_random_uuid(),
  variant_id       uuid not null references public.variants(id),
  marked_at        timestamptz not null default now(),
  marked_by        uuid,
  marked_by_name   text not null,
  cleared_at       timestamptz,
  cleared_by_name  text,
  cleared_reason   text
);
create unique index if not exists order_marks_active_uq
  on public.order_marks (variant_id) where cleared_at is null;

-- Einstellungen
create table if not exists public.settings (
  key    text primary key,
  value  text not null
);

-- Inventuren
create table if not exists public.inventories (
  id                uuid primary key default gen_random_uuid(),
  category_id       uuid references public.categories(id),   -- null = ganzes Lager
  status            text not null default 'offen' check (status in ('offen', 'abgeschlossen', 'verworfen')),
  started_at        timestamptz not null default now(),
  started_by_name   text not null,
  finished_at       timestamptz,
  finished_by_name  text,
  booked_count      int
);

create table if not exists public.inventory_counts (
  id               uuid primary key default gen_random_uuid(),
  inventory_id     uuid not null references public.inventories(id),
  item_key         text not null,
  variant_id       uuid not null references public.variants(id),
  batch_id         uuid references public.batches(id),
  counted          numeric(12,2) check (counted is null or counted >= 0),
  counted_by_name  text,
  counted_at       timestamptz not null default now(),
  unique (inventory_id, item_key)
);

-- ---------------------------------------------------------------------
-- 2. HILFSFUNKTIONEN
-- ---------------------------------------------------------------------

-- Name des eingeloggten Benutzers (Peter, Gregor, Leitung)
create or replace function public.lb_user_name()
returns text language plpgsql stable security definer set search_path = public as $$
declare n text;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet. Bitte neu einloggen.';
  end if;
  select display_name into n from public.profiles where id = auth.uid();
  if n is null then
    raise exception 'Für diesen Zugang fehlt das Benutzerprofil.';
  end if;
  return n;
end $$;

create or replace function public.lb_is_leitung()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'leitung');
$$;

-- Zahl deutsch formatieren (2.50 → 2,5)
create or replace function public.lb_zahl(n numeric)
returns text language sql immutable as $$
  select replace(trim_scale(coalesce(n, 0))::text, '.', ',');
$$;

-- Charge für Variante + Ablaufdatum finden oder anlegen
create or replace function public.lb_charge(p_variant_id uuid, p_ablauf date)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from public.batches where variant_id = p_variant_id and expiry_date = p_ablauf;
  if v_id is null then
    insert into public.batches (variant_id, expiry_date) values (p_variant_id, p_ablauf)
    returning id into v_id;
  end if;
  return v_id;
end $$;

-- Profil automatisch anlegen, wenn in Supabase ein Zugang erstellt wird
-- (peter@lagerblick.app → Peter, gregor@… → Gregor, leitung@… → Leitung mit Leitungsrechten)
create or replace function public.lb_handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare uname text := lower(split_part(new.email, '@', 1));
begin
  insert into public.profiles (id, username, display_name, role)
  values (new.id, uname, initcap(uname), case when uname = 'leitung' then 'leitung' else 'lager' end)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists lb_on_auth_user_created on auth.users;
create trigger lb_on_auth_user_created
  after insert on auth.users
  for each row execute function public.lb_handle_new_user();

-- Bereits vorhandene Zugänge nachtragen
insert into public.profiles (id, username, display_name, role)
select u.id, lower(split_part(u.email, '@', 1)), initcap(lower(split_part(u.email, '@', 1))),
       case when lower(split_part(u.email, '@', 1)) = 'leitung' then 'leitung' else 'lager' end
from auth.users u
where u.email is not null
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3. ANSICHTEN (Bestand wird immer aus den Buchungen berechnet)
-- ---------------------------------------------------------------------

create or replace view public.v_variant_stock with (security_invoker = true) as
select v.id as variant_id, coalesce(sum(m.quantity), 0)::numeric as stock
from public.variants v
left join public.movements m on m.variant_id = v.id
group by v.id;

create or replace view public.v_batch_stock with (security_invoker = true) as
select b.id as batch_id, b.variant_id, b.expiry_date, coalesce(sum(m.quantity), 0)::numeric as stock
from public.batches b
left join public.movements m on m.batch_id = b.id
group by b.id;

create or replace view public.v_buchungen with (security_invoker = true) as
select m.id, m.created_at, m.kind, m.quantity, m.unit_price,
       coalesce(m.unit_price, a.price) as preis,
       m.shift, m.note, m.reason, m.user_id, m.user_name,
       m.variant_id, v.color, v.size,
       a.id as article_id, a.article_no, a.name as article_name,
       a.category_id, c.name as category_name, u.name as unit_name,
       m.batch_id, b.expiry_date
from public.movements m
join public.variants v   on v.id = m.variant_id
join public.articles a   on a.id = v.article_id
join public.categories c on c.id = a.category_id
join public.units u      on u.id = a.unit_id
left join public.batches b on b.id = m.batch_id;

-- ---------------------------------------------------------------------
-- 4. BUCHEN (Eingang, Ausgabe, Bestandskorrektur, Anfangsbestand)
-- ---------------------------------------------------------------------

create or replace function public.buchen(
  p_variant_id   uuid,
  p_art          text,
  p_menge        numeric,
  p_schicht      int     default null,
  p_notiz        text    default null,
  p_ablauf       date    default null,
  p_charge_id    uuid    default null,
  p_begruendung  text    default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_name    text;
  v_art_id  uuid;
  v_price   numeric;
  v_filter  boolean;
  v_stock   numeric;
  v_bstock  numeric;
  v_batch   uuid;
  v_rest    numeric;
  v_take    numeric;
  r         record;
  v_notiz   text := nullif(btrim(coalesce(p_notiz, '')), '');
  v_grund   text := nullif(btrim(coalesce(p_begruendung, '')), '');
begin
  v_name := public.lb_user_name();

  select v.article_id into v_art_id from public.variants v where v.id = p_variant_id for update;
  if v_art_id is null then
    raise exception 'Artikel nicht gefunden.';
  end if;

  select a.price, coalesce(c.has_expiry, false) into v_price, v_filter
  from public.articles a join public.categories c on c.id = a.category_id
  where a.id = v_art_id;

  select coalesce(sum(quantity), 0) into v_stock from public.movements where variant_id = p_variant_id;

  if p_menge is null then
    raise exception 'Bitte eine Menge eingeben.';
  end if;
  if p_schicht is not null and p_schicht not in (1, 2, 3) then
    raise exception 'Ungültige Schicht.';
  end if;

  if p_art in ('eingang', 'anfang') then
    if p_menge <= 0 then
      raise exception 'Die Menge muss größer als 0 sein.';
    end if;
    if v_filter then
      if p_ablauf is null then
        raise exception 'Bei Filter/Atemschutz ist das Ablaufdatum Pflicht.';
      end if;
      v_batch := public.lb_charge(p_variant_id, p_ablauf);
    end if;
    insert into public.movements (variant_id, batch_id, kind, quantity, unit_price, note, user_id, user_name)
    values (p_variant_id, v_batch, p_art, p_menge, v_price, v_notiz, v_uid, v_name);
    v_stock := v_stock + p_menge;

  elsif p_art = 'ausgabe' then
    if p_menge <= 0 then
      raise exception 'Die Menge muss größer als 0 sein.';
    end if;
    if v_stock <= 0 then
      raise exception 'Bestand ist 0 – Ausgabe nicht möglich. Dieser Artikel muss jetzt bestellt werden!';
    end if;
    if p_menge > v_stock then
      raise exception 'Nicht genug Bestand: Es sind nur % vorhanden.', public.lb_zahl(v_stock);
    end if;

    if v_filter and p_charge_id is not null then
      if not exists (select 1 from public.batches where id = p_charge_id and variant_id = p_variant_id) then
        raise exception 'Diese Charge gehört nicht zu diesem Artikel.';
      end if;
      select coalesce(sum(quantity), 0) into v_bstock from public.movements where batch_id = p_charge_id;
      if p_menge > v_bstock then
        raise exception 'In dieser Charge sind nur % vorhanden.', public.lb_zahl(v_bstock);
      end if;
      insert into public.movements (variant_id, batch_id, kind, quantity, unit_price, shift, note, user_id, user_name)
      values (p_variant_id, p_charge_id, 'ausgabe', -p_menge, v_price, p_schicht, v_notiz, v_uid, v_name);

    elsif v_filter then
      -- automatisch: zuerst die Charge mit dem frühesten Ablaufdatum
      v_rest := p_menge;
      for r in
        select b.id, coalesce(sum(m.quantity), 0) as st
        from public.batches b
        left join public.movements m on m.batch_id = b.id
        where b.variant_id = p_variant_id
        group by b.id, b.expiry_date, b.created_at
        having coalesce(sum(m.quantity), 0) > 0
        order by b.expiry_date, b.created_at
      loop
        exit when v_rest <= 0;
        v_take := least(v_rest, r.st);
        insert into public.movements (variant_id, batch_id, kind, quantity, unit_price, shift, note, user_id, user_name)
        values (p_variant_id, r.id, 'ausgabe', -v_take, v_price, p_schicht, v_notiz, v_uid, v_name);
        v_rest := v_rest - v_take;
      end loop;
      if v_rest > 0 then
        insert into public.movements (variant_id, batch_id, kind, quantity, unit_price, shift, note, user_id, user_name)
        values (p_variant_id, null, 'ausgabe', -v_rest, v_price, p_schicht, v_notiz, v_uid, v_name);
      end if;

    else
      insert into public.movements (variant_id, kind, quantity, unit_price, shift, note, user_id, user_name)
      values (p_variant_id, 'ausgabe', -p_menge, v_price, p_schicht, v_notiz, v_uid, v_name);
    end if;
    v_stock := v_stock - p_menge;

  elsif p_art = 'korrektur' then
    if v_grund is null then
      raise exception 'Bitte eine Begründung angeben.';
    end if;
    if p_menge < 0 then
      raise exception 'Der Bestand kann nicht kleiner als 0 sein.';
    end if;
    if v_filter and (p_charge_id is not null or p_ablauf is not null) then
      v_batch := coalesce(p_charge_id, public.lb_charge(p_variant_id, p_ablauf));
      select coalesce(sum(quantity), 0) into v_bstock from public.movements where batch_id = v_batch;
      v_take := p_menge - v_bstock;
    elsif v_filter and exists (select 1 from public.batches where variant_id = p_variant_id) then
      raise exception 'Bei Filtern bitte die Charge (Ablaufdatum) wählen.';
    else
      v_take := p_menge - v_stock;
    end if;
    if v_take = 0 then
      raise exception 'Der Bestand stimmt bereits – keine Korrektur nötig.';
    end if;
    insert into public.movements (variant_id, batch_id, kind, quantity, unit_price, note, reason, user_id, user_name)
    values (p_variant_id, v_batch, 'korrektur', v_take, v_price, v_notiz, v_grund, v_uid, v_name);
    v_stock := v_stock + v_take;

  else
    raise exception 'Unbekannte Buchungsart.';
  end if;

  return jsonb_build_object('bestand', v_stock);
end $$;

-- Bei jedem Eingang verschwindet die "Bestellt"-Markierung automatisch
create or replace function public.lb_after_movement()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'eingang' then
    update public.order_marks
       set cleared_at = now(), cleared_by_name = new.user_name, cleared_reason = 'Eingang gebucht'
     where variant_id = new.variant_id and cleared_at is null;
  end if;
  return new;
end $$;

drop trigger if exists lb_movement_after_insert on public.movements;
create trigger lb_movement_after_insert
  after insert on public.movements
  for each row execute function public.lb_after_movement();

-- Buchungen dürfen niemals geändert oder gelöscht werden
create or replace function public.lb_block_change()
returns trigger language plpgsql as $$
begin
  raise exception 'Buchungen können nicht geändert oder gelöscht werden. Bitte eine Korrektur-Buchung machen.';
end $$;

drop trigger if exists lb_movement_no_change on public.movements;
create trigger lb_movement_no_change
  before update or delete on public.movements
  for each row execute function public.lb_block_change();

-- ---------------------------------------------------------------------
-- 5. ARTIKEL & VARIANTEN ANLEGEN
-- ---------------------------------------------------------------------

create or replace function public.artikel_anlegen(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_name  text := public.lb_user_name();
  v_id    uuid;
  v_var   uuid;
  e       jsonb;
  v_anf   numeric;
  v_no    text := btrim(coalesce(p->>'article_no', ''));
begin
  if v_no = '' then raise exception 'Bitte eine Artikelnummer eingeben.'; end if;
  if btrim(coalesce(p->>'name', '')) = '' then raise exception 'Bitte einen Klartext eingeben.'; end if;
  if nullif(p->>'category_id', '') is null then raise exception 'Bitte eine Kategorie wählen.'; end if;
  if nullif(p->>'unit_id', '') is null then raise exception 'Bitte eine Einheit wählen.'; end if;
  if exists (select 1 from public.articles where lower(article_no) = lower(v_no)) then
    raise exception 'Die Artikelnummer „%“ gibt es schon.', v_no;
  end if;
  if jsonb_array_length(coalesce(p->'variants', '[]'::jsonb)) = 0 then
    raise exception 'Bitte mindestens eine Farbe/Größe anlegen.';
  end if;

  insert into public.articles (article_no, name, category_id, unit_id, has_colors, has_sizes,
                               location, price, supplier, supplier_no, note, pack_size, pack_name, created_by)
  values (
    v_no,
    btrim(p->>'name'),
    (p->>'category_id')::uuid,
    (p->>'unit_id')::uuid,
    coalesce((p->>'has_colors')::boolean, false),
    coalesce((p->>'has_sizes')::boolean, false),
    nullif(btrim(coalesce(p->>'location', '')), ''),
    nullif(p->>'price', '')::numeric,
    nullif(btrim(coalesce(p->>'supplier', '')), ''),
    nullif(btrim(coalesce(p->>'supplier_no', '')), ''),
    nullif(btrim(coalesce(p->>'note', '')), ''),
    nullif(p->>'pack_size', '')::numeric,
    nullif(btrim(coalesce(p->>'pack_name', '')), ''),
    auth.uid()
  ) returning id into v_id;

  for e in select * from jsonb_array_elements(p->'variants') loop
    if exists (select 1 from public.variants
               where article_id = v_id
                 and coalesce(lower(color), '') = lower(btrim(coalesce(e->>'color', '')))
                 and coalesce(lower(size), '')  = lower(btrim(coalesce(e->>'size', '')))) then
      continue;
    end if;
    insert into public.variants (article_id, color, size, min_stock)
    values (v_id,
            nullif(btrim(coalesce(e->>'color', '')), ''),
            nullif(btrim(coalesce(e->>'size', '')), ''),
            coalesce(nullif(e->>'min_stock', '')::numeric, 0))
    returning id into v_var;
    v_anf := coalesce(nullif(e->>'anfang', '')::numeric, 0);
    if v_anf > 0 then
      perform public.buchen(v_var, 'anfang', v_anf, null, 'Anfangsbestand', nullif(e->>'ablauf', '')::date, null, null);
    end if;
  end loop;

  return v_id;
end $$;

create or replace function public.variante_anlegen(
  p_article_id uuid, p_color text, p_size text, p_min numeric,
  p_anfang numeric default 0, p_ablauf date default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_name  text := public.lb_user_name();
  v_id    uuid;
  v_arch  boolean;
  v_color text := nullif(btrim(coalesce(p_color, '')), '');
  v_size  text := nullif(btrim(coalesce(p_size, '')), '');
begin
  select id, archived into v_id, v_arch from public.variants
  where article_id = p_article_id
    and coalesce(lower(color), '') = coalesce(lower(v_color), '')
    and coalesce(lower(size), '')  = coalesce(lower(v_size), '');
  if v_id is not null and not v_arch then
    raise exception 'Diese Farbe/Größe gibt es bei diesem Artikel schon.';
  end if;
  if v_id is not null then
    update public.variants set archived = false, min_stock = coalesce(p_min, 0) where id = v_id;
  else
    insert into public.variants (article_id, color, size, min_stock)
    values (p_article_id, v_color, v_size, coalesce(p_min, 0))
    returning id into v_id;
  end if;
  if coalesce(p_anfang, 0) > 0 then
    perform public.buchen(v_id, 'anfang', p_anfang, null, 'Anfangsbestand', p_ablauf, null, null);
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 6. "BESTELLT"-MARKIERUNG
-- ---------------------------------------------------------------------

create or replace function public.bestellt_markieren(p_variant_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_name text := public.lb_user_name(); r record;
begin
  select * into r from public.order_marks where variant_id = p_variant_id and cleared_at is null;
  if found then
    raise exception 'Wurde schon am % von % bestellt.',
      to_char(r.marked_at at time zone 'Europe/Berlin', 'DD.MM.YYYY'), r.marked_by_name;
  end if;
  insert into public.order_marks (variant_id, marked_by, marked_by_name)
  values (p_variant_id, auth.uid(), v_name);
end $$;

create or replace function public.bestellt_zuruecknehmen(p_variant_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_name text := public.lb_user_name();
begin
  update public.order_marks
     set cleared_at = now(), cleared_by_name = v_name, cleared_reason = 'zurückgenommen'
   where variant_id = p_variant_id and cleared_at is null;
end $$;

-- ---------------------------------------------------------------------
-- 7. INVENTUR
-- ---------------------------------------------------------------------

create or replace function public.inventur_starten(p_category_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_name text := public.lb_user_name(); v_id uuid;
begin
  insert into public.inventories (category_id, started_by_name)
  values (p_category_id, v_name) returning id into v_id;
  return v_id;
end $$;

create or replace function public.inventur_zaehlen(
  p_inventory_id uuid, p_variant_id uuid, p_batch_id uuid, p_counted numeric
) returns void language plpgsql security definer set search_path = public as $$
declare v_name text := public.lb_user_name(); v_status text;
begin
  select status into v_status from public.inventories where id = p_inventory_id;
  if v_status is distinct from 'offen' then
    raise exception 'Diese Inventur ist nicht mehr offen.';
  end if;
  if p_counted is not null and p_counted < 0 then
    raise exception 'Die gezählte Menge kann nicht negativ sein.';
  end if;
  insert into public.inventory_counts (inventory_id, item_key, variant_id, batch_id, counted, counted_by_name, counted_at)
  values (p_inventory_id, p_variant_id::text || ':' || coalesce(p_batch_id::text, '-'),
          p_variant_id, p_batch_id, p_counted, v_name, now())
  on conflict (inventory_id, item_key)
  do update set counted = excluded.counted, counted_by_name = excluded.counted_by_name, counted_at = now();
end $$;

create or replace function public.inventur_abschliessen(p_inventory_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_name   text := public.lb_user_name();
  v_inv    record;
  r        record;
  v_sys    numeric;
  v_diff   numeric;
  v_count  int := 0;
  v_grund  text;
begin
  select * into v_inv from public.inventories where id = p_inventory_id for update;
  if v_inv.id is null or v_inv.status <> 'offen' then
    raise exception 'Diese Inventur ist nicht mehr offen.';
  end if;
  v_grund := 'Inventur ' || to_char(v_inv.started_at at time zone 'Europe/Berlin', 'DD.MM.YYYY');

  for r in
    select ic.*, a.price
    from public.inventory_counts ic
    join public.variants v on v.id = ic.variant_id
    join public.articles a on a.id = v.article_id
    where ic.inventory_id = p_inventory_id and ic.counted is not null
  loop
    if r.batch_id is not null then
      select coalesce(sum(quantity), 0) into v_sys from public.movements where batch_id = r.batch_id;
    else
      select coalesce(sum(quantity), 0) into v_sys from public.movements
      where variant_id = r.variant_id and batch_id is null;
      -- Artikel ohne Chargen: kompletter Bestand der Variante
      if not exists (select 1 from public.batches where variant_id = r.variant_id) then
        select coalesce(sum(quantity), 0) into v_sys from public.movements where variant_id = r.variant_id;
      end if;
    end if;
    v_diff := r.counted - v_sys;
    if v_diff <> 0 then
      insert into public.movements (variant_id, batch_id, kind, quantity, unit_price, reason, user_id, user_name)
      values (r.variant_id, r.batch_id, 'korrektur', v_diff, r.price, v_grund, auth.uid(), v_name);
      v_count := v_count + 1;
    end if;
  end loop;

  update public.inventories
     set status = 'abgeschlossen', finished_at = now(), finished_by_name = v_name, booked_count = v_count
   where id = p_inventory_id;
  return v_count;
end $$;

create or replace function public.inventur_verwerfen(p_inventory_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_name text := public.lb_user_name();
begin
  update public.inventories
     set status = 'verworfen', finished_at = now(), finished_by_name = v_name
   where id = p_inventory_id and status = 'offen';
end $$;

-- ---------------------------------------------------------------------
-- 8. AUSWERTUNGEN
-- ---------------------------------------------------------------------

-- Bestand je Variante zu einem bestimmten Zeitpunkt (für den Export)
create or replace function public.bestand_zum(p_zeit timestamptz)
returns table (variant_id uuid, bestand numeric)
language sql stable security invoker set search_path = public as $$
  select v.id, coalesce(sum(m.quantity), 0)::numeric
  from public.variants v
  left join public.movements m on m.variant_id = v.id and m.created_at <= p_zeit
  group by v.id;
$$;

-- Wie oft war ein Artikel im Zeitraum leer (Bestand auf 0 gefallen)?
create or replace function public.stat_leer_ereignisse(p_von timestamptz, p_bis timestamptz)
returns table (variant_id uuid, leer_anzahl int)
language sql stable security invoker set search_path = public as $$
  select x.variant_id, count(*)::int
  from (
    select m.variant_id, m.created_at, m.quantity,
           sum(m.quantity) over (partition by m.variant_id order by m.created_at, m.id
                                 rows between unbounded preceding and current row) as laufend
    from public.movements m
  ) x
  where x.quantity < 0 and x.laufend <= 0 and x.created_at >= p_von and x.created_at <= p_bis
  group by x.variant_id;
$$;

-- ---------------------------------------------------------------------
-- 9. ZUGRIFFSREGELN (Row Level Security)
-- ---------------------------------------------------------------------

alter table public.profiles          enable row level security;
alter table public.categories        enable row level security;
alter table public.units             enable row level security;
alter table public.articles          enable row level security;
alter table public.variants          enable row level security;
alter table public.batches           enable row level security;
alter table public.movements         enable row level security;
alter table public.order_marks       enable row level security;
alter table public.settings          enable row level security;
alter table public.inventories       enable row level security;
alter table public.inventory_counts  enable row level security;

-- Lesen: alle eingeloggten Zugänge dürfen alles sehen
do $$
declare t text;
begin
  foreach t in array array['profiles','categories','units','articles','variants','batches',
                           'movements','order_marks','settings','inventories','inventory_counts']
  loop
    execute format('drop policy if exists "lesen" on public.%I', t);
    execute format('create policy "lesen" on public.%I for select to authenticated using (true)', t);
  end loop;
end $$;

-- Stammdaten anlegen/bearbeiten: alle eingeloggten Zugänge (Löschen gibt es nicht)
do $$
declare t text;
begin
  foreach t in array array['categories','units','articles','variants','settings']
  loop
    execute format('drop policy if exists "anlegen" on public.%I', t);
    execute format('create policy "anlegen" on public.%I for insert to authenticated with check (true)', t);
    execute format('drop policy if exists "bearbeiten" on public.%I', t);
    execute format('create policy "bearbeiten" on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Grundrechte für eingeloggte Zugänge
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update on public.categories, public.units, public.articles, public.variants, public.settings
  to authenticated;

-- Buchungen, Chargen, Markierungen, Inventuren nur über die Funktionen oben.
-- Löschen ist für niemanden erlaubt.
revoke delete, truncate on all tables in schema public from anon, authenticated;
revoke insert, update on public.movements, public.batches, public.order_marks,
                         public.inventories, public.inventory_counts, public.profiles
  from anon, authenticated;
revoke all on all tables in schema public from anon;

grant select on public.v_variant_stock, public.v_batch_stock, public.v_buchungen to authenticated;

-- Funktionen nur für eingeloggte Zugänge
revoke execute on all functions in schema public from anon, public;
grant execute on function
  public.buchen(uuid, text, numeric, int, text, date, uuid, text),
  public.artikel_anlegen(jsonb),
  public.variante_anlegen(uuid, text, text, numeric, numeric, date),
  public.bestellt_markieren(uuid),
  public.bestellt_zuruecknehmen(uuid),
  public.inventur_starten(uuid),
  public.inventur_zaehlen(uuid, uuid, uuid, numeric),
  public.inventur_abschliessen(uuid),
  public.inventur_verwerfen(uuid),
  public.bestand_zum(timestamptz),
  public.stat_leer_ereignisse(timestamptz, timestamptz),
  public.lb_is_leitung(),
  public.lb_user_name(),
  public.lb_zahl(numeric)
to authenticated;

-- ---------------------------------------------------------------------
-- 10. STARTDATEN
-- ---------------------------------------------------------------------

insert into public.categories (name, has_expiry, sort) values
  ('Kleidung', false, 10),
  ('Verbrauchsmaterial', false, 20),
  ('Filter/Atemschutz', true, 30),
  ('Werkzeug', false, 40)
on conflict (name) do nothing;

insert into public.units (name) values
  ('Stück'), ('Rolle'), ('Paar'), ('Karton'), ('Packung'), ('Liter')
on conflict (name) do nothing;

insert into public.settings (key, value) values
  ('ablauf_warnung_monate', '3')
on conflict (key) do nothing;

-- Fertig! ✔
