/** Regenera `database.types.ts` desde staging, donde se prueban primero las migraciones. */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { cargarEntornoStaging } from './lib/entorno-staging.mjs';

const SALIDA = path.resolve('src/app/core/models/database.types.ts');

cargarEntornoStaging();

const proyecto = new URL(process.env.STAGING_SUPABASE_URL).hostname.split('.')[0];
if (!/^[a-z0-9]{20}$/.test(proyecto)) {
  console.error('STAGING_SUPABASE_URL no tiene un id de proyecto de Supabase válido.');
  process.exit(1);
}

let tipos;
try {
  // El id ya está validado: no llega texto libre a la terminal.
  tipos = execSync(`npx supabase gen types typescript --project-id ${proyecto}`, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
} catch {
  console.error('No se pudieron generar los tipos. Revise la sesión con: npx supabase login');
  process.exit(1);
}

if (!tipos.includes('export type Database')) {
  console.error('La respuesta no contiene los tipos de la base. El archivo no se modificó.');
  process.exit(1);
}

fs.writeFileSync(SALIDA, tipos, 'utf8');
console.log(`Tipos de staging generados en: ${path.relative(process.cwd(), SALIDA)}`);
