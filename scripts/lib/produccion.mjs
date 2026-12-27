/**
 * Datos de producción para los scripts de release. Lee `.env` y comprueba que no sea staging.
 * Los errores nunca llevan valores de las variables.
 */
import { parse } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { conexionEsDelProyecto, proyectoDeUrl } from './release-bd.mjs';

const leer = (archivo) => (fs.existsSync(archivo) ? parse(fs.readFileSync(archivo)) : {});

/** @returns {{ proyecto: string, dbUrl: string }} */
export function cargarProduccion(raiz) {
  const env = leer(path.join(raiz, '.env'));
  const proyecto = proyectoDeUrl(env.SUPABASE_URL);
  const dbUrl = (env.SUPABASE_DB_URL ?? '').trim();
  if (!proyecto) throw new Error('defina SUPABASE_URL (https://….supabase.co) en .env');
  if (!dbUrl) throw new Error('defina SUPABASE_DB_URL en .env');
  if (!conexionEsDelProyecto(dbUrl, proyecto)) {
    throw new Error('SUPABASE_DB_URL y SUPABASE_URL de .env son de proyectos distintos.');
  }
  const staging = proyectoDeUrl(leer(path.join(raiz, '.env.staging')).STAGING_SUPABASE_URL);
  if (staging === proyecto) throw new Error('.env apunta a staging, no a producción.');
  return { proyecto, dbUrl };
}
