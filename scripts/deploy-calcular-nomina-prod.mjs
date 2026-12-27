// Publica la función calcular-nomina en PRODUCCIÓN. El proyecto sale de SUPABASE_DB_URL de .env, no
// del que esté enlazado con la CLI, que suele ser staging.
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run fn:calcular-nomina:deploy:prod
//   bash:       ERP_CONFIRMO_PROD=si npm run fn:calcular-nomina:deploy:prod
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarProduccion } from './lib/produccion.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PREFIJO = '[deploy calcular-nomina]';

function terminar(mensaje) {
  console.error(`${PREFIJO} FAIL: ${mensaje}`);
  process.exit(1);
}

function correr(comando, args, opciones = {}) {
  const r = spawnSync(comando, args, { cwd: root, stdio: 'inherit', ...opciones });
  if (r.error || r.status !== 0) terminar(`falló «${comando} ${args[0]}».`);
}

if (process.env.ERP_CONFIRMO_PROD !== 'si') terminar('producción exige ERP_CONFIRMO_PROD=si.');

let proyecto;
try {
  ({ proyecto } = cargarProduccion(root));
} catch (error) {
  terminar(error.message);
}

correr(process.execPath, ['scripts/build-fn-calcular-nomina.mjs']);
console.log(`${PREFIJO} → PRODUCCIÓN.`);
// `shell` porque en Windows npx es un .cmd. `proyecto` solo tiene letras y números.
correr('npx', ['supabase', 'functions', 'deploy', 'calcular-nomina', '--project-ref', proyecto], {
  shell: true,
});
console.log(`${PREFIJO} OK: función publicada en producción.`);
