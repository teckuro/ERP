/**
 * Datos de producción para los scripts de release. Lee `.env` y comprueba que no sea staging.
 * Los errores nunca llevan valores de las variables.
 */
import { parse } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { resolverProduccion } from './release-bd.mjs';

const leer = (archivo) => (fs.existsSync(archivo) ? parse(fs.readFileSync(archivo)) : {});

/** @returns {{ proyecto: string, dbUrl: string }} */
export function cargarProduccion(raiz) {
  return resolverProduccion(leer(path.join(raiz, '.env')), leer(path.join(raiz, '.env.staging')));
}
