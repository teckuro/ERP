import { lanzarErrorSupabaseRepositorio } from '../../../core/errors/erp-supabase-user-message';

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
export function lanzarErrorDeAccion(
  error: { code?: string; message: string },
  contexto: string,
): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}
