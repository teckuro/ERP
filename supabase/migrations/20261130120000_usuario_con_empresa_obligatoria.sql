-- EMP-01 — Todo usuario pertenece a una empresa que existe.
--
-- Problema:
--   tg_seed_id_empresa_jwt (F03b) asigna empresa a los usuarios nuevos solo mientras exista
--   una. Con dos o más, un usuario creado sin empresa explícita (p. ej. en el panel de
--   Supabase) quedaba sin empresa.
--
-- Cambio:
--   - Se rechaza crear un usuario sin empresa válida, o quitársela.
--   - Se rechaza eliminar (o renumerar) una empresa que tenga usuarios.
--   tg_seed_id_empresa_jwt se mantiene: con una sola empresa, sigue completándola.
--
-- Por qué diferido:
--   Supabase Auth inserta el usuario y agrega su app_metadata en una segunda sentencia de la
--   misma transacción. La regla se evalúa al confirmar, con la fila final.
--
-- Solo mira app_metadata (SEC-07). Iniciar sesión no modifica app_metadata: no la dispara.
--
-- Si ya hay usuarios sin empresa, la migración se detiene sin cambiar nada: se corrigen antes
-- (npm run empresa:verificar -- <ambiente>).
--
-- Revertir:
--   drop trigger tg_auth_users_exigir_empresa on auth.users;
--   drop trigger tg_empresa_con_usuarios on public.empresa;
--   drop function public.tg_exigir_empresa_usuario();
--   drop function public.tg_impedir_borrar_empresa_con_usuarios();

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Nadie crea usuarios entre la comprobación y la creación de los triggers.
lock table auth.users in share row exclusive mode;

do $previo$
declare
  v_sin_empresa integer;
begin
  select count(*) into v_sin_empresa
  from auth.users u
  where u.deleted_at is null
    and not exists (
      select 1 from public.empresa e
      where e.id_empresa::text = u.raw_app_meta_data ->> 'id_empresa'
    );

  if v_sin_empresa > 0 then
    raise exception 'EMP-01: hay % usuario(s) sin empresa válida. Asígneles una antes de aplicar.', v_sin_empresa;
  end if;
end
$previo$;

create or replace function public.tg_exigir_empresa_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_empresa text;
  v_eliminado timestamptz;
begin
  -- Diferido: NEW es la fila de cuando se encoló el evento. Se lee la versión final.
  select u.raw_app_meta_data ->> 'id_empresa', u.deleted_at
    into v_empresa, v_eliminado
  from auth.users u
  where u.id = new.id;

  if not found or v_eliminado is not null then
    return null;
  end if;

  -- Bloquea la empresa contra un borrado simultáneo hasta confirmar.
  perform 1 from public.empresa e where e.id_empresa::text = v_empresa for key share;
  if not found then
    raise exception 'EMP-01: el usuario debe pertenecer a una empresa existente (app_metadata.id_empresa).'
      using errcode = '23514';
  end if;

  return null;
end;
$function$;

comment on function public.tg_exigir_empresa_usuario() is
  'EMP-01: rechaza usuarios sin una empresa existente en app_metadata.id_empresa. Diferido: valida al confirmar.';

revoke all on function public.tg_exigir_empresa_usuario() from public, anon, authenticated;

drop trigger if exists tg_auth_users_exigir_empresa on auth.users;
create constraint trigger tg_auth_users_exigir_empresa
  after insert or update of raw_app_meta_data on auth.users
  deferrable initially deferred
  for each row execute function public.tg_exigir_empresa_usuario();

create or replace function public.tg_impedir_borrar_empresa_con_usuarios()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'UPDATE' and new.id_empresa = old.id_empresa then
    return new;
  end if;

  if exists (
    select 1 from auth.users u
    where u.deleted_at is null
      and u.raw_app_meta_data ->> 'id_empresa' = old.id_empresa::text
  ) then
    raise exception 'EMP-01: la empresa tiene usuarios. Muévalos o elimínelos antes.'
      using errcode = '23503';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$function$;

comment on function public.tg_impedir_borrar_empresa_con_usuarios() is
  'EMP-01: rechaza eliminar o renumerar una empresa con usuarios.';

revoke all on function public.tg_impedir_borrar_empresa_con_usuarios() from public, anon, authenticated;

drop trigger if exists tg_empresa_con_usuarios on public.empresa;
create trigger tg_empresa_con_usuarios
  before delete or update of id_empresa on public.empresa
  for each row execute function public.tg_impedir_borrar_empresa_con_usuarios();

commit;
