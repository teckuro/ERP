// Aplica en PRODUCCIÓN la migración PARAM-IUSC-02 (tramos del impuesto único de enero de 2024).
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:param-iusc02-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:param-iusc02-bd
//
// Usa SUPABASE_DB_URL de .env. La migración va en una sola transacción: si algo falla, no queda
// nada a medias. Si ya está registrada, no hace nada. La registra en
// supabase_migrations.schema_migrations solo si la verificación pasa.
import { spawnSync } from 'node:child_process';
import { config as loadEnv } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
loadEnv({ path: path.join(root, '.env'), quiet: true });

const VERSION = '20261225180000';
const NOMBRE = 'param_iusc02_tramos_enero_2024';
const MIGRATION = `${VERSION}_${NOMBRE}.sql`;
const PREFIJO = '[apply param-iusc02]';

const ocultar = (texto) =>
  texto.replace(/postgres(ql)?:\/\/\S+/gi, 'postgresql://***').replace(/"[^"]*"/g, '"***"');

function terminar(mensaje) {
  console.error(`${PREFIJO} FAIL: ${mensaje}`);
  process.exit(1);
}

function dbUrl() {
  const url = (process.env.SUPABASE_DB_URL ?? '').trim();
  if (!url) terminar('defina SUPABASE_DB_URL en .env');
  return url;
}

function psql(args, { capturar = false } = {}) {
  const r = spawnSync('psql', [dbUrl(), '-X', '-v', 'ON_ERROR_STOP=1', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PGCLIENTENCODING: 'UTF8' },
    stdio: ['ignore', capturar ? 'pipe' : 'inherit', 'pipe'],
  });
  if (r.error) terminar(`no se pudo ejecutar psql (${r.error.message})`);
  if (r.status !== 0) terminar(ocultar(r.stderr || 'psql terminó con error'));
  return (r.stdout ?? '').trim();
}

function main() {
  if (process.env.ERP_CONFIRMO_PROD !== 'si') {
    terminar('producción exige ERP_CONFIRMO_PROD=si.');
  }

  const sqlPath = path.join(root, 'supabase', 'migrations', MIGRATION);
  if (!fs.existsSync(sqlPath)) terminar(`no existe ${sqlPath}`);

  const registrada = psql(
    [
      '-At',
      '-c',
      `SELECT COUNT(*) FROM supabase_migrations.schema_migrations WHERE version = '${VERSION}'`,
    ],
    { capturar: true },
  );
  if (registrada === '1') {
    console.log(`${PREFIJO} La migración ${VERSION} ya está registrada. Nada que hacer.`);
    return;
  }

  console.log(`${PREFIJO} → PRODUCCIÓN. Aplicando ${MIGRATION} en una transacción…`);
  psql(['-1', '-f', sqlPath]);

  const verificacion = psql(
    [
      '-At',
      '-c',
      "SELECT (SELECT COUNT(*) FROM public.tabla_impuesto_unico WHERE vigencia_inicio = DATE '2024-01-01') || '|' || (SELECT COUNT(*) FROM public.tramo_impuesto WHERE periodo = '2024-01') || '|' || (SELECT COUNT(*) FROM public.tramo_impuesto WHERE factor > 1)",
    ],
    { capturar: true },
  );
  const [tabla, espejo, factoresMal] = verificacion.split('|').map(Number);
  if (tabla !== 8 || espejo !== 8)
    terminar(`enero de 2024 quedó con ${tabla} y ${espejo} tramos; se esperaban 8 y 8`);
  if (factoresMal !== 0) terminar(`quedan ${factoresMal} tramos con factor mayor que 1`);

  // Se registra solo si quedó bien: así, si falla la verificación, se puede volver a correr.
  psql([
    '-c',
    `INSERT INTO supabase_migrations.schema_migrations (version) VALUES ('${VERSION}') ON CONFLICT (version) DO NOTHING`,
  ]);

  console.log(`${PREFIJO} OK: enero de 2024 con los 8 tramos del SII en ambas tablas.`);
}

main();
