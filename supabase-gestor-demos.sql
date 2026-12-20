-- ══════════════════════════════════════════════════════════════════════════════
--  GESTOR DE DEMOS · funciones listar_demos() y borrar_demo()
--  Pégalo ENTERO en Supabase → SQL Editor → Run.
--
--  · No modifica ninguna tabla ni ninguna de tus funciones actuales: solo añade dos RPC.
--  · No necesita saber el nombre de tu tabla: lo detecta solo (la que tiene slug + config).
--  · No necesita saber cómo guardas el PIN: reutiliza tu propia función guardar_demo
--    para validarlo, así que respeta tus mismas reglas y tu bloqueo por intentos.
--  · Si algo no encaja, lanza un error y NO deja nada a medias. En ese caso, pásame
--    el mensaje de error y lo ajusto.
-- ══════════════════════════════════════════════════════════════════════════════

do $install$
declare
  rels        text[];
  tbl         text;
  t           regclass;
  col_creado  text;
  col_actual  text;
  col_visitas text;
  sel_creado  text;
  sel_actual  text;
  sel_visitas text;
begin
  -- 1) Localiza la tabla de demos: la que tiene a la vez las columnas "slug" y "config"
  select array_agg(format('%I.%I', ns.nspname, c.relname) order by ns.nspname, c.relname)
    into rels
  from pg_class c
  join pg_namespace ns on ns.oid = c.relnamespace
  where c.relkind = 'r'
    and ns.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
    and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'slug'   and a.attnum > 0 and not a.attisdropped)
    and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'config' and a.attnum > 0 and not a.attisdropped);

  if rels is null then
    raise exception 'No encuentro ninguna tabla con las columnas "slug" y "config". Dime cómo se llama tu tabla.';
  elsif array_length(rels, 1) > 1 then
    raise exception 'Hay varias tablas candidatas (%). Sustituye la detección automática por la tuya.', array_to_string(rels, ', ');
  end if;
  tbl := rels[1];
  t   := tbl::regclass;

  -- 2) Columnas opcionales de fecha y visitas (cada proyecto las nombra a su manera)
  select a.attname into col_creado from pg_attribute a
   where a.attrelid = t and a.attnum > 0 and not a.attisdropped
     and a.attname = any (array['creado_en','creado','created_at','fecha_creacion','inserted_at'])
   order by array_position(array['creado_en','creado','created_at','fecha_creacion','inserted_at'], a.attname) limit 1;

  select a.attname into col_actual from pg_attribute a
   where a.attrelid = t and a.attnum > 0 and not a.attisdropped
     and a.attname = any (array['actualizado_en','actualizado','updated_at','modificado_en','fecha_actualizacion'])
   order by array_position(array['actualizado_en','actualizado','updated_at','modificado_en','fecha_actualizacion'], a.attname) limit 1;

  select a.attname into col_visitas from pg_attribute a
   where a.attrelid = t and a.attnum > 0 and not a.attisdropped
     and a.attname = any (array['visitas','visits','vistas','contador_visitas'])
   order by array_position(array['visitas','visits','vistas','contador_visitas'], a.attname) limit 1;

  sel_creado  := case when col_creado  is null then 'null::timestamptz' else format('d.%I::timestamptz', col_creado)  end;
  sel_actual  := case when col_actual  is null then 'null::timestamptz' else format('d.%I::timestamptz', col_actual)  end;
  sel_visitas := case when col_visitas is null then 'null::int'         else format('d.%I::int',         col_visitas) end;

  raise notice 'Tabla detectada: %  (creado=%, actualizado=%, visitas=%)', tbl,
               coalesce(col_creado,'—'), coalesce(col_actual,'—'), coalesce(col_visitas,'—');

  -- 3) listar_demos(p_pin): devuelve el listado del panel. Protegida con tu PIN.
  execute format($fn$
    create or replace function public.listar_demos(p_pin text)
    returns jsonb
    language plpgsql
    security definer
    set search_path = public
    as $body$
    declare
      v_check jsonb;
      v_out   jsonb;
    begin
      -- Valida el PIN con tu propia función: se guarda y se borra una demo de comprobación.
      v_check := public.guardar_demo(p_slug => 'zzz-comprobacion-pin', p_config => '{"marca":"comprobacion"}'::jsonb, p_pin => p_pin);
      delete from %1$s where slug = 'zzz-comprobacion-pin';
      if coalesce((v_check->>'ok')::boolean, false) is not true then
        return v_check;   -- {"error":"pin"} / {"error":"bloqueado","minutos":n} …
      end if;

      select coalesce(jsonb_agg(x - 'orden' order by x->>'orden' desc), '[]'::jsonb) into v_out
      from (
        select jsonb_build_object(
                 'slug',        d.slug,
                 'marca',       coalesce(d.config->'custom_store'->'brand'->>'name', d.config->>'marca', d.slug),
                 'logo',        coalesce(d.config->'custom_store'->'brand'->>'logo', d.config->>'logo'),
                 'productos',   coalesce(jsonb_array_length(d.config->'custom_store'->'products'), 0),
                 'creado',      %2$s,
                 'actualizado', %3$s,
                 'visitas',     %4$s,
                 'orden',       coalesce(%3$s, %2$s, '-infinity'::timestamptz)
               ) as x
        from %1$s d
      ) s;
      return v_out;
    end
    $body$;
  $fn$, tbl, sel_creado, sel_actual, sel_visitas);

  -- 4) borrar_demo(p_slug, p_pin): elimina una demo. Protegida con tu PIN.
  execute format($fn$
    create or replace function public.borrar_demo(p_slug text, p_pin text)
    returns jsonb
    language plpgsql
    security definer
    set search_path = public
    as $body$
    declare
      v_cfg   jsonb;
      v_check jsonb;
    begin
      select d.config into v_cfg from %1$s d where d.slug = p_slug;
      if v_cfg is null then
        return jsonb_build_object('ok', false, 'error', 'no_existe');
      end if;
      -- Valida el PIN reescribiendo la MISMA configuración (no cambia nada) y luego borra.
      v_check := public.guardar_demo(p_slug => p_slug, p_config => v_cfg, p_pin => p_pin);
      if coalesce((v_check->>'ok')::boolean, false) is not true then
        return v_check;
      end if;
      delete from %1$s where slug = p_slug;
      return jsonb_build_object('ok', true, 'slug', p_slug);
    end
    $body$;
  $fn$, tbl);
end
$install$;

-- 5) Permisos: solo ejecutar las dos RPC (la tabla sigue cerrada por RLS como hasta ahora)
revoke all on function public.listar_demos(text) from public;
revoke all on function public.borrar_demo(text, text) from public;
grant execute on function public.listar_demos(text) to anon, authenticated;
grant execute on function public.borrar_demo(text, text) to anon, authenticated;

-- 6) Comprobación rápida: cambia 1234 por tu PIN real
-- select public.listar_demos('1234');
