-- =============================================================================
-- DEMO-01 — Empresa ficticia por cliente, con vencimiento
--
-- Mientras no exista una base propia para demos, vive en erp-staging. NUNCA en producción: por eso
-- no es una migración y está fuera de supabase/migrations/. Se puede aplicar más de una vez.
-- Se niega a correr si nadie confirmó la base, o si parece producción (más de una empresa ajena):
--
--   psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -c "set erp.es_base_demo = 'si'" -f supabase/demo/demo.sql
--
-- Qué hace:
--   demo_solicitar()       registra el formulario y decide si se envía el enlace.
--   demo_envio_fallido()   devuelve el cupo si el correo no salió.
--   demo_volver()          con el correo y el código personal, vuelve a una demo ya abierta.
--   demo_abrir()           con el enlace, crea la empresa ficticia (o vuelve a la ya creada).
--   demo_borrar_vencidas() elimina las empresas vencidas con todo lo suyo.
-- Solo service_role las ejecuta (Edge Function `demo`). Nadie las llama desde el navegador.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtext('DEMO-01'));

DO $previo$
BEGIN
  IF COALESCE(CURRENT_SETTING('erp.es_base_demo', TRUE), '') <> 'si' THEN
    RAISE EXCEPTION 'DEMO-01: confirme que esta es la base de demos (set erp.es_base_demo = ''si'').';
  END IF;
  IF TO_REGCLASS('public.demo_solicitud') IS NULL AND (SELECT COUNT(*) FROM public.empresa) > 1 THEN
    RAISE EXCEPTION 'DEMO-01: la base tiene más de una empresa; no parece la de demos.';
  END IF;
END
$previo$;

-- -----------------------------------------------------------------------------
-- 1. Límites, en un solo lugar
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.demo_limite(p_nombre TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE p_nombre
    WHEN 'dias'               THEN 14
    WHEN 'horas_enlace'       THEN 72  -- para abrir el correo por primera vez
    WHEN 'solicitudes_ip'     THEN 5   -- por IP, cada 24 horas
    WHEN 'solicitudes_correo' THEN 3   -- reenvíos al mismo correo, cada 24 horas
    WHEN 'solicitudes_total'  THEN 80  -- cada 24 horas; el envío gratuito admite 100 correos
    WHEN 'activas'            THEN 50
    WHEN 'trabajadores'       THEN 30  -- por empresa
    WHEN 'calculos'           THEN 50  -- por empresa, cada 24 horas
  END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Solicitudes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.demo_solicitud (
  id_solicitud     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  correo           TEXT NOT NULL UNIQUE CHECK (correo = LOWER(correo) AND LENGTH(correo) <= 254),
  nombre           TEXT NOT NULL CHECK (LENGTH(nombre) BETWEEN 3 AND 120),
  empresa          TEXT NOT NULL CHECK (LENGTH(empresa) BETWEEN 2 AND 120),
  telefono         TEXT CHECK (LENGTH(telefono) <= 30),
  estado           TEXT NOT NULL DEFAULT 'pendiente'
                     CHECK (estado IN ('pendiente', 'activa', 'terminada', 'cortada')),
  token_hash       TEXT UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  enlace_vence_en  TIMESTAMPTZ NOT NULL,
  acepto_aviso_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  creada_en        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  abierta_en       TIMESTAMPTZ,
  vence_en         TIMESTAMPTZ,
  id_demo_empresa  INTEGER,
  id_usuario       UUID,
  CHECK (estado <> 'activa' OR (vence_en IS NOT NULL AND id_demo_empresa IS NOT NULL AND id_usuario IS NOT NULL))
);
-- Para volver sin comprobar el correo. Nula en las demos pedidas antes de existir el código.
ALTER TABLE public.demo_solicitud ADD COLUMN IF NOT EXISTS codigo_hash TEXT;

-- Sin clave foránea ni columna `id_empresa` a propósito: el borrado sigue ambas, y la solicitud
-- debe quedar para que el mismo correo no pida otra demo.
COMMENT ON TABLE public.demo_solicitud IS
  'DEMO-01: quién pidió una demo. Del enlace solo guarda su huella. Se borra a los 12 meses.';

CREATE TABLE IF NOT EXISTS public.demo_intento (
  id_intento   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip_hash      TEXT NOT NULL,
  id_solicitud UUID REFERENCES public.demo_solicitud (id_solicitud) ON DELETE CASCADE,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE public.demo_intento IS
  'DEMO-01: solicitudes de las últimas 24 horas, para los límites. La IP va cifrada sin vuelta atrás.';
CREATE INDEX IF NOT EXISTS idx_demo_intento_ip ON public.demo_intento (ip_hash, creado_en);
CREATE INDEX IF NOT EXISTS idx_demo_intento_solicitud ON public.demo_intento (id_solicitud);

-- Sin políticas a propósito: desde la aplicación nadie las lee ni las cambia.
ALTER TABLE public.demo_solicitud ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_intento ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.demo_solicitud, public.demo_intento FROM PUBLIC, anon, authenticated;

-- PENDIENTE para la base propia: persona.rut es único en toda la base, así que dos clientes no
-- pueden ingresar el mismo RUT. En erp-staging no se cambia, para que siga igual a producción.

-- -----------------------------------------------------------------------------
-- 3. Solicitar
-- -----------------------------------------------------------------------------
-- La versión sin código: con las dos, una llamada de seis datos sería ambigua.
DROP FUNCTION IF EXISTS public.demo_solicitar(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.demo_solicitar(
  p_correo TEXT, p_nombre TEXT, p_empresa TEXT, p_telefono TEXT, p_ip_hash TEXT, p_token_hash TEXT,
  p_codigo TEXT DEFAULT NULL,           -- código personal de una demo nueva
  p_por_correo BOOLEAN DEFAULT FALSE    -- el enlace llega al correo: eso ya prueba de quién es
)
-- enviar: mandar el enlace · sin_envio: no corresponde (ya usó su demo o pidió muchos reenvíos)
-- reenvio: lo mismo para una demo ya abierta, que no recibe código nuevo
-- con_codigo: ya tiene una demo abierta y se vuelve a ella con demo_volver()
-- limite_ip y cupo: rechazo que sí se le explica a la persona
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_correo TEXT := LOWER(TRIM(p_correo));
  v_desde  TIMESTAMPTZ := NOW() - INTERVAL '24 hours';
  v_enlace TIMESTAMPTZ := NOW() + MAKE_INTERVAL(hours => public.demo_limite('horas_enlace'));
  v_codigo TEXT := extensions.crypt(p_codigo, extensions.gen_salt('bf'));
  v_fila   public.demo_solicitud%ROWTYPE;
BEGIN
  -- De a una: sin esto, varias a la vez pasarían el mismo límite.
  PERFORM pg_advisory_xact_lock(hashtext('DEMO-01-solicitar'));

  DELETE FROM public.demo_intento WHERE creado_en < v_desde;
  DELETE FROM public.demo_solicitud
   WHERE estado <> 'activa' AND creada_en < NOW() - INTERVAL '12 months';

  IF (SELECT COUNT(*) FROM public.demo_intento WHERE ip_hash = p_ip_hash)
     >= public.demo_limite('solicitudes_ip') THEN
    RETURN 'limite_ip';
  END IF;

  SELECT * INTO v_fila FROM public.demo_solicitud WHERE correo = v_correo FOR UPDATE;

  IF (SELECT COUNT(*) FROM public.demo_intento) >= public.demo_limite('solicitudes_total')
     OR (v_fila.estado IS DISTINCT FROM 'activa'
         AND (SELECT COUNT(*) FROM public.demo_solicitud WHERE estado = 'activa')
             >= public.demo_limite('activas')) THEN
    RETURN 'cupo';
  END IF;

  IF v_fila.id_solicitud IS NULL THEN
    INSERT INTO public.demo_solicitud (correo, nombre, empresa, telefono, token_hash, enlace_vence_en, codigo_hash)
    VALUES (v_correo, TRIM(p_nombre), TRIM(p_empresa), NULLIF(TRIM(p_telefono), ''), p_token_hash, v_enlace, v_codigo)
    RETURNING * INTO v_fila;
  ELSIF v_fila.estado = 'activa' AND v_fila.codigo_hash IS NOT NULL AND v_fila.vence_en > NOW()
        AND NOT p_por_correo THEN
    INSERT INTO public.demo_intento (ip_hash) VALUES (p_ip_hash);
    RETURN 'con_codigo';
  ELSIF v_fila.estado IN ('terminada', 'cortada')
        OR (v_fila.estado = 'activa' AND v_fila.vence_en <= NOW())
        OR (SELECT COUNT(*) FROM public.demo_intento WHERE id_solicitud = v_fila.id_solicitud)
           >= public.demo_limite('solicitudes_correo') THEN
    INSERT INTO public.demo_intento (ip_hash) VALUES (p_ip_hash);
    RETURN 'sin_envio';
  ELSE
    -- Reenvío: vale solo el último enlace. No cambia los datos ni alarga una demo ya abierta, y a
    -- esa no le pone código: lo elegiría quien solo escribió el correo.
    UPDATE public.demo_solicitud
       SET token_hash = p_token_hash, enlace_vence_en = v_enlace,
           codigo_hash = CASE WHEN estado = 'pendiente' THEN v_codigo ELSE codigo_hash END
     WHERE id_solicitud = v_fila.id_solicitud;
  END IF;

  INSERT INTO public.demo_intento (ip_hash, id_solicitud) VALUES (p_ip_hash, v_fila.id_solicitud);
  RETURN CASE WHEN v_fila.estado = 'activa' THEN 'reenvio' ELSE 'enviar' END;
END;
$$;

-- Vuelve a una demo abierta. No cambia el enlace: el original sigue sirviendo.
CREATE OR REPLACE FUNCTION public.demo_volver(p_correo TEXT, p_codigo TEXT, p_ip_hash TEXT)
-- ok · no_coincide (sin decir si falló el correo o el código) · limite_ip
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('DEMO-01-solicitar'));

  -- Los códigos errados cuentan junto con las solicitudes de la misma conexión.
  IF (SELECT COUNT(*) FROM public.demo_intento
       WHERE ip_hash = p_ip_hash AND creado_en >= NOW() - INTERVAL '24 hours')
     >= public.demo_limite('solicitudes_ip') THEN
    RETURN 'limite_ip';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.demo_solicitud s
     WHERE s.correo = LOWER(TRIM(p_correo)) AND s.estado = 'activa' AND s.vence_en > NOW()
       AND s.codigo_hash = extensions.crypt(p_codigo, s.codigo_hash)
  ) THEN
    RETURN 'ok';
  END IF;

  INSERT INTO public.demo_intento (ip_hash) VALUES (p_ip_hash);
  RETURN 'no_coincide';
END;
$$;

CREATE OR REPLACE FUNCTION public.demo_envio_fallido(p_token_hash TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.demo_intento
   WHERE id_intento = (
     SELECT MAX(i.id_intento)
       FROM public.demo_intento i
       JOIN public.demo_solicitud s USING (id_solicitud)
      WHERE s.token_hash = p_token_hash
   );
$$;

-- -----------------------------------------------------------------------------
-- 4. Empresa ficticia
-- -----------------------------------------------------------------------------
-- Desde 40.000.001: por sobre los RUT de personas ya entregados y bajo los de empresas.
CREATE SEQUENCE IF NOT EXISTS public.demo_rut_seq START 40000001 MAXVALUE 49999999;
REVOKE ALL ON SEQUENCE public.demo_rut_seq FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.demo_dv(p_rut TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE 11 - (SUM(SUBSTR(REVERSE(p_rut), n, 1)::INTEGER * (2 + (n - 1) % 6)) % 11)
           WHEN 11 THEN '0' WHEN 10 THEN 'K'
           ELSE (11 - (SUM(SUBSTR(REVERSE(p_rut), n, 1)::INTEGER * (2 + (n - 1) % 6)) % 11))::TEXT
         END
    FROM GENERATE_SERIES(1, LENGTH(p_rut)) n;
$$;

-- Parámetros por empresa (PARAM-EMP01). La demo no edita Parámetros, así que sus meses se confirman
-- solos: con gratificación, sin caja y con los valores oficiales del mes. Sin período, todos.
CREATE OR REPLACE FUNCTION public.demo_confirmar_meses(p_empresa INTEGER, p_periodo TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO public.parametros_empresa_mes AS m (
    id_empresa, periodo, uf, utm, uta, sueldo_minimo, sueldo_minimo18_65, sueldo_minimo_menor18_mayor65,
    sueldo_minimo_casa_particular, ingreso_minimo_no_remuneracional, tope_afp_uf, tope_afp, tope_ips_uf, tope_ips,
    tope_cesantia_uf, tope_cesantia, tope_apv_mensual_uf, tope_apv_mensual, tope_apv_anual_uf, tope_apv_anual,
    tope_deposito_convenido_anual_uf, tope_deposito_convenido_anual, tope_afpvoluntario, sis, sanna,
    salud_obligatoria, salud_ccaf, salud_fonasa_con_ccaf, afc_trabajador_indefinido, afc_empleador_indefinido,
    afc_empleador_plazo, trabajo_pesado_empleador, trabajo_pesado_trabajador, trabajo_menos_pesado_empleador,
    trabajo_menos_pesado_trabajador, descuentos_base_por_dia, gratificacion, imm_gratificacion,
    id_organismo_administrador_ley_16744, estado_reconciliacion_oficial, fecha_reconciliacion_oficial,
    origen_reconciliacion, observacion_reconciliacion
  )
  SELECT e.id_empresa, o.periodo, o.uf, o.utm, o.uta, o.sueldo_minimo, o.sueldo_minimo18_65,
    o.sueldo_minimo_menor18_mayor65, o.sueldo_minimo_casa_particular, o.ingreso_minimo_no_remuneracional,
    o.tope_afp_uf, o.tope_afp, o.tope_ips_uf, o.tope_ips, o.tope_cesantia_uf, o.tope_cesantia,
    o.tope_apv_mensual_uf, o.tope_apv_mensual, o.tope_apv_anual_uf, o.tope_apv_anual,
    o.tope_deposito_convenido_anual_uf, o.tope_deposito_convenido_anual, o.tope_afpvoluntario, o.sis, o.sanna,
    o.salud_obligatoria, o.salud_ccaf, o.salud_fonasa_con_ccaf, o.afc_trabajador_indefinido,
    o.afc_empleador_indefinido, o.afc_empleador_plazo,
    -- Tasas legales: 4 % y 2 %, mitad de cada parte.
    2, 2, 1, 1, FALSE, TRUE, COALESCE(o.imm_gratificacion, 4.75),
    e.id_organismo_administrador_ley_16744, 'actualizado_con_oficiales', NOW(),
    'actualizar_con_oficiales', 'Sin caja de compensación'
  FROM public.parametros_generales o
  JOIN public.empresa e ON e.id_empresa = p_empresa
  WHERE p_periodo IS NULL OR o.periodo = p_periodo
  ON CONFLICT (id_empresa, periodo) DO UPDATE SET
    uf = EXCLUDED.uf, utm = EXCLUDED.utm, uta = EXCLUDED.uta, sueldo_minimo = EXCLUDED.sueldo_minimo,
    sueldo_minimo18_65 = EXCLUDED.sueldo_minimo18_65,
    sueldo_minimo_menor18_mayor65 = EXCLUDED.sueldo_minimo_menor18_mayor65,
    sueldo_minimo_casa_particular = EXCLUDED.sueldo_minimo_casa_particular,
    ingreso_minimo_no_remuneracional = EXCLUDED.ingreso_minimo_no_remuneracional,
    tope_afp_uf = EXCLUDED.tope_afp_uf, tope_afp = EXCLUDED.tope_afp, tope_ips_uf = EXCLUDED.tope_ips_uf,
    tope_ips = EXCLUDED.tope_ips, tope_cesantia_uf = EXCLUDED.tope_cesantia_uf,
    tope_cesantia = EXCLUDED.tope_cesantia, tope_apv_mensual_uf = EXCLUDED.tope_apv_mensual_uf,
    tope_apv_mensual = EXCLUDED.tope_apv_mensual, tope_apv_anual_uf = EXCLUDED.tope_apv_anual_uf,
    tope_apv_anual = EXCLUDED.tope_apv_anual,
    tope_deposito_convenido_anual_uf = EXCLUDED.tope_deposito_convenido_anual_uf,
    tope_deposito_convenido_anual = EXCLUDED.tope_deposito_convenido_anual,
    tope_afpvoluntario = EXCLUDED.tope_afpvoluntario, sis = EXCLUDED.sis, sanna = EXCLUDED.sanna,
    salud_obligatoria = EXCLUDED.salud_obligatoria, salud_ccaf = EXCLUDED.salud_ccaf,
    salud_fonasa_con_ccaf = EXCLUDED.salud_fonasa_con_ccaf,
    afc_trabajador_indefinido = EXCLUDED.afc_trabajador_indefinido,
    afc_empleador_indefinido = EXCLUDED.afc_empleador_indefinido,
    afc_empleador_plazo = EXCLUDED.afc_empleador_plazo, imm_gratificacion = EXCLUDED.imm_gratificacion;
$$;

-- La carga mensual llega con la demo ya abierta: el mes nuevo, o corregido, se confirma igual.
CREATE OR REPLACE FUNCTION public.trg_demo_confirmar_mes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.demo_confirmar_meses(s.id_demo_empresa, NEW.periodo)
     FROM public.demo_solicitud s WHERE s.estado = 'activa' AND s.id_demo_empresa IS NOT NULL;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_zz_demo_confirmar_mes ON public.parametros_generales;
CREATE TRIGGER trg_zz_demo_confirmar_mes AFTER INSERT OR UPDATE ON public.parametros_generales
  FOR EACH ROW EXECUTE FUNCTION public.trg_demo_confirmar_mes();

-- Las demos abiertas antes de PARAM-EMP01.
SELECT public.demo_confirmar_meses(s.id_demo_empresa)
  FROM public.demo_solicitud s WHERE s.estado = 'activa' AND s.id_demo_empresa IS NOT NULL;

CREATE OR REPLACE FUNCTION public.demo_crear_empresa()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rut      TEXT := NEXTVAL('public.demo_rut_seq')::TEXT;
  v_empresa  INTEGER;
  v_sucursal INTEGER;
  v_deptos   INTEGER[] := '{}';
  v_id       INTEGER;
  v_persona  INTEGER;
  v_contrato INTEGER;
  v_inicio   DATE;
  v_clp      INTEGER := (SELECT id_moneda FROM public.moneda WHERE codigo = 'CLP');
  v_uf       INTEGER := (SELECT id_moneda FROM public.moneda WHERE codigo = 'UF');
  v_fonasa   INTEGER := (SELECT MIN(id_salud) FROM public.salud WHERE tipo::TEXT = 'FONASA');
  v_isapres  INTEGER[] := ARRAY(
    SELECT id_salud FROM public.salud
     WHERE tipo::TEXT = 'ISAPRE' AND nombre NOT ILIKE 'Sin %' ORDER BY id_salud);
  v_afps     INTEGER[] := ARRAY(SELECT id_afp FROM public.afp ORDER BY id_afp);
  v_bancos   INTEGER[] := ARRAY(SELECT id_banco FROM public.banco ORDER BY id_banco LIMIT 4);
  v_salud    INTEGER;
  t          RECORD;
BEGIN
  IF v_clp IS NULL OR v_fonasa IS NULL OR CARDINALITY(v_afps) = 0 OR CARDINALITY(v_bancos) = 0 THEN
    RAISE EXCEPTION 'DEMO-01: faltan catálogos (moneda, salud, AFP o bancos).';
  END IF;

  INSERT INTO public.empresa (rut, dv, razon_social, nombre_fantasia, giro, direccion_linea_1, comuna, ciudad,
    region, aplica_ley_16744, id_organismo_administrador_ley_16744, tasa_adicional_diferenciada, vigencia_inicio)
  VALUES (v_rut, public.demo_dv(v_rut), 'Comercial Los Aromos SpA (demo)', 'Los Aromos (demo)',
          'Venta al por menor de artículos para el hogar', 'Av. Ficticia 100', 'Santiago', 'Santiago',
          'Metropolitana', TRUE, (SELECT MIN(id_organismo_administrador_ley_16744) FROM public.organismo_administrador_ley_16744),
          0, DATE_TRUNC('year', CURRENT_DATE))
  RETURNING id_empresa INTO v_empresa;

  INSERT INTO public.empresa_config_documento (id_empresa) VALUES (v_empresa);
  PERFORM public.demo_confirmar_meses(v_empresa);

  INSERT INTO public.sucursal (id_empresa, codigo, nombre, direccion)
  VALUES (v_empresa, 'MAT', 'Casa Matriz', 'Av. Ficticia 100')
  RETURNING id_sucursal INTO v_sucursal;

  FOR t IN SELECT * FROM (VALUES ('ADM', 'Administración'), ('VEN', 'Ventas'), ('BOD', 'Bodega')) d (codigo, nombre)
  LOOP
    INSERT INTO public.departamento_empresa (id_empresa, id_sucursal, codigo, nombre)
    VALUES (v_empresa, v_sucursal, t.codigo, t.nombre)
    RETURNING id_departamento_empresa INTO v_id;
    v_deptos := v_deptos || v_id;
  END LOOP;

  -- Desde dónde se paga: sin ella, Pagos parte pidiendo una cuenta.
  INSERT INTO public.pago_cuenta_empresa (id_empresa, id_banco, id_tipo_cuenta_bancaria, numero)
  VALUES (v_empresa, v_bancos[1],
          (SELECT id_tipo_cuenta_bancaria FROM public.tipo_cuenta_bancaria WHERE nombre ILIKE '%corriente%' LIMIT 1),
          '000' || v_rut);

  -- La plantilla mensual de scripts/sql/crear-empresa.sql. Los anticipos parten desactivados.
  INSERT INTO public.nomina_plantilla_ciclo (
    id_empresa, codigo, nombre, tipo, naturaleza, configuracion,
    regla_fecha_pago, politica_fin_semana, descripcion, activo, version
  ) VALUES (
    v_empresa, 'MES', 'Mes calendario', 'mensual', 'liquidacion_legal', '{"rango": "mes_calendario"}',
    '{"tipo": "ultimo_dia_habil"}', 'adelantar',
    'Mes calendario, pago en último día hábil con adelanto a viernes si cae en fin de semana.', TRUE, 1);

  -- Los parámetros oficiales y los conceptos son comunes a toda la base: solo se miran. El asistente envía las
  -- preguntas a un proveedor externo, y los datos de la empresa son de la demo.
  INSERT INTO public.perfil_acceso (id_empresa, nombre, descripcion, rol_base, permisos)
  VALUES (v_empresa, 'Demo', 'Prueba del sistema con datos ficticios.', 'admin_remuneraciones',
    '{"parametros": {"ver": true, "editar": false}, "conceptos": {"ver": true, "editar": false},
      "empresas": {"ver": true, "editar": false}, "asistente": {"ver": false, "editar": false}}');

  -- Personas inventadas. `antiguedad` en meses; `plan_uf` nulo es Fonasa.
  FOR t IN
    SELECT * FROM (VALUES
      (1,  'Antonia',   'Rivas',     'Lagos',    'F', DATE '1988-03-12', 'Jefa de administración',  1, 1850000, 62, 4.35),
      (2,  'Benjamín',  'Soto',      'Araya',    'M', DATE '1991-08-04', 'Analista contable',       1, 1180000, 40, NULL),
      (3,  'Carla',     'Muñoz',     'Vera',     'F', DATE '1995-11-21', 'Asistente administrativa', 1, 720000, 27, NULL),
      (4,  'Diego',     'Fuentes',   'Leiva',    'M', DATE '1984-01-15', 'Jefe de ventas',          2, 1620000, 75, 3.90),
      (5,  'Elisa',     'Contreras', 'Pino',     'F', DATE '1993-06-30', 'Vendedora',               2, 640000,  31, NULL),
      (6,  'Felipe',    'Navarro',   'Olivares', 'M', DATE '1998-09-09', 'Vendedor',                2, 640000,  14, NULL),
      (7,  'Gabriela',  'Tapia',     'Reyes',    'F', DATE '1990-04-17', 'Vendedora',               2, 680000,  48, NULL),
      (8,  'Hernán',    'Vidal',     'Castro',   'M', DATE '1979-12-02', 'Encargado de bodega',     3, 980000,  96, NULL),
      (9,  'Isidora',   'Morales',   'Bravo',    'F', DATE '1996-07-25', 'Operaria de bodega',      3, 620000,  19, NULL),
      (10, 'Joaquín',   'Herrera',   'Salas',    'M', DATE '2000-10-08', 'Operario de bodega',      3, 620000,  8,  NULL),
      (11, 'Karina',    'Espinoza',  'Duarte',   'F', DATE '1987-02-19', 'Encargada de compras',    1, 1250000, 55, 3.10),
      (12, 'Lucas',     'Peña',      'Godoy',    'M', DATE '1994-05-27', 'Repartidor',              3, 660000,  22, NULL)
    ) d (n, nombres, paterno, materno, sexo, nacimiento, cargo, depto, sueldo, antiguedad, plan_uf)
  LOOP
    v_rut := NEXTVAL('public.demo_rut_seq')::TEXT;
    v_inicio := (DATE_TRUNC('month', CURRENT_DATE) - MAKE_INTERVAL(months => t.antiguedad))::DATE;

    INSERT INTO public.persona (
      rut, dv, nombres, apellido_paterno, apellido_materno, fecha_nacimiento, sexo, estado_civil,
      email, telefono, id_pais, id_comuna, direccion, numero_direccion, estado, estado_ficha,
      apto_para_remuneraciones, fecha_activacion, id_empresa_registro
    ) VALUES (
      v_rut, public.demo_dv(v_rut), t.nombres, t.paterno, t.materno, t.nacimiento, t.sexo, 'SOLTERO',
      'trabajador' || t.n || '@demo.invalid', '56900000000',
      (SELECT id_pais FROM public.pais WHERE nombre ILIKE '%chile%' ORDER BY id_pais LIMIT 1),
      (SELECT MIN(id_comuna) FROM public.comuna WHERE nombre = 'Santiago'),
      'Calle Ficticia', (100 + t.n)::TEXT, 'ACTIVO', 'VALIDO', TRUE, v_inicio, v_empresa
    ) RETURNING id_persona INTO v_persona;

    INSERT INTO public.contrato (
      id_persona, id_empresa, id_sucursal, id_departamento_empresa, id_tipo_trabajador, id_tipo_jornada,
      relacion_laboral, codigo_tipo_contrato, fecha_inicio, fecha_contrato, cargo, estado, seguro_cesantia
    ) VALUES (
      v_persona, v_empresa, v_sucursal, v_deptos[t.depto],
      (SELECT id_tipo_trabajador FROM public.tipo_trabajador WHERE UPPER(nombre) = 'DEPENDIENTE'),
      (SELECT id_tipo_jornada FROM public.tipo_jornada WHERE UPPER(nombre) = 'COMPLETA'),
      'CONTRATO', 'INDEFINIDO', v_inicio, v_inicio, t.cargo, 'ACTIVO', TRUE
    ) RETURNING id_contrato INTO v_contrato;

    -- Saldo de partida de este año; quien entró después parte de cero en su ingreso.
    INSERT INTO public.vacacion_contrato (id_contrato, id_empresa, saldo_inicial_fecha, saldo_inicial_dias)
    VALUES (v_contrato, v_empresa, GREATEST(v_inicio, DATE_TRUNC('year', CURRENT_DATE)::DATE),
            CASE WHEN v_inicio >= DATE_TRUNC('year', CURRENT_DATE)::DATE THEN 0
                 ELSE LEAST(FLOOR(1.25 * t.antiguedad), 2 + 2 * (t.n % 6)) END);

    INSERT INTO public.contrato_centro_costo (id_contrato, id_centro_costo, porcentaje)
    SELECT v_contrato, MIN(c.id_centro_costo), 100 FROM public.centro_costo c
    HAVING MIN(c.id_centro_costo) IS NOT NULL;

    INSERT INTO public.remuneracion (
      id_contrato, id_moneda, sueldo_base, horas_semanales, dias_semanales, tipo_gratificacion,
      tiempo_colacion_minutos, distribucion_jornada, vigencia_inicio
    ) VALUES (v_contrato, v_clp, t.sueldo, 42, 5, 'LEGAL_ART_50', 60, 'Lunes a viernes', v_inicio);

    INSERT INTO public.prevision (id_contrato, tipo_prevision, id_regimen_previsional, id_afp, vigencia_inicio)
    VALUES (v_contrato, 'AFP',
            (SELECT id_regimen FROM public.regimen_previsional WHERE nombre ILIKE '%AFP%' ORDER BY id_regimen LIMIT 1),
            v_afps[1 + t.n % CARDINALITY(v_afps)], v_inicio);

    -- Sin isapres cargadas, todos en Fonasa.
    v_salud := CASE WHEN t.plan_uf IS NOT NULL AND CARDINALITY(v_isapres) > 0
                    THEN v_isapres[1 + t.n % CARDINALITY(v_isapres)] END;
    INSERT INTO public.salud_trabajador (id_contrato, id_salud, id_moneda_plan, valor_plan, plan_salud, vigencia_inicio)
    VALUES (v_contrato, COALESCE(v_salud, v_fonasa),
            CASE WHEN v_salud IS NULL THEN v_clp ELSE v_uf END,
            CASE WHEN v_salud IS NULL THEN 0 ELSE t.plan_uf END,
            CASE WHEN v_salud IS NULL THEN NULL ELSE 'Plan ficticio' END, v_inicio);

    INSERT INTO public.cuenta_bancaria (
      id_persona, id_banco, id_tipo_cuenta_bancaria, numero_cuenta, titular_nombre, titular_rut, vigencia_inicio
    ) VALUES (
      v_persona, v_bancos[1 + t.n % CARDINALITY(v_bancos)],
      (SELECT id_tipo_cuenta_bancaria FROM public.tipo_cuenta_bancaria WHERE nombre ILIKE '%corriente%' LIMIT 1),
      '000' || v_rut, t.nombres || ' ' || t.paterno, v_rut || '-' || public.demo_dv(v_rut), v_inicio);
  END LOOP;

  RETURN v_empresa;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Abrir el enlace
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.demo_abrir(p_token_hash TEXT)
-- estado: ok · no_valido · vencida · cupo
RETURNS TABLE (estado TEXT, correo TEXT, vence_en TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_fila    public.demo_solicitud%ROWTYPE;
  v_empresa INTEGER;
  v_usuario UUID := gen_random_uuid();
  v_vence   TIMESTAMPTZ := NOW() + MAKE_INTERVAL(days => public.demo_limite('dias'));
BEGIN
  -- Dos clics o dos pestañas no crean dos empresas, y el cupo se cuenta de a una.
  PERFORM pg_advisory_xact_lock(hashtext('DEMO-01-abrir'));

  SELECT * INTO v_fila FROM public.demo_solicitud s WHERE s.token_hash = p_token_hash FOR UPDATE;

  IF v_fila.id_solicitud IS NULL THEN
    RETURN QUERY SELECT 'no_valido'::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  -- Ya abierta: el mismo enlace sirve para volver hasta que venza.
  IF v_fila.estado = 'activa' AND v_fila.vence_en > NOW() THEN
    RETURN QUERY SELECT 'ok'::TEXT, v_fila.correo, v_fila.vence_en;
    RETURN;
  END IF;

  IF v_fila.estado <> 'pendiente' OR v_fila.enlace_vence_en <= NOW() THEN
    RETURN QUERY SELECT 'vencida'::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF (SELECT COUNT(*) FROM public.demo_solicitud s WHERE s.estado = 'activa') >= public.demo_limite('activas') THEN
    RETURN QUERY SELECT 'cupo'::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  v_empresa := public.demo_crear_empresa();

  -- Clave aleatoria que nadie conoce: se entra solo con el enlace. Empresa, rol y perfil van en
  -- app_metadata (SEC-07). Los token van en '' porque Auth no admite null.
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', v_usuario, 'authenticated', 'authenticated', v_fila.correo,
    extensions.crypt(ENCODE(extensions.gen_random_bytes(32), 'hex'), extensions.gen_salt('bf')), NOW(),
    JSONB_BUILD_OBJECT(
      'provider', 'email', 'providers', JSONB_BUILD_ARRAY('email'),
      'id_empresa', v_empresa, 'role', 'admin_remuneraciones',
      'id_perfil', (SELECT p.id_perfil FROM public.perfil_acceso p WHERE p.id_empresa = v_empresa),
      'demo_vence', v_vence),
    JSONB_BUILD_OBJECT('full_name', v_fila.nombre),
    NOW(), NOW(), '', '', '', ''
  );
  INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  VALUES (v_usuario::TEXT, v_usuario,
          JSONB_BUILD_OBJECT('sub', v_usuario::TEXT, 'email', v_fila.correo, 'email_verified', TRUE),
          'email', NOW(), NOW());

  UPDATE public.demo_solicitud s
     SET estado = 'activa', abierta_en = NOW(), vence_en = v_vence,
         id_demo_empresa = v_empresa, id_usuario = v_usuario
   WHERE s.id_solicitud = v_fila.id_solicitud;

  RETURN QUERY SELECT 'ok'::TEXT, v_fila.correo, v_vence;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Límites de uso dentro de la demo
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_demo_limite_trabajadores()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Solo las empresas de demo: las demás de la base no tienen este límite.
  IF NOT EXISTS (SELECT 1 FROM public.demo_solicitud s WHERE s.id_demo_empresa = NEW.id_empresa_registro) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('DEMO-01-trabajadores'), NEW.id_empresa_registro);
  IF (SELECT COUNT(*) FROM public.persona p WHERE p.id_empresa_registro = NEW.id_empresa_registro)
     >= public.demo_limite('trabajadores') THEN
    RAISE EXCEPTION 'La demo admite hasta % trabajadores.', public.demo_limite('trabajadores')
      USING ERRCODE = 'P0001', HINT = 'DEMO_LIMITE_TRABAJADORES';
  END IF;
  RETURN NEW;
END;
$$;

-- «zz»: después de trg_persona_empresa_registro, que fija la empresa desde el token.
DROP TRIGGER IF EXISTS trg_zz_demo_limite ON public.persona;
CREATE TRIGGER trg_zz_demo_limite BEFORE INSERT ON public.persona
  FOR EACH ROW EXECUTE FUNCTION public.trg_demo_limite_trabajadores();

CREATE OR REPLACE FUNCTION public.trg_demo_limite_calculos()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.demo_solicitud s WHERE s.id_demo_empresa = NEW.id_empresa) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('DEMO-01-calculos'), NEW.id_empresa);
  IF (SELECT COUNT(*) FROM public.nomina_calculo_periodo c
       WHERE c.id_empresa = NEW.id_empresa AND c.created_at > NOW() - INTERVAL '24 hours')
     >= public.demo_limite('calculos') THEN
    RAISE EXCEPTION 'La demo admite hasta % cálculos al día.', public.demo_limite('calculos')
      USING ERRCODE = 'P0001', HINT = 'DEMO_LIMITE_CALCULOS';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_zz_demo_limite ON public.nomina_calculo_periodo;
CREATE TRIGGER trg_zz_demo_limite BEFORE INSERT ON public.nomina_calculo_periodo
  FOR EACH ROW EXECUTE FUNCTION public.trg_demo_limite_calculos();

-- -----------------------------------------------------------------------------
-- 7. Borrado
-- -----------------------------------------------------------------------------
-- Reúne todas las filas de la empresa siguiendo las claves foráneas del catálogo, así una tabla
-- nueva queda cubierta sin tocar esta función. Las deja en la tabla temporal demo_fila.
CREATE OR REPLACE FUNCTION public.demo_reunir_filas(p_empresa INTEGER)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_nuevas  BIGINT;
  v_vuelta  BIGINT;
  r         RECORD;
BEGIN
  DROP TABLE IF EXISTS pg_temp.demo_fila;
  CREATE TEMP TABLE demo_fila (tabla OID, fila TID, PRIMARY KEY (tabla, fila)) ON COMMIT DROP;

  -- Punto de partida: toda tabla con la empresa en una columna, tenga o no clave foránea.
  FOR r IN
    SELECT c.oid, a.attname
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND NOT a.attisdropped
     WHERE c.relnamespace = 'public'::REGNAMESPACE AND c.relkind = 'r'
       AND a.attname IN ('id_empresa', 'id_empresa_registro')
  LOOP
    EXECUTE FORMAT('INSERT INTO pg_temp.demo_fila SELECT %s, ctid FROM %s WHERE %I = $1 ON CONFLICT DO NOTHING',
                   r.oid, r.oid::REGCLASS, r.attname) USING p_empresa;
  END LOOP;

  LOOP
    v_vuelta := 0;
    FOR r IN
      SELECT k.conrelid, k.confrelid, h.attname AS columna, p.attname AS clave
        FROM pg_catalog.pg_constraint k
        JOIN pg_catalog.pg_attribute h ON h.attrelid = k.conrelid AND h.attnum = k.conkey[1]
        JOIN pg_catalog.pg_attribute p ON p.attrelid = k.confrelid AND p.attnum = k.confkey[1]
       WHERE k.contype = 'f' AND k.connamespace = 'public'::REGNAMESPACE
         AND EXISTS (SELECT 1 FROM pg_temp.demo_fila f WHERE f.tabla = k.confrelid)
    LOOP
      EXECUTE FORMAT(
        'INSERT INTO pg_temp.demo_fila
         SELECT %s, h.ctid FROM %s h
          WHERE h.%I IN (SELECT p.%I FROM %s p
                          WHERE p.ctid = ANY (ARRAY(SELECT f.fila FROM pg_temp.demo_fila f WHERE f.tabla = %s)))
         ON CONFLICT DO NOTHING',
        r.conrelid, r.conrelid::REGCLASS, r.columna, r.clave, r.confrelid::REGCLASS, r.confrelid);
      GET DIAGNOSTICS v_nuevas = ROW_COUNT;
      v_vuelta := v_vuelta + v_nuevas;
    END LOOP;
    EXIT WHEN v_vuelta = 0;
  END LOOP;
END;
$$;

-- Los archivos no se pueden borrar desde SQL (Storage lo impide): quedan anotados y los borra la
-- Edge Function `demo` en su siguiente llamada. Mientras tanto nadie los ve: ya no tienen registro.
CREATE TABLE IF NOT EXISTS public.demo_archivo_pendiente (
  ruta        TEXT PRIMARY KEY,
  anotado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.demo_archivo_pendiente ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.demo_archivo_pendiente FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.demo_archivos_por_borrar()
RETURNS TABLE (ruta TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT a.ruta FROM public.demo_archivo_pendiente a ORDER BY a.anotado_en LIMIT 100;
$$;

-- Se quita de la lista solo lo que Storage ya no tiene.
CREATE OR REPLACE FUNCTION public.demo_archivos_revisar(p_rutas TEXT[])
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.demo_archivo_pendiente a
   WHERE a.ruta = ANY (p_rutas)
     AND NOT EXISTS (SELECT 1 FROM storage.objects o
                      WHERE o.bucket_id = 'documentos-trabajador' AND o.name = a.ruta);
$$;

CREATE OR REPLACE FUNCTION public.demo_borrar(p_solicitud UUID, p_estado TEXT DEFAULT 'terminada')
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_fila public.demo_solicitud%ROWTYPE;
  r      RECORD;
BEGIN
  IF p_estado NOT IN ('terminada', 'cortada') THEN
    RAISE EXCEPTION 'DEMO-01: estado de término no válido.';
  END IF;

  -- La empresa sale solo de la solicitud: nunca se borra una que no nació como demo.
  SELECT * INTO v_fila FROM public.demo_solicitud
   WHERE id_solicitud = p_solicitud AND estado = 'activa' FOR UPDATE;
  IF v_fila.id_solicitud IS NULL THEN
    RETURN;
  END IF;

  -- Sin usuario no hay acceso: desde aquí nadie escribe en la empresa.
  DELETE FROM auth.users WHERE id = v_fila.id_usuario;

  -- La ruta parte con la empresa: <id_empresa>/<id_persona>/<archivo>.
  INSERT INTO public.demo_archivo_pendiente (ruta)
  SELECT o.name FROM storage.objects o
   WHERE o.bucket_id = 'documentos-trabajador'
     AND SPLIT_PART(o.name, '/', 1) = v_fila.id_demo_empresa::TEXT
  ON CONFLICT DO NOTHING;

  PERFORM public.demo_reunir_filas(v_fila.id_demo_empresa);

  -- Una liquidación emitida o una nómina cerrada no se pueden borrar: lo impiden sus reglas. Se
  -- suspenden solo aquí y solo en esta transacción; las filas reunidas ya incluyen las dependientes.
  SET LOCAL session_replication_role = replica;
  FOR r IN SELECT DISTINCT tabla FROM pg_temp.demo_fila LOOP
    EXECUTE FORMAT(
      'DELETE FROM %s WHERE ctid = ANY (ARRAY(SELECT f.fila FROM pg_temp.demo_fila f WHERE f.tabla = %s))',
      r.tabla::REGCLASS, r.tabla);
  END LOOP;
  SET LOCAL session_replication_role = origin;

  UPDATE public.demo_solicitud
     SET estado = p_estado, token_hash = NULL, id_demo_empresa = NULL, id_usuario = NULL
   WHERE id_solicitud = p_solicitud;
END;
$$;

CREATE OR REPLACE FUNCTION public.demo_borrar_vencidas()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total INTEGER := 0;
  r       RECORD;
BEGIN
  FOR r IN SELECT id_solicitud FROM public.demo_solicitud WHERE estado = 'activa' AND vence_en <= NOW()
  LOOP
    PERFORM public.demo_borrar(r.id_solicitud);
    v_total := v_total + 1;
  END LOOP;
  RETURN v_total;
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. Permisos: solo la Edge Function
-- -----------------------------------------------------------------------------
DO $permisos$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT p.oid::REGPROCEDURE AS firma FROM pg_proc p
     WHERE p.pronamespace = 'public'::REGNAMESPACE AND (p.proname LIKE 'demo\_%' OR p.proname LIKE 'trg\_demo\_%')
  LOOP
    EXECUTE FORMAT('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r.firma);
  END LOOP;
END
$permisos$;

GRANT EXECUTE ON FUNCTION
  public.demo_solicitar(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN),
  public.demo_volver(TEXT, TEXT, TEXT),
  public.demo_envio_fallido(TEXT),
  public.demo_abrir(TEXT),
  public.demo_borrar_vencidas(),
  public.demo_archivos_por_borrar(),
  public.demo_archivos_revisar(TEXT[])
TO service_role;

-- -----------------------------------------------------------------------------
-- 9. Cada hora se borran las vencidas
-- -----------------------------------------------------------------------------
DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('demo-borrar-vencidas', '17 * * * *', 'SELECT public.demo_borrar_vencidas()');
  END IF;
END
$cron$;

COMMIT;
