import { SHELL_NAV_SECTIONS } from '../layout/shell-navigation.config';

/** Reglas puras de las pantallas de acceso: ingresar, recuperar y crear contraseña. */

export interface RequisitoContrasena {
  readonly texto: string;
  readonly cumple: boolean;
}

/** Lo mismo que exige el servidor (`errorPassword` de `supabase/functions/_shared/usuarios.ts`). */
export function requisitosContrasena(valor: string): readonly RequisitoContrasena[] {
  return [
    { texto: '8 o más caracteres', cumple: valor.length >= 8 },
    { texto: 'Letra y número', cumple: /[A-Za-z]/.test(valor) && /[0-9]/.test(valor) },
  ];
}

export function cumpleRequisitosContrasena(valor: string): boolean {
  return requisitosContrasena(valor).every((requisito) => requisito.cumple);
}

/** Supabase devuelve el motivo en la dirección cuando el enlace del correo venció o ya se usó. */
export function enlaceTraeError(hash: string, search: string): boolean {
  return [hash.replace(/^#/, ''), search].some((parte) => {
    const parametros = new URLSearchParams(parte);
    return parametros.has('error') || parametros.has('error_code');
  });
}

/** Qué corregir en el correo; `null` si está bien escrito. */
export function motivoCorreo(correo: string): string | null {
  if (!correo) return 'Escriba su correo.';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo) ? null : 'El correo está incompleto.';
}

export function textoNoCoincide(intentosRestantes: number): string {
  const base = 'El correo o la contraseña no coinciden.';
  if (intentosRestantes > 2) return base;
  return intentosRestantes === 1
    ? `${base} Le queda 1 intento.`
    : `${base} Le quedan ${intentosRestantes} intentos.`;
}

// El servicio de sesión entrega estos dos rechazos solo como texto.
export function esLimiteDePedidos(motivo: string): boolean {
  return /ya se pidieron varios enlaces/i.test(motivo);
}

export function esIgualALaAnterior(motivo: string): boolean {
  return /debe ser distinta de la/i.test(motivo);
}

/** Segundos como `m:ss`. */
export function minutosYSegundos(segundos: number): string {
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
}

/** Solo rutas de esta aplicación; cualquier otra cosa lleva al inicio. */
export function rutaRetorno(valor: string | null): string {
  if (!valor || !/^\/(?![/\\])/.test(valor) || valor.startsWith('/login')) return '/';
  return valor;
}

/** Nombre en el menú de la pantalla que se pedía; nunca el texto de la dirección. */
export function nombrePantalla(ruta: string): string | null {
  const camino = ruta.split(/[?#]/)[0];
  const item = SHELL_NAV_SECTIONS.flatMap((seccion) => seccion.items).find(
    ({ path }) => path !== '/' && (camino === path || camino.startsWith(`${path}/`)),
  );
  return item?.label ?? null;
}

/** El correo viaja en el estado de la navegación, nunca en la dirección. */
export function correoDeEstado(estado: Record<string, unknown> | undefined): string {
  const correo = estado?.['correo'];
  return typeof correo === 'string' ? correo : '';
}
