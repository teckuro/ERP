-- =============================================================================
-- NOM-MOV-01 — El paso Movimientos de la nómina muestra lo registrado en el mes
-- Fecha: 2027-01-07
--
-- Antes, el paso solo contaba los movimientos fijos y los agregados en la propia nómina.
-- Las comisiones, bonos, ausencias y licencias de novedad_remuneracion_periodo entraban al
-- cálculo, pero la persona aparecía «Sin movimientos».
--
-- Solo cambian dos funciones de lectura: mismas firmas, mismos permisos y ningún dato escrito.
-- Lo que falta autorizar suma en cuenta_items, no en los montos ni en los aplicados.
-- =============================================================================

begin;

set local search_path = public;

create or replace function public.listar_movimientos_trabajadores_nomina(
  p_nomina_id uuid,
  p_page integer default 1,
  p_page_size integer default 25,
  p_busqueda text default null,
  p_estado text default null,     -- con-pendientes | solo-aplicados | con-omitidos
  p_categoria text default null   -- con-haberes | con-descuentos | con-ausencias | con-informativos
)
returns table (
  trabajador_id integer,
  nombre text,
  rut text,
  cargo text,
  departamento text,
  total_haberes numeric,
  total_descuentos numeric,
  cuenta_ausencias bigint,
  cuenta_informativos bigint,
  cuenta_pendientes bigint,
  cuenta_aplicados bigint,
  cuenta_omitidos bigint,
  cuenta_manuales_aplicados bigint,
  cuenta_items bigint,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_nomina public.nomina_periodo;
begin
  select * into v_nomina
  from public.nomina_periodo
  where id = p_nomina_id;

  if not found then
    raise exception 'listar_movimientos_trabajadores_nomina: nómina no encontrada'
      using errcode = 'P0002';
  end if;

  return query
  with dotacion as (
    select distinct on (persona_id)
      persona_id,
      segmento_id
    from (
      select unnest(s.trabajador_ids) as persona_id, s.id as segmento_id, s.ordinal
      from public.segmento_nomina s
      where s.id_nomina_periodo = p_nomina_id
    ) base
    order by persona_id, ordinal
  ),
  recurrentes as (
    select r.*
    from public.movimiento_recurrente r
    where r.id_empresa = v_nomina.id_empresa
      and r.estado = 'activo'
  ),
  movs as (
    select m.*
    from public.movimiento_nomina m
    where m.id_nomina_periodo = p_nomina_id
  ),
  registrados as (
    -- Lo registrado en la pantalla Movimientos y las licencias. Misma clasificación que el
    -- cálculo: solo lo autorizado entra, y un anticipo no usa estos movimientos.
    select
      n.id_persona as persona_id,
      case when n.estado = 'aprobada' then 'aplicado' else 'por_autorizar' end as estado_item,
      case
        when n.categoria in ('ausencia_descuento_tiempo', 'licencia_permiso') then 'ausencia'
        when n.categoria = 'anticipo_descuento_unico' or n.tipo_movimiento = 'descuento' then 'descuento'
        when n.categoria in ('haber_variable', 'tiempo_trabajado_adicional') or n.tipo_movimiento = 'haber' then 'haber'
        else 'informativo'
      end as categoria,
      n.monto
    from public.novedad_remuneracion_periodo n
    join dotacion d on d.persona_id = n.id_persona
    left join public.contrato c on c.id_contrato = n.id_contrato
    where n.periodo = v_nomina.periodo
      and n.estado in ('aprobada', 'borrador', 'pendiente_revision', 'rechazada')
      and (n.id_contrato is null or c.id_empresa = v_nomina.id_empresa)
      and v_nomina.naturaleza is distinct from 'anticipo'
  ),
  items as (
    -- Configurados: recurrente aplicable × trabajador de la dotación.
    select
      d.persona_id,
      case
        when m.id is null then 'pendiente'
        when m.estado = 'omitido' then 'omitido'
        else 'aplicado'
      end as estado_item,
      r.categoria,
      r.monto,
      false as es_manual
    from recurrentes r
    join dotacion d on (
      (r.id_persona is not null and r.id_persona = d.persona_id)
      or (r.id_persona is null and r.id_segmento_nomina is not null
          and r.id_segmento_nomina = d.segmento_id)
      or (r.id_persona is null and r.id_segmento_nomina is null)
    )
    left join movs m
      on m.id_persona = d.persona_id
     and m.id_recurrente = r.id
     and m.tipo = r.tipo
    union all
    -- Manuales del período.
    select
      m.id_persona,
      case when m.estado = 'omitido' then 'omitido' else 'aplicado' end,
      m.categoria,
      m.monto,
      true
    from movs m
    where m.origen = 'manual'
    union all
    select g.persona_id, g.estado_item, g.categoria, g.monto, false
    from registrados g
  ),
  agregado as (
    select
      d.persona_id,
      coalesce(sum(i.monto) filter (where i.estado_item = 'aplicado' and i.categoria = 'haber'), 0) as total_haberes,
      coalesce(sum(i.monto) filter (where i.estado_item = 'aplicado' and i.categoria = 'descuento'), 0) as total_descuentos,
      count(i.*) filter (where i.estado_item in ('pendiente', 'aplicado') and i.categoria = 'ausencia') as cuenta_ausencias,
      count(i.*) filter (where i.estado_item in ('pendiente', 'aplicado') and i.categoria = 'informativo') as cuenta_informativos,
      count(i.*) filter (where i.estado_item = 'pendiente') as cuenta_pendientes,
      count(i.*) filter (where i.estado_item = 'aplicado') as cuenta_aplicados,
      count(i.*) filter (where i.estado_item = 'omitido') as cuenta_omitidos,
      count(i.*) filter (where i.es_manual and i.estado_item = 'aplicado') as cuenta_manuales_aplicados,
      count(i.*) as cuenta_items,
      count(i.*) filter (where i.categoria = 'haber') as cuenta_items_haber,
      count(i.*) filter (where i.categoria = 'descuento') as cuenta_items_descuento
    from dotacion d
    left join items i on i.persona_id = d.persona_id
    group by d.persona_id
  ),
  con_identidad as (
    select
      a.*,
      trim(both ' ' from concat_ws(' ', p.nombres, p.apellido_paterno, p.apellido_materno)) as nombre,
      concat(p.rut, '-', p.dv) as rut,
      coalesce(ct.cargo, '')::text as cargo,
      coalesce(de.nombre, '')::text as departamento
    from agregado a
    join public.persona p on p.id_persona = a.persona_id
    left join lateral (
      select c.*
      from public.contrato c
      where c.id_persona = p.id_persona
        and c.id_empresa = v_nomina.id_empresa
        and c.estado = 'ACTIVO'
      order by c.fecha_inicio desc, c.id_contrato desc
      limit 1
    ) ct on true
    left join public.departamento_empresa de
      on de.id_departamento_empresa = ct.id_departamento_empresa
  ),
  filtrado as (
    select *
    from con_identidad ci
    where
      (
        p_busqueda is null
        or ci.nombre ilike '%' || p_busqueda || '%'
        or ci.rut ilike '%' || p_busqueda || '%'
        or ci.cargo ilike '%' || p_busqueda || '%'
        or ci.departamento ilike '%' || p_busqueda || '%'
      )
      and (
        p_estado is null
        or (p_estado = 'con-pendientes' and ci.cuenta_pendientes > 0)
        or (p_estado = 'solo-aplicados' and ci.cuenta_aplicados > 0
            and ci.cuenta_pendientes = 0 and ci.cuenta_omitidos = 0)
        or (p_estado = 'con-omitidos' and ci.cuenta_omitidos > 0)
      )
      and (
        p_categoria is null
        or (p_categoria = 'con-haberes' and (ci.total_haberes > 0 or ci.cuenta_items_haber > 0))
        or (p_categoria = 'con-descuentos' and (ci.total_descuentos > 0 or ci.cuenta_items_descuento > 0))
        or (p_categoria = 'con-ausencias' and ci.cuenta_ausencias > 0)
        or (p_categoria = 'con-informativos' and ci.cuenta_informativos > 0)
      )
  )
  select
    f.persona_id,
    f.nombre,
    f.rut,
    f.cargo,
    f.departamento,
    f.total_haberes,
    f.total_descuentos,
    f.cuenta_ausencias,
    f.cuenta_informativos,
    f.cuenta_pendientes,
    f.cuenta_aplicados,
    f.cuenta_omitidos,
    f.cuenta_manuales_aplicados,
    f.cuenta_items,
    count(*) over()
  from filtrado f
  order by (f.cuenta_pendientes > 0) desc, f.nombre, f.persona_id
  offset greatest(p_page - 1, 0) * greatest(p_page_size, 1)
  limit least(greatest(p_page_size, 1), 200);
end;
$$;

create or replace function public.resumen_movimientos_nomina(p_nomina_id uuid)
returns table (
  trabajadores_con_movimientos bigint,
  trabajadores_con_pendientes bigint,
  total_haberes numeric,
  total_descuentos numeric,
  total_pendientes bigint,
  total_aplicados bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_nomina public.nomina_periodo;
begin
  select * into v_nomina
  from public.nomina_periodo
  where id = p_nomina_id;

  if not found then
    raise exception 'resumen_movimientos_nomina: nómina no encontrada'
      using errcode = 'P0002';
  end if;

  return query
  with dotacion as (
    select distinct on (persona_id)
      persona_id,
      segmento_id
    from (
      select unnest(s.trabajador_ids) as persona_id, s.id as segmento_id, s.ordinal
      from public.segmento_nomina s
      where s.id_nomina_periodo = p_nomina_id
    ) base
    order by persona_id, ordinal
  ),
  recurrentes as (
    select r.*
    from public.movimiento_recurrente r
    where r.id_empresa = v_nomina.id_empresa
      and r.estado = 'activo'
  ),
  movs as (
    select m.*
    from public.movimiento_nomina m
    where m.id_nomina_periodo = p_nomina_id
  ),
  registrados as (
    -- Lo registrado en la pantalla Movimientos y las licencias. Misma clasificación que el
    -- cálculo: solo lo autorizado entra, y un anticipo no usa estos movimientos.
    select
      n.id_persona as persona_id,
      case when n.estado = 'aprobada' then 'aplicado' else 'por_autorizar' end as estado_item,
      case
        when n.categoria in ('ausencia_descuento_tiempo', 'licencia_permiso') then 'ausencia'
        when n.categoria = 'anticipo_descuento_unico' or n.tipo_movimiento = 'descuento' then 'descuento'
        when n.categoria in ('haber_variable', 'tiempo_trabajado_adicional') or n.tipo_movimiento = 'haber' then 'haber'
        else 'informativo'
      end as categoria,
      n.monto
    from public.novedad_remuneracion_periodo n
    join dotacion d on d.persona_id = n.id_persona
    left join public.contrato c on c.id_contrato = n.id_contrato
    where n.periodo = v_nomina.periodo
      and n.estado in ('aprobada', 'borrador', 'pendiente_revision', 'rechazada')
      and (n.id_contrato is null or c.id_empresa = v_nomina.id_empresa)
      and v_nomina.naturaleza is distinct from 'anticipo'
  ),
  items as (
    select
      d.persona_id,
      case
        when m.id is null then 'pendiente'
        when m.estado = 'omitido' then 'omitido'
        else 'aplicado'
      end as estado_item,
      r.categoria,
      r.monto,
      false as es_registrado
    from recurrentes r
    join dotacion d on (
      (r.id_persona is not null and r.id_persona = d.persona_id)
      or (r.id_persona is null and r.id_segmento_nomina is not null
          and r.id_segmento_nomina = d.segmento_id)
      or (r.id_persona is null and r.id_segmento_nomina is null)
    )
    left join movs m
      on m.id_persona = d.persona_id
     and m.id_recurrente = r.id
     and m.tipo = r.tipo
    union all
    select
      m.id_persona,
      case when m.estado = 'omitido' then 'omitido' else 'aplicado' end,
      m.categoria,
      m.monto,
      false
    from movs m
    where m.origen = 'manual'
    union all
    select g.persona_id, g.estado_item, g.categoria, g.monto, true
    from registrados g
  ),
  agregado as (
    select
      d.persona_id,
      coalesce(sum(i.monto) filter (where i.estado_item = 'aplicado' and i.categoria = 'haber'), 0) as haberes,
      coalesce(sum(i.monto) filter (where i.estado_item = 'aplicado' and i.categoria = 'descuento'), 0) as descuentos,
      count(i.*) filter (where i.estado_item = 'pendiente') as pendientes,
      -- Sin lo registrado: este total decide si faltan por cargar los que se repiten.
      count(i.*) filter (where i.estado_item = 'aplicado' and not i.es_registrado) as aplicados,
      count(i.*) as items
    from dotacion d
    left join items i on i.persona_id = d.persona_id
    group by d.persona_id
  )
  select
    count(*) filter (where a.items > 0),
    count(*) filter (where a.pendientes > 0),
    coalesce(sum(a.haberes), 0),
    coalesce(sum(a.descuentos), 0),
    coalesce(sum(a.pendientes), 0)::bigint,
    coalesce(sum(a.aplicados), 0)::bigint
  from agregado a;
end;
$$;

commit;
