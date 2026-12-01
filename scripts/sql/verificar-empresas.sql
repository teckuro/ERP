-- Solo lectura: detecta usuarios sin empresa (o con una que no existe) y empresas incompletas.
-- Muestra solo conteos e ids de empresa, sin correos. Falla si encuentra algo.

select
  count(*) as usuarios,
  count(*) filter (where coalesce(u.raw_app_meta_data ->> 'id_empresa', '') = '') as sin_empresa,
  count(*) filter (
    where coalesce(u.raw_app_meta_data ->> 'id_empresa', '') <> ''
      and not exists (select 1 from public.empresa e where e.id_empresa::text = u.raw_app_meta_data ->> 'id_empresa')
  ) as empresa_inexistente,
  count(*) filter (where coalesce(u.raw_app_meta_data ->> 'role', '') = '') as sin_rol
from auth.users u
where u.deleted_at is null;

select
  e.id_empresa,
  exists (
    select 1 from auth.users u
    where u.deleted_at is null
      and u.raw_app_meta_data ->> 'id_empresa' = e.id_empresa::text
      and lower(replace(u.raw_app_meta_data ->> 'role', '-', '_')) in ('admin_sistema', 'admin', 'administrador', 'administrator')
  ) as con_administrador,
  exists (
    select 1 from public.nomina_plantilla_ciclo p
    where p.id_empresa = e.id_empresa and p.codigo = 'MES' and p.activo
  ) as con_plantilla_mes,
  exists (
    select 1 from public.perfil_acceso p
    where p.id_empresa = e.id_empresa and p.rol_base = 'admin_sistema' and p.activo
  ) as con_perfil_admin,
  exists (select 1 from public.sucursal s where s.id_empresa = e.id_empresa) as con_sucursal
from public.empresa e
order by e.id_empresa;

do $verificar$
declare
  v_usuarios integer;
  v_empresas integer;
begin
  select count(*) into v_usuarios from auth.users u
  where u.deleted_at is null
    and not exists (select 1 from public.empresa e where e.id_empresa::text = u.raw_app_meta_data ->> 'id_empresa');

  select count(*) into v_empresas from public.empresa e
  where not exists (
      select 1 from auth.users u
      where u.deleted_at is null
        and u.raw_app_meta_data ->> 'id_empresa' = e.id_empresa::text
        and lower(replace(u.raw_app_meta_data ->> 'role', '-', '_')) in ('admin_sistema', 'admin', 'administrador', 'administrator')
    )
    or not exists (
      select 1 from public.nomina_plantilla_ciclo p
      where p.id_empresa = e.id_empresa and p.codigo = 'MES' and p.activo
    );

  if v_usuarios > 0 or v_empresas > 0 then
    raise exception 'Hay % usuario(s) sin empresa válida y % empresa(s) sin administrador o sin plantilla MES.', v_usuarios, v_empresas;
  end if;
end
$verificar$;
