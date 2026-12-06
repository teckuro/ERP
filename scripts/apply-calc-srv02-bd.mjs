// Aplica en PRODUCCIÓN la migración CALC-SRV-02: aprobar una nómina exige que el servidor haya
// verificado su cálculo, y un cálculo verificado queda congelado.
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:calc-srv02-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:calc-srv02-bd
//
// La obligación parte apagada. Para activarla en una o más empresas, agregue
// ERP_ACTIVAR_EMPRESAS con sus id separados por coma, o «todas»:
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; $env:ERP_ACTIVAR_EMPRESAS='todas'; npm run apply:calc-srv02-bd
//
// Actívela solo donde la Edge Function calcular-nomina esté desplegada y Vercel tenga
// ERP_CALCULO_SERVIDOR=comparar: sin verificación, nadie podrá aprobar nóminas.
//
// Usa SUPABASE_DB_URL de .env. La migración va en una sola transacción: si algo falla, no queda
// nada a medias. Si ya está registrada, solo hace la activación pedida.
import { spawnSync } from 'node:child_process';
import { config as loadEnv } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
loadEnv({ path: path.join(root, '.env'), quiet: true });

const VERSION = '20261206150000';
const NOMBRE = 'calc_srv02_aprobacion_exige_verificacion';
const MIGRATION = `${VERSION}_${NOMBRE}.sql`;
const PREFIJO = '[apply calc-srv02]';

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

function aplicarMigracion() {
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
    console.log(`${PREFIJO} La migración ${VERSION} ya está registrada.`);
    return;
  }

  console.log(`${PREFIJO} → PRODUCCIÓN. Aplicando ${MIGRATION} en una transacción…`);
  psql(['-1', '-f', sqlPath]);

  psql([
    '-c',
    `INSERT INTO supabase_migrations.schema_migrations (version) VALUES ('${VERSION}') ON CONFLICT (version) DO NOTHING`,
  ]);

  const triggers = psql(
    [
      '-At',
      '-c',
      "SELECT COUNT(*) FROM pg_trigger WHERE tgname IN ('nomina_periodo_exige_calculo_verificado', 'nomina_calculo_trabajador_congelado', 'nomina_calculo_concepto_congelado', 'nomina_calculo_periodo_congelado')",
    ],
    { capturar: true },
  );
  if (triggers !== '4') terminar(`se esperaban 4 triggers y hay ${triggers}`);

  console.log(`${PREFIJO} OK: política, triggers y migración registrados.`);
}

function activar(empresas) {
  const filtro = empresas === 'todas' ? '' : `WHERE e.id_empresa IN (${empresas.join(', ')})`;
  const activadas = psql(
    [
      '-At',
      '-c',
      `WITH filas AS (
         INSERT INTO public.nomina_politica_calculo (id_empresa, verificacion_servidor_obligatoria, actualizado_at)
         SELECT e.id_empresa, TRUE, NOW() FROM public.empresa e ${filtro}
         ON CONFLICT (id_empresa) DO UPDATE
           SET verificacion_servidor_obligatoria = TRUE, actualizado_at = NOW()
         RETURNING id_empresa
       )
       SELECT COALESCE(STRING_AGG(id_empresa::TEXT, ', ' ORDER BY id_empresa), '') FROM filas`,
    ],
    { capturar: true },
  );
  if (!activadas) terminar('no se activó ninguna empresa (revise los id).');
  console.log(`${PREFIJO} Verificación obligatoria activada en las empresas: ${activadas}.`);
}

function main() {
  if (process.env.ERP_CONFIRMO_PROD !== 'si') {
    terminar('producción exige ERP_CONFIRMO_PROD=si.');
  }
  const empresas = empresasPorActivar();
  aplicarMigracion();
  if (empresas) activar(empresas);
}

main();
