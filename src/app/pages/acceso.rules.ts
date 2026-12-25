/** Reglas puras de las pantallas de acceso: ingresar, recuperar y crear contraseña. */

export interface RequisitoContrasena {
  readonly texto: string;
  readonly cumple: boolean;
}

/** Lo mismo que exige el servidor (`errorPassword` de `supabase/functions/_shared/usuarios.ts`). */
export function requisitosContrasena(valor: string): readonly RequisitoContrasena[] {
  return [
    { texto: 'al menos 8 caracteres', cumple: valor.length >= 8 },
    { texto: 'una letra y un número', cumple: /[A-Za-z]/.test(valor) && /[0-9]/.test(valor) },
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
