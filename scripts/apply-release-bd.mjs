// Aplica en PRODUCCIÓN las migraciones del release, en orden. Primero mire el estado:
//
//   npm run estado:release-bd        (solo lectura)
//
//   PowerShell: $env:ERP_CONFIRMO_PROD='si'; npm run apply:release-bd
//   bash:       ERP_CONFIRMO_PROD=si npm run apply:release-bd
//
// La lista está en scripts/lib/release-bd.mjs. Cada migración va en su propia transacción, con su
// comprobación y su registro en supabase_migrations.schema_migrations. Si una falla, esa no deja
// nada, las siguientes no corren y se puede repetir: las que ya están no se vuelven a aplicar.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarProduccion } from './lib/produccion.mjs';
import {
  MIGRACIONES,
  archivoDe,
  decidirPaso,
  sqlAplicar,
  sqlEstado,
  sqlRegistrar,
} from './lib/release-bd.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PREFIJO = '[apply release]';
const TEXTO_PASO = {
  lista: 'aplicada',
  registrar: 'aplicada, sin registrar',
  aplicar: 'FALTA',
  revisar: 'REVISAR: registrada, pero su cambio no está',
};

/** El error de psql sin avisos (NOTICE), URL ni valores entre comillas. */
const limpiar = (texto) =>
  texto
    .split(/\r?\n/)
    .filter((linea) => !linea.includes('NOTICE:'))
    .join('\n')
    .replace(/postgres(ql)?:\/\/\S+/gi, 'postgresql://***')
    .replace(/"[^"]*"/g, '"***"')
    .trim();

function terminar(mensaje) {
  console.error(`${PREFIJO} FAIL: ${mensaje}`);
  process.exit(1);
}

function psql(dbUrl, sql) {
  const r = spawnSync('psql', [dbUrl, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PGCLIENTENCODING: 'UTF8' },
    input: sql,
  });
  if (r.error) terminar(`no se pudo ejecutar psql (${r.error.code ?? 'error'})`);
  if (r.status !== 0) terminar(limpiar(r.stderr) || 'psql terminó con error');
  return r.stdout.trim();
}

function leerEstado(dbUrl) {
  const salida = psql(dbUrl, `BEGIN TRANSACTION READ ONLY;\n${sqlEstado()}\nROLLBACK;\n`);
  const filas = new Map(
    salida.split(/\r?\n/).map((fila) => {
      const [version, registrada, presente] = fila.split('|');
      return [version, { registrada: registrada === '1', presente: presente === '1' }];
    }),
  );
  return MIGRACIONES.map((migracion) => {
    const estado = filas.get(migracion.version);
    if (!estado) terminar(`no se pudo leer el estado de ${migracion.nombre}`);
    return { migracion, paso: decidirPaso(estado) };
  });
}

function mostrar(estado) {
  for (const { migracion, paso } of estado) {
    console.log(`  ${migracion.nombre.padEnd(42)} ${TEXTO_PASO[paso]}`);
  }
}

function main() {
  const args = process.argv.slice(2);
  const soloEstado = args.includes('--estado');
  if (args.some((arg) => arg !== '--estado')) terminar('la única opción es --estado.');
  if (!soloEstado && process.env.ERP_CONFIRMO_PROD !== 'si') {
    terminar('producción exige ERP_CONFIRMO_PROD=si.');
  }

  let dbUrl;
  try {
    ({ dbUrl } = cargarProduccion(root));
  } catch (error) {
    terminar(error.message);
  }

  const estado = leerEstado(dbUrl);
  console.log(`${PREFIJO} Estado en PRODUCCIÓN:`);
  mostrar(estado);
  if (soloEstado) return;

  if (estado.some(({ paso }) => paso === 'revisar')) {
    terminar('hay migraciones por revisar. No se aplicó nada.');
  }

  for (const { migracion, paso } of estado) {
    if (paso === 'lista') continue;
    if (paso === 'registrar') {
      psql(dbUrl, sqlRegistrar(migracion.version));
      console.log(`${PREFIJO} ${migracion.nombre}: ya estaba, quedó registrada.`);
      continue;
    }
    const archivo = path.join(root, 'supabase', 'migrations', archivoDe(migracion));
    psql(dbUrl, sqlAplicar(migracion, fs.readFileSync(archivo, 'utf8')));
    console.log(`${PREFIJO} ${migracion.nombre}: aplicada y registrada.`);
  }

  if (leerEstado(dbUrl).some(({ paso }) => paso !== 'lista')) {
    terminar('quedaron migraciones sin aplicar. Corra npm run estado:release-bd.');
  }
  console.log(`${PREFIJO} OK: las ${MIGRACIONES.length} migraciones están en producción.`);
}

main();
