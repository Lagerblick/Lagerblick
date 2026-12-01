-- =====================================================================
-- LagerBlick – Update 1: Verpackung (z. B. Karton à 50 Stück)
-- Einmal in Supabase → SQL Editor einfügen und "Run" drücken.
-- =====================================================================

alter table public.articles add column if not exists pack_size numeric(12,2) check (pack_size is null or pack_size > 0);
alter table public.articles add column if not exists pack_name text;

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

grant execute on function public.artikel_anlegen(jsonb) to authenticated;

-- Fertig! ✔
