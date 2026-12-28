/** Mensaje RRHH para errores de red/Supabase sin exponer JSON crudo. */
export function mensajeErrorSupabaseParaUsuario(error: unknown, contexto = 'la operación'): string {
  const contextoLimpio = contexto.replace(/\.\s*$/, '').trim() || 'la operación';
  return (
    mensajeErrorSupabaseConocido(error, contextoLimpio) ??
    `No se pudo ${contextoLimpio}. Intente de nuevo o contacte a soporte.`
  );
}

/** Mensaje RRHH si el error es un caso reconocido (RLS, sesión, red, entorno…); `null` si no. */
export function mensajeErrorSupabaseConocido(error: unknown, contexto = 'la operación'): string | null {
  const texto = extraerTextoError(error);
  const contextoLimpio = contexto.replace(/\.\s*$/, '').trim() || 'la operación';

  const calculoVerificado = mensajeCalculoVerificado(error);
  if (calculoVerificado) return calculoVerificado;

  if (/no api key found|apikey.*not found/i.test(texto)) {
    return (
      'No se pudo conectar con el servidor. Revise que public/app-config.json tenga la clave ' +
      'anon completa del proyecto Supabase (Dashboard → Settings → API → anon public).'
    );
  }

  if (/supabase no esta configurado|app-config\.json/i.test(texto)) {
    return (
      'Falta la configuración del servidor. Copie public/app-config.example.json a ' +
      'public/app-config.json y complete supabaseUrl y supabaseAnonKey.'
    );
  }

  if (/clave anon|anon key/i.test(texto)) {
    return texto;
  }

  if (/could not find the table|42P01|PGRST205/i.test(texto)) {
    return `El entorno aún no tiene desplegadas las tablas necesarias para ${contextoLimpio}. Ejecute las migraciones en Supabase.`;
  }

  if (/could not find the function|PGRST202/i.test(texto)) {
    return `El entorno aún no tiene desplegados los servicios necesarios para ${contextoLimpio}.`;
  }

  if (/column .* does not exist|42703/i.test(texto)) {
    return 'El entorno de base de datos está desactualizado. Contacte al administrador para aplicar las migraciones pendientes.';
  }

  if (/no tiene plantilla mensual mes activa|no existe plantilla mensual mes activa/i.test(texto)) {
    return (
      'Falta la configuración base para crear nóminas mensuales en esta empresa. ' +
      'Contacte al administrador del sistema.'
    );
  }

  if (/CONCEPTO_SISTEMA_PROTEGIDO/.test(texto)) {
    return 'Es un concepto de sistema: su definición no se puede modificar ni eliminar.';
  }

  if (/sin empresa activa en la sesi[oó]n/i.test(texto)) {
    return 'Su sesión no tiene empresa asignada. Cierre sesión, vuelva a entrar o contacte al administrador.';
  }

  if (/solo consulta|no puedes modificar n[oó]minas/i.test(texto)) {
    return 'Su perfil es de solo consulta. No puede modificar nóminas.';
  }

  // RLS / permisos de escritura (SEC-08): el rol de consulta llega hasta la base y se rechaza.
  if (/row-level security|violates row level security|42501|permission denied|sin permiso para modificar/i.test(texto)) {
    return 'Su perfil es de solo consulta: puede revisar la información, pero no guardar cambios.';
  }

  if (/el universo cambi[oó] desde la vista previa/i.test(texto)) {
    return 'Los datos cambiaron mientras confirmaba. Cierre el modal, vuelva a abrirlo e intente de nuevo.';
  }

  if (/la previsualizaci[oó]n no permite crear|sin trabajadores incluidos/i.test(texto)) {
    return 'No hay trabajadores aptos para este período. Revise contratos vigentes y fichas en Empleados.';
  }

  if (/no fue posible recuperar la n[oó]mina/i.test(texto)) {
    return 'La nómina se creó pero no pudimos abrirla en la bandeja. Recargue la pantalla Nóminas.';
  }

  if (/jwt|session|not authenticated|401/i.test(texto)) {
    return 'Su sesión expiró o no tiene permiso. Vuelva a iniciar sesión.';
  }

  if (/failed to fetch|network|timeout/i.test(texto)) {
    return 'No hay conexión con el servidor. Compruebe su red e intente de nuevo.';
  }

  return null;
}

/**
 * Mensaje para UI: conserva textos de negocio (p. ej. RPC con validación) y humaniza el resto.
 */
export function mensajeErrorParaUsuario(error: unknown, contexto: string): string {
  const texto = extraerTextoError(error).trim();
  if (texto && !esMensajeTecnico(texto)) {
    return texto;
  }
  return mensajeErrorSupabaseParaUsuario(error, contexto);
}

/** Lanza Error con mensaje RRHH (repositorios piloto SEC-05). */
export function lanzarErrorSupabaseRepositorio(error: unknown, contexto: string): never {
  throw new Error(mensajeErrorSupabaseParaUsuario(error, contexto));
}

/** Atajo para `if (error) lanzarErrorSupabaseRepositorio(...)` tras una consulta Supabase. */
export function lanzarSiErrorSupabase(error: unknown, contexto: string): void {
  if (error) {
    lanzarErrorSupabaseRepositorio(error, contexto);
  }
}

export function esMensajeTecnico(texto: string): boolean {
  return /PGRST\d+|42P01|42703|could not find|relation |column |violates |duplicate key|syntax error|permission denied|42501|jwt|session|not authenticated|failed to fetch|network|timeout|cannot read propert|is not (a function|iterable|defined)|unexpected token/i.test(
    texto,
  );
}

function extraerTextoError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null) {
    const o = error as { message?: string; hint?: string; code?: string };
    return [o.message, o.hint, o.code].filter(Boolean).join(' ');
  }
  return String(error ?? '');
}

/**
 * Mensaje para el fallo de una acción concreta («aprobar la nómina»): dice qué no se pudo
 * hacer y qué hacer ahora. Conserva el motivo de negocio (validaciones de RPC o triggers),
 * traduce los casos conocidos (sesión, permisos, red) y nunca muestra texto técnico.
 */
export function mensajeErrorAccion(error: unknown, accion: string): string {
  const accionLimpia = accion.replace(/\.\s*$/, '').trim() || 'completar la operación';
  const conocido = mensajeErrorSupabaseConocido(error, accionLimpia);
  if (conocido) {
    return conocido;
  }
  const motivo = extraerTextoError(error).trim();
  if (motivo && !esMensajeTecnico(motivo)) {
    // Ya es un mensaje completo para el usuario (lo armó un repositorio o la base).
    if (/^(no se pudo|no fue posible)\b/i.test(motivo)) {
      return motivo;
    }
    const conPunto = /[.!?]$/.test(motivo) ? motivo : `${motivo}.`;
    return `No se pudo ${accionLimpia}. ${conPunto.charAt(0).toUpperCase()}${conPunto.slice(1)}`;
  }
  return `No se pudo ${accionLimpia}. Intente de nuevo y, si el problema continúa, contacte a soporte.`;
}

/**
 * Los triggers de verificación del cálculo (CALC-SRV-02), pagos (PAG-01) y reapertura (LIQ-01) marcan su error con un HINT
 * propio y un mensaje ya escrito para el usuario. Se muestra tal cual.
 */
const HINTS_CON_MENSAJE = new Set([
  'NOMINA_LIQUIDO_NEGATIVO',
  'CALCULO_SIN_VERIFICAR',
  'CALCULO_CON_DIFERENCIAS',
  'CALCULO_VERIFICADO_CONGELADO',
  'NOMINA_CON_PAGO_EN_ARCHIVO',
  'NOMINA_CON_RECTIFICACION',
  'NOMINA_CON_FINIQUITO',
  'LIQUIDACION_ANULADA',
  'NOMINA_ANTICIPO_APLICADO',
  'NOMINA_ANTICIPO_POR_CERRAR',
  'NOMINA_ANTICIPO_SIN_DESCONTAR',
  'NOMINA_ANTICIPO_TARDIO',
  'DEMO_LIMITE_TRABAJADORES',
  'DEMO_LIMITE_CALCULOS',
]);

function mensajeCalculoVerificado(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || error instanceof Error) return null;
  const o = error as { message?: unknown; hint?: unknown };
  if (typeof o.hint !== 'string' || !HINTS_CON_MENSAJE.has(o.hint)) return null;
  return typeof o.message === 'string' && o.message.trim() ? o.message.trim() : null;
}
