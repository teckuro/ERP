// Aplica en PRODUCCIÓN la migración LRE-DT (días trabajados de la liquidación, causal de término
// del contrato y catálogo IPS de ex cajas para las columnas 1115, 1104 y 1142 del LRE).
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:lre-dt-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:lre-dt-bd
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

const VERSION = '20261208150000';
const NOMBRE = 'lre_dt_dias_causal_ips';
const MIGRATION = `${VERSION}_${NOMBRE}.sql`;
const PREFIJO = '[apply lre-dt]';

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
      "SELECT (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'contrato' AND column_name = 'causal_termino_lre') || '|' || (SELECT COUNT(*) FROM pg_trigger WHERE tgname = 'trg_nomina_liquidacion_trabajador_dias_trabajados') || '|' || (SELECT COUNT(*) FROM public.regimen_ex_caja)",
    ],
    { capturar: true },
  );
  const [columna, trigger, regimenes] = verificacion.split('|').map(Number);
  if (columna !== 1) terminar('no quedó la columna contrato.causal_termino_lre');
  if (trigger !== 1) terminar('no quedó el trigger de días trabajados');
  if (regimenes < 110) {
    console.warn(`${PREFIJO} Aviso: hay ${regimenes} regímenes de ex caja y la tabla de la DT tiene 110.`);
  }

  console.log(`${PREFIJO} OK: causal de término, días trabajados y ${regimenes} regímenes IPS. Ahora despliegue la función calcular-nomina.`);
}

main();
