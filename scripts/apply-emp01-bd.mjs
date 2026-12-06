// Aplica en PRODUCCIÓN la migración EMP-01 (todo usuario pertenece a una empresa que existe).
//
// Antes, revise que no haya usuarios sin empresa: npm run empresa:verificar -- prod
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:emp01-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:emp01-bd
//
// Usa SUPABASE_DB_URL de .env. La migración abre y confirma su propia transacción: si algo falla
// (por ejemplo, hay usuarios sin empresa), no queda nada a medias. Si ya está registrada, no hace
// nada. Al terminar la registra en
// supabase_migrations.schema_migrations.
import { spawnSync } from 'node:child_process';
import { config as loadEnv } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
loadEnv({ path: path.join(root, '.env'), quiet: true });

const VERSION = '20261130120000';
const NOMBRE = 'usuario_con_empresa_obligatoria';
const MIGRATION = `${VERSION}_${NOMBRE}.sql`;
const PREFIJO = '[apply emp01]';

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

  console.log(
    `${PREFIJO} → PRODUCCIÓN. Aplicando ${MIGRATION} (la migración trae su propia transacción)…`,
  );
  psql(['-f', sqlPath]);

  psql([
    '-c',
    `INSERT INTO supabase_migrations.schema_migrations (version) VALUES ('${VERSION}') ON CONFLICT (version) DO NOTHING`,
  ]);

  const verificacion = psql(
    [
      '-At',
      '-c',
      "SELECT COUNT(*) FROM pg_trigger WHERE tgname IN ('tg_auth_users_exigir_empresa', 'tg_empresa_con_usuarios') AND NOT tgisinternal",
    ],
    { capturar: true },
  );
  if (verificacion !== '2') terminar(`se esperaban 2 triggers nuevos y hay ${verificacion}`);

  console.log(`${PREFIJO} OK: triggers de EMP-01 creados y migración registrada.`);
}

main();
