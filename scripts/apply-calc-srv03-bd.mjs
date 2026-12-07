// Aplica en PRODUCCIÓN CALC-SRV-02 y CALC-SRV-03: el cálculo de la nómina lo hace siempre la
// Edge Function calcular-nomina, la base rechaza cálculos que no vengan de ella y aprobar exige
// que el servidor haya verificado el cálculo.
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:calc-srv03-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:calc-srv03-bd
//
// Sin más variables solo aplica las migraciones que falten (20261206150000 y 20261207120000):
// nada cambia para los usuarios hasta activar. Para activar en una o más empresas, agregue
// ERP_ACTIVAR_EMPRESAS con sus id separados por coma, o «todas»:
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; $env:ERP_ACTIVAR_EMPRESAS='todas'; npm run apply:calc-srv03-bd
//
// Active solo cuando la función ya esté desplegada con el modo «calcular» y Vercel tenga
// ERP_CALCULO_SERVIDOR=servidor: desde ese momento la app no puede calcular por su cuenta.
//
// Usa SUPABASE_DB_URL de .env. Cada migración va en su propia transacción y se registra en
// supabase_migrations.schema_migrations.
import { spawnSync } from 'node:child_process';
import { config as loadEnv } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
loadEnv({ path: path.join(root, '.env'), quiet: true });

const MIGRACIONES = [
  { version: '20261206150000', nombre: 'calc_srv02_aprobacion_exige_verificacion' },
  { version: '20261207120000', nombre: 'calc_srv03_calculo_solo_servidor' },
];
const PREFIJO = '[apply calc-srv03]';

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

function empresasPorActivar() {
  const valor = (process.env.ERP_ACTIVAR_EMPRESAS ?? '').trim().toLowerCase();
  if (!valor) return null;
  if (valor === 'todas') return 'todas';
  const ids = valor.split(',').map((id) => id.trim());
  if (ids.some((id) => !/^\d+$/.test(id))) {
    terminar('ERP_ACTIVAR_EMPRESAS debe ser «todas» o id de empresa separados por coma.');
  }
  return ids.map(Number);
}

function aplicarMigracion({ version, nombre }) {
  const archivo = `${version}_${nombre}.sql`;
  const sqlPath = path.join(root, 'supabase', 'migrations', archivo);
  if (!fs.existsSync(sqlPath)) terminar(`no existe ${sqlPath}`);

  const registrada = psql(
    ['-At', '-c', `SELECT COUNT(*) FROM supabase_migrations.schema_migrations WHERE version = '${version}'`],
    { capturar: true },
  );
  if (registrada === '1') {
    console.log(`${PREFIJO} La migración ${version} ya está registrada.`);
    return;
  }

  console.log(`${PREFIJO} → PRODUCCIÓN. Aplicando ${archivo} en una transacción…`);
  psql(['-1', '-f', sqlPath]);
  psql([
    '-c',
    `INSERT INTO supabase_migrations.schema_migrations (version) VALUES ('${version}') ON CONFLICT (version) DO NOTHING`,
  ]);
  console.log(`${PREFIJO} OK: ${version} aplicada y registrada.`);
}

function verificarTriggers() {
  const triggers = psql(
    [
      '-At',
      '-c',
      `SELECT COUNT(*) FROM pg_trigger WHERE tgname IN (
         'nomina_periodo_exige_calculo_verificado', 'nomina_calculo_trabajador_congelado',
         'nomina_calculo_concepto_congelado', 'nomina_calculo_periodo_congelado',
         'nomina_calculo_trabajador_solo_servidor', 'nomina_calculo_concepto_solo_servidor',
         'nomina_periodo_calculo_solo_servidor')`,
    ],
    { capturar: true },
  );
  if (triggers !== '7') terminar(`se esperaban 7 triggers y hay ${triggers}`);
}

function activar(empresas) {
  const filtro = empresas === 'todas' ? '' : `WHERE e.id_empresa IN (${empresas.join(', ')})`;
  const activadas = psql(
    [
      '-At',
      '-c',
      `WITH filas AS (
         INSERT INTO public.nomina_politica_calculo
           (id_empresa, verificacion_servidor_obligatoria, calculo_solo_servidor, actualizado_at)
         SELECT e.id_empresa, TRUE, TRUE, NOW() FROM public.empresa e ${filtro}
         ON CONFLICT (id_empresa) DO UPDATE
           SET verificacion_servidor_obligatoria = TRUE, calculo_solo_servidor = TRUE, actualizado_at = NOW()
         RETURNING id_empresa
       )
       SELECT COALESCE(STRING_AGG(id_empresa::TEXT, ', ' ORDER BY id_empresa), '') FROM filas`,
    ],
    { capturar: true },
  );
  if (!activadas) terminar('no se activó ninguna empresa (revise los id).');
  console.log(`${PREFIJO} Cálculo solo en el servidor y verificación obligatoria activados en las empresas: ${activadas}.`);
}

function main() {
  if (process.env.ERP_CONFIRMO_PROD !== 'si') {
    terminar('producción exige ERP_CONFIRMO_PROD=si.');
  }
  const empresas = empresasPorActivar();
  for (const migracion of MIGRACIONES) aplicarMigracion(migracion);
  verificarTriggers();
  if (empresas) activar(empresas);
}

main();
