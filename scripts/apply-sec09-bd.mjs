// Aplica en PRODUCCIÓN las migraciones SEC-09 (auditoría de Supabase 2026-12) y NOV-DEL-01:
//   sec09  vistas con security_invoker
//   sec09b RLS en las 17 tablas legacy
//   sec09c anon sin acceso a public (también objetos futuros)
//   sec09d índices de id_empresa y FK, y fuera los índices duplicados
//   sec09e authenticated sin TRUNCATE y sin permisos de escritura sobrantes
//   nov    eliminar una novedad en borrador (va después de sec09e, que quita ese permiso)
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:sec09-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:sec09-bd
//
// Usa SUPABASE_DB_URL de .env. Cada migración va en su propia transacción y trae su smoke: si
// algo falla, esa migración no deja nada a medias y el script se detiene. Las ya registradas en
// supabase_migrations.schema_migrations se saltan, así que se puede volver a correr.
import { spawnSync } from 'node:child_process';
import { config as loadEnv } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
loadEnv({ path: path.join(root, '.env'), quiet: true });

const MIGRACIONES = [
  '20261211120000_sec09_vistas_security_invoker.sql',
  '20261211121000_sec09b_rls_tablas_legacy.sql',
  '20261211122000_sec09c_revoke_anon_default_privileges.sql',
  '20261211123000_sec09d_indices_fk_y_duplicados.sql',
  '20261213120000_sec09e_revoke_truncate_authenticated.sql',
  '20261213130000_nov_eliminar_borrador.sql',
];
const PREFIJO = '[apply sec09]';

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

  for (const archivo of MIGRACIONES) {
    const version = archivo.slice(0, 14);
    const sqlPath = path.join(root, 'supabase', 'migrations', archivo);
    if (!fs.existsSync(sqlPath)) terminar(`no existe ${sqlPath}`);

    const registrada = psql(
      [
        '-At',
        '-c',
        `SELECT COUNT(*) FROM supabase_migrations.schema_migrations WHERE version = '${version}'`,
      ],
      { capturar: true },
    );
    if (registrada === '1') {
      console.log(`${PREFIJO} ${version} ya está registrada. Se omite.`);
      continue;
    }

    console.log(`${PREFIJO} → PRODUCCIÓN. Aplicando ${archivo}…`);
    psql(['-1', '-f', sqlPath]);
    psql([
      '-c',
      `INSERT INTO supabase_migrations.schema_migrations (version) VALUES ('${version}') ON CONFLICT (version) DO NOTHING`,
    ]);
  }

  // Verificación final: lo mismo que la prueba de fuga, medido en el catálogo.
  const verificacion = psql(
    [
      '-At',
      '-c',
      `SELECT
         (SELECT COUNT(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity)
         || '|' ||
         (SELECT COUNT(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
             AND has_table_privilege('anon', c.oid, 'SELECT'))
         || '|' ||
         (SELECT COUNT(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind = 'v'
             AND NOT (COALESCE(c.reloptions, '{}') && ARRAY['security_invoker=true', 'security_invoker=on']))`,
    ],
    { capturar: true },
  );
  const [sinRls, legiblesAnon, vistasSinInvoker] = verificacion.split('|').map(Number);
  if (sinRls !== 0) terminar(`quedan ${sinRls} tablas sin RLS`);
  if (legiblesAnon !== 0) terminar(`anon aún lee ${legiblesAnon} tablas o vistas`);
  if (vistasSinInvoker !== 0) terminar(`quedan ${vistasSinInvoker} vistas sin security_invoker`);

  console.log(
    `${PREFIJO} OK: todas las tablas con RLS, anon sin lectura y vistas con security_invoker.`,
  );
}

main();
