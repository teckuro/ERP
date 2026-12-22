// Aplica en PRODUCCIÓN la migración PARAM-IUSC-01 (tabla general del impuesto único y AFP PlanVital).
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:param-iusc01-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:param-iusc01-bd
//
// Usa SUPABASE_DB_URL de .env. La migración va en una sola transacción: si algo falla, no queda
// nada a medias. Si ya está registrada, no hace nada. Al terminar la registra en
// supabase_migrations.schema_migrations.
import { spawnSync } from 'node:child_process';
import { config as loadEnv } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
loadEnv({ path: path.join(root, '.env'), quiet: true });

const VERSION = '20261224120000';
const NOMBRE = 'param_iusc01_tabla_general_y_planvital';
const MIGRATION = `${VERSION}_${NOMBRE}.sql`;
const PREFIJO = '[apply param-iusc01]';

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
    ['-At', '-c', `SELECT COUNT(*) FROM supabase_migrations.schema_migrations WHERE version = '${VERSION}'`],
    { capturar: true },
  );
  if (registrada === '1') {
    console.log(`${PREFIJO} La migración ${VERSION} ya está registrada. Nada que hacer.`);
    return;
  }

  console.log(`${PREFIJO} → PRODUCCIÓN. Aplicando ${MIGRATION} en una transacción…`);
  psql(['-1', '-f', sqlPath]);

  psql([
    '-c',
    `INSERT INTO supabase_migrations.schema_migrations (version) VALUES ('${VERSION}') ON CONFLICT (version) DO NOTHING`,
  ]);

  const verificacion = psql(
    [
      '-At',
      '-c',
      "SELECT (SELECT COUNT(*) FROM public.tabla_impuesto_unico e JOIN public.tabla_impuesto_unico t ON t.vigencia_inicio = e.vigencia_inicio AND t.factor = 0.35 WHERE e.factor = 0 AND ABS(t.hasta - e.hasta / 13.5 * 310) >= 1) || '|' || (SELECT COUNT(*) FROM public.afp_vigencia v JOIN public.afp a ON a.id_afp = v.id_afp WHERE a.nombre = 'PlanVital')",
    ],
    { capturar: true },
  );
  const [mesesMal, vigencias] = verificacion.split('|').map(Number);
  if (mesesMal !== 0) terminar(`${mesesMal} meses siguen sin el corte de 310 UTM`);
  if (vigencias < 1) terminar('PlanVital quedó sin vigencias');

  console.log(`${PREFIJO} OK: impuesto único con corte en 310 UTM y PlanVital con ${vigencias} vigencias.`);
}

main();
