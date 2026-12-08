// Aplica en PRODUCCIÓN la migración CONC-02 (atributos del concepto, moneda del recurrente y método de ausencias).
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:conc02-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:conc02-bd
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

const VERSION = '20261208120000';
const NOMBRE = 'conc02_atributos_concepto_moneda_ausencias';
const MIGRATION = `${VERSION}_${NOMBRE}.sql`;
const PREFIJO = '[apply conc02]';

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

  const columnas = psql(
    [
      '-At',
      '-c',
      "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'public' AND ((table_name = 'concepto' AND column_name IN ('proporcional_dias', 'afecto_semana_corrida', 'afecto_horas_extra')) OR (table_name = 'haberdescuento_persona' AND column_name = 'valor_moneda') OR (table_name = 'empresa' AND column_name = 'metodo_descuento_ausencias'))",
    ],
    { capturar: true },
  );
  if (columnas !== '5') terminar(`se esperaban 5 columnas nuevas y hay ${columnas}`);

  console.log(`${PREFIJO} OK: columnas de CONC-02 creadas y migración registrada. Ahora despliegue la función calcular-nomina.`);
}

main();
