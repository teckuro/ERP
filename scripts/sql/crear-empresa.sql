-- Alta de empresa con todo lo necesario para operar. Lo ejecuta scripts/crear-empresa.mjs,
-- que abre y cierra la transacción y deja los datos (JSON) en el ajuste local erp.alta_empresa.
--
-- Garantía: si la empresa no queda con su administrador y su configuración base, no se crea.

do $alta$
declare
  v_datos    jsonb := current_setting('erp.alta_empresa')::jsonb;
  v_email    text := v_datos ->> 'administradorEmail';
  v_empresa  integer;
  v_sucursal integer;
  v_perfil   integer;
  v_usuario  auth.users%rowtype;
  v_meta     jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('ERP-crear-empresa'));

  -- 1. Administrador: si el correo ya tiene cuenta, debe estar libre; si no, se crea en el paso 4.
  select * into v_usuario from auth.users u
  where lower(u.email) = v_email and u.deleted_at is null
  for update;

  -- Solo se asigna a quien está libre. tg_seed_id_empresa_jwt pone la empresa existente a todo
  -- usuario nuevo mientras haya una sola: ese caso (sin rol ni perfil y sin haber entrado nunca)
  -- también cuenta como libre.
  if v_usuario.id is not null
     and coalesce(v_usuario.raw_app_meta_data ->> 'id_empresa', '') <> ''
     and not (
       v_usuario.last_sign_in_at is null
       and coalesce(v_usuario.raw_app_meta_data ->> 'role', '') = ''
       and coalesce(v_usuario.raw_app_meta_data ->> 'id_perfil', '') = ''
     ) then
    raise exception 'El usuario administrador ya pertenece a otra empresa. Use otro correo.';
  end if;

  if exists (select 1 from public.empresa e where e.rut = v_datos -> 'empresa' ->> 'rut') then
    raise exception 'Ya existe una empresa con ese RUT.';
  end if;

  if v_datos -> 'empresa' ->> 'id_organismo_administrador_ley_16744' is not null
     and not exists (
       select 1 from public.organismo_administrador_ley_16744 o
       where o.id_organismo_administrador_ley_16744
         = (v_datos -> 'empresa' ->> 'id_organismo_administrador_ley_16744')::integer
     ) then
    raise exception 'mutual.idOrganismo no existe en el catálogo.';
  end if;

  -- 2. Empresa
  insert into public.empresa (
    rut, dv, razon_social, nombre_fantasia, giro, actividad_economica,
    representante_legal_nombre, representante_legal_rut, representante_legal_dv,
    representante_legal_email, representante_legal_telefono,
    email_contacto, telefono_contacto, direccion_linea_1, direccion_linea_2,
    comuna, ciudad, region, codigo_postal,
    aplica_ley_16744, id_organismo_administrador_ley_16744, tasa_adicional_diferenciada,
    vigencia_inicio, vigencia_fin
  )
  select
    e.rut, e.dv, e.razon_social, e.nombre_fantasia, e.giro, e.actividad_economica,
    e.representante_legal_nombre, e.representante_legal_rut, e.representante_legal_dv,
    e.representante_legal_email, e.representante_legal_telefono,
    e.email_contacto, e.telefono_contacto, e.direccion_linea_1, e.direccion_linea_2,
    e.comuna, e.ciudad, e.region, e.codigo_postal,
    e.aplica_ley_16744, e.id_organismo_administrador_ley_16744, e.tasa_adicional_diferenciada,
    e.vigencia_inicio, e.vigencia_fin
  from jsonb_populate_record(null::public.empresa, v_datos -> 'empresa') e
  returning id_empresa into v_empresa;

  -- 3. Configuración base
  insert into public.empresa_config_documento (id_empresa) values (v_empresa);

  insert into public.sucursal (id_empresa, codigo, nombre, direccion)
  values (
    v_empresa,
    v_datos -> 'sucursal' ->> 'codigo',
    v_datos -> 'sucursal' ->> 'nombre',
    v_datos -> 'empresa' ->> 'direccion_linea_1'
  )
  returning id_sucursal into v_sucursal;

  insert into public.departamento_empresa (id_empresa, id_sucursal, codigo, nombre)
  values (v_empresa, v_sucursal, v_datos -> 'departamento' ->> 'codigo', v_datos -> 'departamento' ->> 'nombre');

  -- Mismas plantillas que siembran las migraciones F01, F03 y F10/F11.
  insert into public.nomina_plantilla_ciclo (
    id_empresa, codigo, nombre, tipo, naturaleza, configuracion,
    regla_fecha_pago, politica_fin_semana, regla_anticipo, descripcion, activo, version
  ) values
    (v_empresa, 'MES', 'Mes calendario', 'mensual', 'liquidacion_legal', '{"rango": "mes_calendario"}',
     '{"tipo": "ultimo_dia_habil"}', 'adelantar', null,
     'Mes calendario, pago en último día hábil con adelanto a viernes si cae en fin de semana.', true, 1),
    (v_empresa, 'MES-ANT-15', 'Anticipo mensual 50 % día 15', 'mensual', 'anticipo', '{}',
     '{"tipo": "dia_fijo", "dia": 15}', 'adelantar', '{"modo": "porcentaje", "valor": 50}',
     'Anticipo del 50 % del líquido proyectado, pagado el día 15 (o viernes anterior si cae en fin de semana).', true, 1),
    (v_empresa, 'QUIN', 'Anticipo quincenal', 'quincenal', 'anticipo', '{}',
     '{"tipo": "dia_habil_n", "n_habil": 3}', 'adelantar', '{"modo": "porcentaje", "valor": 50}',
     'Quincenas 1–15 y 16–fin de mes. Anticipo interno consolidable en mensual.', true, 1),
    (v_empresa, 'SEM', 'Anticipo semanal', 'semanal', 'anticipo', '{}',
     '{"tipo": "dia_habil_n", "n_habil": 5}', 'adelantar', '{"modo": "porcentaje", "valor": 25}',
     'Semanas lun–dom con pago viernes. Anticipo interno consolidable en mensual.', true, 1);

  insert into public.perfil_acceso (id_empresa, nombre, descripcion, rol_base) values
    (v_empresa, 'Administrador del sistema', 'Acceso total, incluida la administración de usuarios y seguridad.', 'admin_sistema'),
    (v_empresa, 'Administrador de remuneraciones', 'Gestión completa de nóminas, cierres y parámetros operativos.', 'admin_remuneraciones'),
    (v_empresa, 'Operador de remuneraciones', 'Operación diaria: empleados, movimientos y validaciones.', 'operador_remuneraciones'),
    (v_empresa, 'Consulta', 'Solo lectura de la información autorizada.', 'consulta_remuneraciones');

  select id_perfil into strict v_perfil from public.perfil_acceso
  where id_empresa = v_empresa and rol_base = 'admin_sistema';

  -- 4. Administrador: empresa, rol y perfil solo en app_metadata (SEC-07)
  v_meta := jsonb_build_object('id_empresa', v_empresa, 'role', 'admin_sistema', 'id_perfil', v_perfil);

  if v_usuario.id is not null then
    update auth.users
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || v_meta,
        updated_at = now()
    where id = v_usuario.id;
  else
    -- Cuenta nueva con clave aleatoria que nadie conoce: la persona define la suya con
    -- «Recuperar contraseña», que llega a su correo. Los token van en '' (Auth no admite null).
    v_usuario.id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', v_usuario.id, 'authenticated', 'authenticated', v_email,
      extensions.crypt(encode(extensions.gen_random_bytes(32), 'hex'), extensions.gen_salt('bf')), now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')) || v_meta,
      jsonb_strip_nulls(jsonb_build_object('full_name', v_datos ->> 'administradorNombre')),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    values (
      v_usuario.id::text, v_usuario.id,
      jsonb_build_object('sub', v_usuario.id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
      'email', now(), now()
    );
  end if;

  -- 5. Comprobación final: sin esto, todo se revierte
  if not exists (
    select 1 from auth.users u
    where u.id = v_usuario.id
      and u.raw_app_meta_data ->> 'id_empresa' = v_empresa::text
      and u.raw_app_meta_data ->> 'role' = 'admin_sistema'
  ) then
    raise exception 'La empresa quedaría sin administrador: no se crea.';
  end if;

  perform set_config('erp.alta_resultado', v_empresa::text, true);
end
$alta$;

select
  e.id_empresa,
  e.razon_social,
  e.rut || '-' || e.dv as rut,
  (select count(*) from public.nomina_plantilla_ciclo p where p.id_empresa = e.id_empresa) as plantillas,
  (select count(*) from public.perfil_acceso p where p.id_empresa = e.id_empresa) as perfiles,
  (select count(*) from auth.users u where u.raw_app_meta_data ->> 'id_empresa' = e.id_empresa::text) as usuarios
from public.empresa e
where e.id_empresa = current_setting('erp.alta_resultado')::integer;
