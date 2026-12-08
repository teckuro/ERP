// Borra las ramas ya integradas a main después de un release (develop → main).
//
//   npm run ramas:limpiar                  lista y pide confirmación (escriba BORRAR)
//   npm run ramas:limpiar -- --listar      solo lista, no borra nada
//   npm run ramas:limpiar -- --locales     además borra las ramas locales integradas
//
// Sin terminal interactiva (CI, otra herramienta) no pregunta: exige la variable de entorno.
//   PowerShell: $env:ERP_CONFIRMO_RAMAS='si'; npm run ramas:limpiar
//   bash:       ERP_CONFIRMO_RAMAS=si npm run ramas:limpiar
//
// Una rama se borra solo si todos sus commits ya están en origin/main. Nunca toca main ni develop,
// la rama actual ni las que estén abiertas en otro worktree. Las que tienen commits fuera de main
// se muestran y se conservan.
import { execFileSync } from 'node:child_process';
import readline from 'node:readline/promises';

const PREFIJO = '[ramas]';
const PROTEGIDAS = new Set(['main', 'develop', 'HEAD']);
const args = new Set(process.argv.slice(2));
const soloListar = args.has('--listar');
const incluirLocales = args.has('--locales');

function git(...a) {
  return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function lineas(texto) {
  return texto.split('\n').map((l) => l.trim()).filter(Boolean);
}

function terminar(mensaje) {
  console.error(`${PREFIJO} FAIL: ${mensaje}`);
  process.exit(1);
}

function commitsFueraDeMain(ref) {
  return Number(git('rev-list', '--count', `origin/main..${ref}`));
}

function clasificar(ramas, ref) {
  const integradas = [];
  const conservadas = [];
  for (const rama of ramas) {
    const pendientes = commitsFueraDeMain(ref(rama));
    if (pendientes === 0) integradas.push(rama);
    else conservadas.push({ rama, pendientes });
  }
  return { integradas, conservadas };
}

function mostrar(titulo, integradas, conservadas) {
  console.log(`\n${titulo}`);
  if (integradas.length === 0) console.log('  (ninguna integrada a main)');
  for (const r of integradas) console.log(`  - ${r}`);
  for (const { rama, pendientes } of conservadas) {
    console.log(`  · se conserva ${rama} (${pendientes} commit(s) fuera de main)`);
  }
}

async function confirmar(total) {
  if (process.env.ERP_CONFIRMO_RAMAS === 'si') return true;
  if (!process.stdin.isTTY) {
    terminar('sin terminal interactiva hay que definir ERP_CONFIRMO_RAMAS=si para borrar.');
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const respuesta = await rl.question(`\n¿Borrar ${total} rama(s)? Escriba BORRAR para confirmar: `);
  rl.close();
  return respuesta.trim() === 'BORRAR';
}

try {
  git('rev-parse', '--git-dir');
} catch {
  terminar('ejecute el script dentro del repositorio.');
}

console.log(`${PREFIJO} git fetch origin --prune`);
try {
  git('fetch', 'origin', '--prune');
} catch (e) {
  terminar(`no se pudo hacer fetch: ${String(e.stderr ?? e.message).trim()}`);
}

const remotas = lineas(git('for-each-ref', '--format=%(refname:lstrip=3)', 'refs/remotes/origin')).filter(
  (r) => !PROTEGIDAS.has(r),
);
const remoto = clasificar(remotas, (r) => `refs/remotes/origin/${r}`);
mostrar('Ramas remotas (origin):', remoto.integradas, remoto.conservadas);

let local = { integradas: [], conservadas: [] };
if (incluirLocales) {
  const actual = git('branch', '--show-current');
  const enWorktree = new Set(
    lineas(git('worktree', 'list', '--porcelain'))
      .filter((l) => l.startsWith('branch refs/heads/'))
      .map((l) => l.slice('branch refs/heads/'.length)),
  );
  const locales = lineas(git('for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads')).filter(
    (r) => !PROTEGIDAS.has(r) && r !== actual && !enWorktree.has(r),
  );
  local = clasificar(locales, (r) => `refs/heads/${r}`);
  mostrar('Ramas locales (sin la actual ni las de otros worktrees):', local.integradas, local.conservadas);
}

const total = remoto.integradas.length + local.integradas.length;
if (total === 0) {
  console.log(`\n${PREFIJO} No hay ramas integradas para borrar.`);
  process.exit(0);
}
if (soloListar) {
  console.log(`\n${PREFIJO} --listar: no se borró nada.`);
  process.exit(0);
}
if (!(await confirmar(total))) {
  console.log(`${PREFIJO} Cancelado: no se borró nada.`);
  process.exit(0);
}

let fallas = 0;
for (const rama of remoto.integradas) {
  try {
    git('push', 'origin', '--delete', rama);
    console.log(`${PREFIJO} borrada origin/${rama}`);
  } catch (e) {
    fallas++;
    console.error(`${PREFIJO} no se pudo borrar origin/${rama}: ${String(e.stderr ?? e.message).trim()}`);
  }
}
for (const rama of local.integradas) {
  try {
    // -D es seguro aquí: ya se comprobó que no tiene commits fuera de origin/main.
    git('branch', '-D', rama);
    console.log(`${PREFIJO} borrada local ${rama}`);
  } catch (e) {
    fallas++;
    console.error(`${PREFIJO} no se pudo borrar ${rama}: ${String(e.stderr ?? e.message).trim()}`);
  }
}
if (fallas > 0) terminar(`${fallas} rama(s) no se pudieron borrar.`);
console.log(`${PREFIJO} OK: ${total} rama(s) borrada(s).`);
