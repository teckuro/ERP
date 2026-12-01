// Crea una empresa lista para operar a partir de un JSON, con su administrador, en una transacción.
//
//   npm run empresa:crear -- dev datos.empresa.json              → simula: hace todo y revierte
//   npm run empresa:crear -- dev datos.empresa.json --aplicar    → crea
//   npm run empresa:crear -- prod datos.empresa.json --aplicar   → crea en PRODUCCIÓN (ERP_CONFIRMO_PROD=si)
//   npm run empresa:verificar -- dev|prod                        → solo lectura
//
// Formato de los datos: scripts/ejemplos/empresa.ejemplo.json. Guía: guias/crear-empresa.md.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';

import { prepararAltaEmpresa } from './lib/empresa-alta.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AMBIENTES = {
  dev: { archivo: '.env.staging', variable: 'STAGING_DB_URL', nombre: 'DEV (erp-staging)' },
  prod: { archivo: '.env', variable: 'SUPABASE_DB_URL', nombre: 'PRODUCCIÓN' },
};

function terminar(mensaje) {
  console.error(`✗ ${mensaje}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const opciones = args.filter((a) => a.startsWith('--'));
const [ambienteArg, archivo, ...sobrantes] = args.filter((a) => !a.startsWith('--'));
const verificar = opciones.includes('--verificar');
const aplicar = opciones.includes('--aplicar');
const ambiente = AMBIENTES[ambienteArg];

const desconocida = opciones.find((o) => o !== '--verificar' && o !== '--aplicar');
if (desconocida) terminar(`Opción desconocida: ${desconocida}`);
if (!ambiente || sobrantes.length || (verificar ? archivo || aplicar : !archivo)) {
  terminar('Uso: crear-empresa.mjs <dev|prod> <datos.json> [--aplicar]  |  crear-empresa.mjs <dev|prod> --verificar');
}

if (ambienteArg === 'prod' && !verificar) {
  // La simulación escribe y revierte (consume secuencias y bloquea): en producción no se hace.
  if (!aplicar) terminar('En producción no se simula. Simule en dev y luego use --aplicar.');
  if (process.env.ERP_CONFIRMO_PROD !== 'si') terminar('Producción exige ERP_CONFIRMO_PROD=si.');
}

let datos = null;
if (!verificar) {
  let entrada;
  try {
    entrada = JSON.parse(readFileSync(resolve(archivo), 'utf8').replace(/^﻿/, ''));
  } catch (error) {
    terminar(`No se pudo leer ${archivo}: ${error.message}`);
  }
  const resultado = prepararAltaEmpresa(entrada);
  if (resultado.errores.length) terminar(`Datos inválidos:\n  - ${resultado.errores.join('\n  - ')}`);
  datos = resultado.datos;
}

loadEnv({ path: resolve(RAIZ, ambiente.archivo), quiet: true });
const url = process.env[ambiente.variable]?.trim();
if (!url) terminar(`Falta ${ambiente.variable} en ${ambiente.archivo}.`);

const leerSql = (nombre) => readFileSync(resolve(RAIZ, 'scripts/sql', nombre), 'utf8');
let sql;
if (verificar) {
  sql = `begin transaction read only;\n${leerSql('verificar-empresas.sql')}\nrollback;\n`;
} else {
  // En base64: ningún dato del JSON se interpreta como SQL ni depende de la codificación de la consola.
  const base64 = Buffer.from(JSON.stringify(datos), 'utf8').toString('base64');
  sql = [
    'begin;',
    "set local lock_timeout = '5s';",
    "set local statement_timeout = '30s';",
    `do $datos$ begin perform set_config('erp.alta_empresa', convert_from(decode('${base64}', 'base64'), 'UTF8'), true); end $datos$;`,
    leerSql('crear-empresa.sql'),
    aplicar ? 'commit;' : 'rollback;',
    '',
  ].join('\n');
}

console.error(`→ ${ambiente.nombre}${verificar ? ' (solo lectura)' : aplicar ? '' : ' (simulación: se revierte)'}`);
const psql = spawnSync('psql', [url, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
  input: sql,
  encoding: 'utf8',
  env: { ...process.env, PGCLIENTENCODING: 'UTF8' },
});
if (psql.error) terminar(`No se pudo ejecutar psql: ${psql.error.code ?? 'error'}`);

// Igual que db.mjs: los errores no muestran URL ni valores entre comillas. Tampoco el DETAIL ni el
// contexto, que pueden traer datos de la fila.
const errores = psql.stderr
  .split(/\r?\n/)
  .filter((linea) => /ERROR|FATAL|error:/.test(linea))
  .map((linea) => linea.replace(/postgres(ql)?:\/\/\S+/gi, 'postgresql://***').replace(/"[^"]*"/g, '"***"'));
process.stdout.write(psql.stdout);
if (psql.status !== 0) terminar(errores.join('\n') || 'psql terminó con error.');

if (verificar) console.log('✓ Todos los usuarios tienen empresa y todas las empresas están completas.');
else if (aplicar) console.log('✓ Empresa creada. El administrador define su clave en «Recuperar contraseña» (si ya tenía sesión, debe volver a entrar).');
else console.log('✓ Simulación correcta: no se guardó nada. Agregue --aplicar para crearla.');
