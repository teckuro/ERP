/**
 * Migraciones del release y reglas para aplicarlas en orden. Sin conexión ni variables de entorno:
 * lo usan `apply-release-bd.mjs` y su prueba.
 */

/** ¿Existe la función con ese texto (o sin él) en su cuerpo? */
const cuerpo = (nombre, texto, contiene = true) => `EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = '${nombre}'
     AND POSITION('${texto}' IN p.prosrc) ${contiene ? '>' : '='} 0)`;
const funcion = (nombre) => `EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = '${nombre}')`;
const tabla = (nombre) => `TO_REGCLASS('public.${nombre}') IS NOT NULL`;
const trigger = (nombre) =>
  `EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = '${nombre}' AND NOT tgisinternal)`;

/**
 * En orden de aplicación. `presente` es una expresión SQL que dice si su cambio ya está en la base;
 * tiene que seguir siendo verdadera después de aplicar las siguientes.
 */
export const MIGRACIONES = [
  { version: '20261225120000', nombre: 'vac01_vacaciones', presente: tabla('vacacion_solicitud') },
  { version: '20261226120000', nombre: 'fin01_finiquitos', presente: tabla('finiquito_contrato') },
  {
    version: '20261226130000',
    nombre: 'fin02_liquidaciones_del_contrato',
    presente: funcion('liquidacion_contrato'),
  },
  {
    version: '20261226140000',
    nombre: 'liq01_rectificacion_y_reapertura',
    presente: trigger('trg_reapertura_proteger'),
  },
  {
    version: '20261226150000',
    nombre: 'calc_srv04_dotacion_editable',
    presente: cuerpo('trg_nomina_periodo_calculo_solo_servidor', 'NEW.total_trabajadores', false),
  },
  { version: '20261227120000', nombre: 'pag01_pagos', presente: tabla('pago_archivo') },
  {
    version: '20261228120000',
    nombre: 'cer01_certificados_recordatorios',
    presente: tabla('certificado_trabajador'),
  },
  {
    version: '20261229120000',
    nombre: 'hist01_historial_cambios',
    presente: tabla('historial_cambio'),
  },
  {
    version: '20261229130000',
    nombre: 'pag02_cuenta_origen_archivo',
    presente: funcion('pago_archivo_origen'),
  },
  {
    version: '20261229140000',
    nombre: 'fin03_sueldo_ya_pagado',
    presente: trigger('trg_finiquito_sueldo_pagado'),
  },
  {
    version: '20261230120000',
    nombre: 'emp03_lista_empleados',
    presente: funcion('listar_empleados'),
  },
  {
    version: '20261230121000',
    nombre: 'nom_par01_nomina_nace_en_borrador',
    presente: cuerpo('confirmar_creacion_nomina', "''dotacion_generada''", false),
  },
  {
    version: '20261230130000',
    nombre: 'calc_atom01_guardar_calculo_en_un_paso',
    presente: cuerpo('guardar_nomina_calculo_snapshot', 'transicionar_nomina_periodo'),
  },
  {
    version: '20261231120000',
    nombre: 'salud01_plan_isapre_con_decimales',
    presente: `(SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'salud_trabajador'
        AND column_name IN ('valor_plan', 'adicional_auge_ges') AND numeric_scale = 4) = 2`,
  },
  {
    version: '20261231150000',
    nombre: 'liq02_centro_costo_y_fecha_pago',
    presente: trigger('trg_nomina_liquidacion_trabajador_fecha_pago'),
  },
  {
    version: '20261231160000',
    nombre: 'hist02_historial_parametros_oficiales',
    presente: trigger('trg_historial_oficial_registrar'),
  },
  {
    version: '20270101120000',
    nombre: 'rect01_rectificar_aportes_y_a_la_baja',
    presente: `${cuerpo('generar_liquidaciones_nomina', 'where cc.id_calculo_trabajador = t.id_calculo_trabajador')}
      AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_nomina_calc_periodo_totales'
        AND POSITION('total_haberes' IN pg_get_constraintdef(oid)) = 0)`,
  },
  {
    version: '20270102120000',
    nombre: 'ant01_descontar_anticipos',
    presente: trigger('trg_nomina_anticipos_proteger'),
  },
  {
    version: '20270103120000',
    nombre: 'nom_neg01_liquido_negativo',
    presente: trigger('trg_nomina_liquido_negativo'),
  },
  {
    version: '20270103130000',
    nombre: 'nom_apv01_trabajo_pesado_y_regimen_apv',
    presente: `(SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (table_name, column_name) IN
          (('contrato', 'tipo_trabajo_pesado'), ('apv', 'regimen_tributario'))) = 2`,
  },
  {
    version: '20270104120000',
    nombre: 'emp04_motivo_sin_prevision',
    presente: cuerpo('empleados_evaluados', 'TECNICO_EXTRANJERO_EXENTO'),
  },
  {
    version: '20270105120000',
    nombre: 'doc01_documentos_trabajador',
    presente: tabla('documento_trabajador'),
  },
  {
    version: '20270106120000',
    nombre: 'emp02_empresas_solo_del_dueno',
    presente: cuerpo('sec_permiso_modulo', 'dueno_erp'),
  },
  {
    version: '20270107120000',
    nombre: 'nom_mov01_paso_movimientos_con_registrados',
    presente: cuerpo('listar_movimientos_trabajadores_nomina', 'novedad_remuneracion_periodo'),
  },
  {
    version: '20270107130000',
    nombre: 'mov_per01_mes_sin_abrir',
    presente: trigger('trg_novedad_abrir_periodo'),
  },
  {
    version: '20270108120000',
    nombre: 'con01_contratos',
    presente: tabla('contrato_documento'),
  },
  {
    version: '20270108130000',
    nombre: 'con02_contratos_correcciones',
    presente: cuerpo('contrato_documento_armar', 'excluido_limite_jornada, FALSE'),
  },
  {
    version: '20270108140000',
    nombre: 'con03_anexos',
    presente: tabla('contrato_anexo'),
  },
  {
    version: '20270109120000',
    nombre: 'con04_listas_sin_punto_y_coma',
    presente: funcion('contrato_lista_con_puntos'),
  },
  {
    version: '20270109130000',
    nombre: 'txt01_mensajes_sin_punto_y_coma',
    presente: cuerpo('finiquito_pagar', 'Revísela. Si no corresponde'),
  },
  {
    version: '20270109140000',
    nombre: 'con05_historial_de_clausulas',
    presente: funcion('contrato_plantilla_historial'),
  },
  {
    version: '20270110120000',
    nombre: 'uso01_preguntas_empresa',
    presente: tabla('empresa_uso'),
  },
  {
    version: '20270110130000',
    nombre: 'param_emp01_parametros_por_empresa',
    presente: tabla('parametros_empresa_mes'),
  },
  {
    version: '20270111120000',
    nombre: 'plan01_plan_de_la_empresa',
    presente: funcion('plan_empresa_incluye'),
  },
  {
    version: '20270112120000',
    nombre: 'uso02_preguntas_en_la_demo',
    presente: cuerpo('empresa_uso_guardar', 'demo_vence'),
  },
  {
    version: '20270113120000',
    nombre: 'prev01_cargas_e_indefinido',
    presente: `(SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (table_name, column_name) IN
          (('persona', 'cargas_maternales'), ('persona', 'cargas_invalidas'),
           ('contrato', 'indefinido_desde'))) = 3`,
  },
];

export const archivoDe = ({ version, nombre }) => `${version}_${nombre}.sql`;

/** Una fila por migración: `versión|registrada|presente`. No escribe. */
export function sqlEstado(migraciones = MIGRACIONES) {
  const filas = migraciones.map(
    ({ version, presente }) =>
      `SELECT '${version}', EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations
        WHERE version = '${version}')::INT, (${presente})::INT`,
  );
  return `${filas.join('\nUNION ALL\n')}\nORDER BY 1;`;
}

/**
 * Qué hacer con una migración.
 * - `lista`: registrada y presente.
 * - `registrar`: se aplicó a mano (SQL Editor). No se repite: podría pisar una posterior.
 * - `aplicar`: falta.
 * - `revisar`: dice que está aplicada, pero su cambio no está. No se adivina.
 */
export function decidirPaso({ registrada, presente }) {
  if (registrada) return presente ? 'lista' : 'revisar';
  return presente ? 'registrar' : 'aplicar';
}

export const sqlRegistrar = (version) =>
  `INSERT INTO supabase_migrations.schema_migrations (version) VALUES ('${version}')
  ON CONFLICT (version) DO NOTHING;`;

/**
 * La migración con su comprobación y su registro dentro de la misma transacción: si algo falla,
 * no queda aplicada ni registrada.
 */
export function sqlAplicar({ version, nombre, presente }, contenido) {
  const sql = contenido.replace(/\r\n/g, '\n');
  const cierres = [...sql.matchAll(/^COMMIT;$/gim)];
  const inicios = [...sql.matchAll(/^BEGIN;$/gim)];
  if (cierres.length !== 1 || inicios.length !== 1) {
    throw new Error(`${nombre}: se esperaba un solo BEGIN; y un solo COMMIT;`);
  }
  const corte = cierres[0].index;
  return `${sql.slice(0, corte)}DO $release$
BEGIN
  IF NOT (${presente}) THEN
    RAISE EXCEPTION 'La comprobación de ${nombre} no pasó.';
  END IF;
END;
$release$;
${sqlRegistrar(version)}
${sql.slice(corte)}`;
}

/** Id del proyecto de Supabase de una URL `https://<id>.supabase.co`; `null` si no lo es. */
export function proyectoDeUrl(url) {
  return /^https:\/\/([a-z0-9]{20})\.supabase\.(co|com)\/?$/.exec((url ?? '').trim())?.[1] ?? null;
}

/** Id del proyecto de una conexión SQL. Directa: `db.<id>.`; pooler: usuario `postgres.<id>`. */
export function proyectoDeConexion(dbUrl) {
  try {
    const { hostname, username } = new URL((dbUrl ?? '').trim());
    return (
      /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(hostname)?.[1] ??
      /^postgres\.([a-z0-9]{20})$/.exec(decodeURIComponent(username))?.[1] ??
      null
    );
  } catch {
    return null;
  }
}

/**
 * Proyecto de producción según `.env`, comprobado contra `.env.staging`. Manda SUPABASE_DB_URL, la
 * misma variable de los demás `apply-*`; SUPABASE_URL es opcional, pero si está tiene que calzar.
 *
 * @param {Record<string, string>} env contenido de `.env`
 * @param {Record<string, string>} staging contenido de `.env.staging`
 * @returns {{ proyecto: string, dbUrl: string }}
 */
export function resolverProduccion(env, staging) {
  const dbUrl = (env.SUPABASE_DB_URL ?? '').trim();
  if (!dbUrl) throw new Error('defina SUPABASE_DB_URL en .env');
  const proyecto = proyectoDeConexion(dbUrl);
  if (!proyecto) throw new Error('SUPABASE_DB_URL de .env no es una conexión de Supabase.');
  const deUrl = proyectoDeUrl(env.SUPABASE_URL);
  if (deUrl && deUrl !== proyecto) {
    throw new Error('SUPABASE_DB_URL y SUPABASE_URL de .env son de proyectos distintos.');
  }
  const deStaging = [
    proyectoDeUrl(staging.STAGING_SUPABASE_URL),
    proyectoDeConexion(staging.STAGING_DB_URL),
  ];
  if (deStaging.includes(proyecto)) throw new Error('.env apunta a staging, no a producción.');
  return { proyecto, dbUrl };
}
