type AppConfig = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  /** Edge Function slug en Supabase (dashboard: super-service) */
  asistentePreguntorFunction?: string;
  /**
   * Correo del administrador / soporte (login y pantallas auth).
   * Abre el cliente de correo vía mailto.
   */
  supportEmail?: string;
  /** Ambiente de la base: 'dev' (erp-staging) o 'prod'. Lo escribe scripts/generate-app-config.mjs. */
  ambiente?: 'dev' | 'prod';
  /** Dirección de «Usar demo» en producción, donde la demo no existe. Vacía: sin botón. */
  demoUrl?: string;
  /** Sitio real. Solo en la publicación de la demo: ahí se vuelve al salir. */
  sitioUrl?: string;
  /**
   * Edge Function `calcular-nomina`:
   * - 'servidor' (CALC-SRV-03): la función calcula y guarda; el navegador no calcula.
   * - 'comparar' (CALC-SRV-01): el navegador calcula y la función recalcula para comparar.
   * - 'off' (por defecto): no la llama.
   */
  calculoServidor?: ModoCalculoServidor;
};

export type ModoCalculoServidor = 'off' | 'comparar' | 'servidor';

function modoCalculoServidor(valor: unknown): ModoCalculoServidor {
  return valor === 'comparar' || valor === 'servidor' ? valor : 'off';
}

const DEFAULT_ASISTENTE_FUNCTION = 'super-service';
/** Fallback si app-config no define supportEmail (debe personalizarse por ambiente). */
const DEFAULT_SUPPORT_EMAIL = 'admin@erp.cl';
const PLACEHOLDER_KEY = /YOUR_|REPLACE_ME|CHANGEME/i;
const PLACEHOLDER_URL = /YOUR_PROJECT|example\.com/i;
const PUBLISHABLE_KEY = /^sb_publishable_[A-Za-z0-9_-]+$/;
const SECRET_KEY = /^sb_secret_/;
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let runtimeConfig: AppConfig | null = null;
let configLoadError: string | null = null;

function normalizeConfig(input: Partial<AppConfig> | null | undefined): AppConfig {
  const fn = input?.asistentePreguntorFunction?.trim();
  const support = input?.supportEmail?.trim().toLowerCase() ?? '';
  return {
    supabaseUrl: input?.supabaseUrl?.trim().replace(/\/$/, '') ?? '',
    supabaseAnonKey: input?.supabaseAnonKey?.trim() ?? '',
    asistentePreguntorFunction: fn || DEFAULT_ASISTENTE_FUNCTION,
    supportEmail: EMAIL_OK.test(support) ? support : DEFAULT_SUPPORT_EMAIL,
    ambiente: input?.ambiente === 'dev' ? 'dev' : 'prod',
    demoUrl: input?.demoUrl?.startsWith('https://') ? input.demoUrl : '',
    sitioUrl: input?.sitioUrl?.startsWith('https://') ? input.sitioUrl : '',
    calculoServidor: modoCalculoServidor(input?.calculoServidor),
  };
}

export function validarAppConfig(config: AppConfig): string | null {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return (
      'Supabase no está configurado. Cree public/app-config.json desde ' +
      'public/app-config.example.json con supabaseUrl y supabaseAnonKey.'
    );
  }

  if (PLACEHOLDER_URL.test(config.supabaseUrl) || PLACEHOLDER_KEY.test(config.supabaseAnonKey)) {
    return 'Reemplace los valores de ejemplo en public/app-config.json con los de su proyecto Supabase.';
  }

  if (!/^https:\/\/.+\.supabase\.co$/i.test(config.supabaseUrl)) {
    return 'supabaseUrl en app-config.json no tiene un formato válido (https://xxxx.supabase.co).';
  }

  if (SECRET_KEY.test(config.supabaseAnonKey)) {
    return 'La clave de Supabase no puede ser sb_secret_ en frontend. Use una publishable key o anon public key.';
  }

  // JWT anon legacy típico ~200+ caracteres; las publishable keys nuevas usan sb_publishable_.
  if (!PUBLISHABLE_KEY.test(config.supabaseAnonKey) && config.supabaseAnonKey.length < 80) {
    return (
      'La clave anon en app-config.json parece incompleta. Use una publishable key ' +
      'sb_publishable_... o la clave «anon public» completa desde Supabase → Settings → API.'
    );
  }

  return null;
}

export function getConfigLoadError(): string | null {
  return configLoadError;
}

export async function loadRuntimeConfig(): Promise<void> {
  configLoadError = null;
  try {
    const response = await fetch('/app-config.json', { cache: 'no-store' });
    if (!response.ok) {
      runtimeConfig = normalizeConfig(null);
      configLoadError =
        'No se encontró public/app-config.json. Copie app-config.example.json y complete sus datos.';
      return;
    }

    const raw = await response.text();
    if (raw.trim().startsWith('<')) {
      runtimeConfig = normalizeConfig(null);
      configLoadError =
        'No se pudo leer app-config.json. Verifique que el archivo exista en public/ y reinicie npm start.';
      return;
    }

    runtimeConfig = normalizeConfig(JSON.parse(raw) as Partial<AppConfig>);
    configLoadError = validarAppConfig(runtimeConfig);
  } catch {
    runtimeConfig = normalizeConfig(null);
    configLoadError = 'app-config.json no es un JSON válido. Revise comillas y formato.';
  }
}

export function getAppConfig(): AppConfig {
  const config = runtimeConfig ?? normalizeConfig(null);
  const error = configLoadError ?? validarAppConfig(config);

  if (error) {
    throw new Error(error);
  }

  return config;
}

/** Correo de soporte para mailto en pantallas públicas de auth. */
export function getSupportEmail(): string {
  try {
    return getAppConfig().supportEmail || DEFAULT_SUPPORT_EMAIL;
  } catch {
    return DEFAULT_SUPPORT_EMAIL;
  }
}

/** Href mailto con asunto prellenado (acceso / problemas de sesión). */
export function getSupportMailtoHref(subject = 'Acceso ERP Remuneraciones'): string {
  const email = getSupportEmail();
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

/**
 * Adónde lleva «Usar demo»: en la base de pruebas, a su propio formulario; en producción, a la
 * versión de pruebas, para no crear nunca datos ficticios en la base real. `null`: sin botón.
 */
export function getDemoHref(): string | null {
  try {
    const { ambiente, demoUrl } = getAppConfig();
    return ambiente === 'dev' ? '/usar-demo' : demoUrl || null;
  } catch {
    return null;
  }
}

/** Adónde se vuelve al salir de la demo para clientes; `null` fuera de esa publicación. */
export function getSitioHref(): string | null {
  try {
    const { ambiente, sitioUrl } = getAppConfig();
    return ambiente === 'dev' ? sitioUrl || null : null;
  } catch {
    return null;
  }
}

export type EtiquetaAmbiente = 'dev' | 'prod-local' | null;

/**
 * Qué aviso de ambiente mostrar:
 * - 'dev': la app usa la base de pruebas (erp-staging).
 * - 'prod-local': la app usa PRODUCCIÓN desde la máquina de un desarrollador.
 * - null: producción publicada (lo que ven los usuarios): sin aviso.
 */
export function etiquetaAmbiente(ambiente: 'dev' | 'prod' | undefined, hostname: string): EtiquetaAmbiente {
  if (ambiente === 'dev') {
    return 'dev';
  }
  const esLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  return esLocal ? 'prod-local' : null;
}

/** Etiqueta del ambiente actual; null si la configuración no cargó o no corresponde aviso. */
export function getEtiquetaAmbiente(): EtiquetaAmbiente {
  try {
    return etiquetaAmbiente(getAppConfig().ambiente, typeof location === 'undefined' ? '' : location.hostname);
  } catch {
    return null;
  }
}
