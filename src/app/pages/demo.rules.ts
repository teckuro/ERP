import type { FormularioDemo } from '../features/demo/models/demo.model';
import { motivoCorreo } from './acceso.rules';

/** Reglas puras de la demo para clientes. El servidor repite las del formulario. */

export type ErroresDemo = Partial<Record<keyof FormularioDemo, string>>;

/** Qué corregir en cada campo, en el orden de la pantalla. Vacío si está todo bien. */
export function erroresFormularioDemo(datos: FormularioDemo): ErroresDemo {
  const errores: ErroresDemo = {};
  const telefono = datos.telefono.trim();
  const correo = motivoCorreo(datos.correo.trim());

  if (datos.nombre.trim().length < 3) errores.nombre = 'Escriba su nombre.';
  if (datos.empresa.trim().length < 2) errores.empresa = 'Escriba el nombre de su empresa.';
  if (correo) errores.correo = correo;
  if (telefono && !/^\+?[0-9 ()-]{8,20}$/.test(telefono)) {
    errores.telefono = 'Escriba solo números, por ejemplo +56 9 1234 5678.';
  }
  if (!datos.acepta) errores.acepta = 'Para enviarle la demo necesitamos su aceptación.';
  return errores;
}

/** «ABCD2345» → «ABCD-2345»: en dos grupos se copia a mano con menos errores. */
export function codigoLegible(codigo: string): string {
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
}

export type ErroresVolver = Partial<Record<'correo' | 'clave', string>>;

export function erroresVolverDemo(datos: { correo: string; clave: string }): ErroresVolver {
  const errores: ErroresVolver = {};
  const correo = motivoCorreo(datos.correo.trim());
  if (correo) errores.correo = correo;
  if (!/^[A-Za-z0-9]{8}$/.test(datos.clave.replace(/[\s-]/g, ''))) {
    errores.clave = 'Son 8 letras o números, por ejemplo ABCD-2345.';
  }
  return errores;
}

/** Token del enlace, que viaja tras «#». `null` si el enlace está incompleto. */
export function tokenDeEnlace(fragmento: string | null): string | null {
  return fragmento && /^[A-Za-z0-9_-]{43}$/.test(fragmento) ? fragmento : null;
}
