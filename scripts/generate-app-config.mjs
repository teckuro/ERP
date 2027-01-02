import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';

// --env=<archivo> elige el ambiente: .env (producción, por defecto) o .env.staging (pruebas).
const envArg = process.argv.find((a) => a.startsWith('--env='));
const envFile = envArg ? envArg.slice('--env='.length) : '.env';
// Recién clonado no hay archivo de ambiente: decir cuál falta y cómo crearlo (Vercel no pasa --env).
if (envArg && !existsSync(resolve(envFile))) {
  console.error(`No existe ${envFile}.`);
  if (envFile.includes('staging')) {
    console.error('Cópielo desde .env.staging.example y complete los valores del proyecto de PRUEBAS (ver README).');
  } else {
    console.error('Tiene credenciales de producción y solo lo tiene el dueño. Para trabajar use: npm run start');
  }
  process.exit(1);
}
loadEnv({ path: resolve(envFile), quiet: true });
// ERP_AMBIENTE=dev marca como DEV un despliegue de Vercel (previews y rama develop) que usa la base de pruebas.
const esDev = envFile.includes('staging') || process.env.ERP_AMBIENTE?.trim().toLowerCase() === 'dev';

// Usar PRODUCCIÓN desde un equipo local exige confirmarlo. El build de Vercel no pasa --env,
// así que no se ve afectado.
if (envArg && !esDev && process.env.ERP_CONFIRMO_PROD !== 'si') {
  console.error('Va a usar la base de PRODUCCIÓN desde este equipo. Para confirmarlo:');
  console.error("  PowerShell:  $env:ERP_CONFIRMO_PROD='si'; npm run start:prod");
  console.error('  Bash:        ERP_CONFIRMO_PROD=si npm run start:prod');
  console.error('Para trabajar en la base de pruebas use: npm run start');
  process.exit(1);
}

const url = (process.env.SUPABASE_URL ?? process.env.STAGING_SUPABASE_URL ?? process.env.E2E_SUPABASE_URL)
  ?.trim()
  .replace(/\/$/, '');
const key = (
  process.env.SUPABASE_ANON_KEY ??
  process.env.STAGING_SUPABASE_ANON_KEY ??
  process.env.E2E_SUPABASE_ANON_KEY
)?.trim();
const supportEmail = (process.env.SUPPORT_EMAIL ?? 'admin@erp.cl').trim().toLowerCase();

// DEMO-01: la demo para clientes vive en la base de pruebas. Desde producción, «Usar demo» lleva
// a la rama `demo`, copia de main (actualizar-demo.yml); ERP_DEMO_URL la cambia (por ejemplo, al tener dominio propio).
const demoUrl =
  process.env.ERP_DEMO_URL?.trim() ||
  'https://erp-beta-demo.vercel.app/usar-demo';

// DEMO-03: la demo es otra publicación, con otra base. Al salir de ella se vuelve al sitio real;
// las demás publicaciones de prueba siguen en su propio ingreso. ERP_SITIO_URL la cambia.
const sitioUrl =
  esDev && process.env.VERCEL_GIT_COMMIT_REF === 'demo'
    ? process.env.ERP_SITIO_URL?.trim() || 'https://erp-beta-bay.vercel.app/'
    : '';

const PLACEHOLDER_KEY = /YOUR_|REPLACE_ME|CHANGEME/i;
const PLACEHOLDER_URL = /YOUR_PROJECT|example\.com/i;
const PUBLISHABLE_KEY = /^sb_publishable_[A-Za-z0-9_-]+$/;
const SECRET_KEY = /^sb_secret_/;

if (!url || !key) {
  console.error(
    'Faltan SUPABASE_URL o SUPABASE_ANON_KEY en Vercel (Settings → Environment Variables).',
  );
  console.error('Fallback local aceptado: E2E_SUPABASE_URL y E2E_SUPABASE_ANON_KEY desde .env.');
  console.error('No pegue el JSON de app-config.example.json: son dos variables separadas.');
  process.exit(1);
}

if (PLACEHOLDER_URL.test(url) || PLACEHOLDER_KEY.test(key)) {
  console.error('SUPABASE_URL o SUPABASE_ANON_KEY siguen con valores de ejemplo (YOUR_...).');
  console.error('Use la URL y la anon public key reales desde Supabase → Settings → API.');
  process.exit(1);
}

if (!/^https:\/\/.+\.supabase\.co$/i.test(url)) {
  console.error('SUPABASE_URL debe verse como https://xxxx.supabase.co');
  process.exit(1);
}

if (SECRET_KEY.test(key)) {
  console.error('SUPABASE_ANON_KEY no puede ser sb_secret_. Use una publishable key o anon public key.');
  process.exit(1);
}

if (!PUBLISHABLE_KEY.test(key) && key.length < 80) {
  console.error('SUPABASE_ANON_KEY parece incompleta. Use publishable key (sb_publishable_...) o anon public key completa.');
  process.exit(1);
}

writeFileSync(
  resolve('public/app-config.json'),
  JSON.stringify(
    {
      supabaseUrl: url,
      supabaseAnonKey: key,
      asistentePreguntorFunction: 'super-service',
      supportEmail,
      ambiente: esDev ? 'dev' : 'prod',
      demoUrl,
      sitioUrl,
      // CALC-SRV-01/03: ERP_CALCULO_SERVIDOR=servidor hace que la Edge Function calcular-nomina calcule
      // y guarde; =comparar solo compara el cálculo del navegador. Cualquier otro valor la apaga.
      calculoServidor: ['comparar', 'servidor'].includes(process.env.ERP_CALCULO_SERVIDOR?.trim().toLowerCase())
        ? process.env.ERP_CALCULO_SERVIDOR.trim().toLowerCase()
        : 'off',
    },
    null,
    2,
  ),
);

const ambiente = esDev ? 'DEV (erp-staging)' : 'PRODUCCIÓN';
console.log(`public/app-config.json generado · ambiente: ${ambiente} (${envFile}).`);
