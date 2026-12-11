#!/usr/bin/env node
/**
 * Hook PreToolUse de Claude Code: bloquea el acceso a secretos y la edición de archivos protegidos.
 *
 * - Secretos (.env reales, llaves, certificados privados, credenciales, datos reales de empresa):
 *   no se leen, no se buscan, no se editan y no se nombran en comandos de shell.
 * - Protegidos (lockfiles, .git, node_modules, vendor, config generada): se pueden leer, no editar.
 *
 * Contrato (https://code.claude.com/docs/en/hooks): recibe JSON por stdin; salir con código 2
 * bloquea la herramienta y el texto de stderr le llega a Claude. Código 0: sin objeción.
 *
 * Es una segunda capa: las reglas `permissions.deny` de .claude/settings.json son la primera.
 * La inspección de comandos de shell es heurística (no ve `grep -r x .` ni subprocesos).
 */
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const HERRAMIENTAS_ESCRITURA = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const HERRAMIENTAS_LECTURA = new Set(['Read', 'Grep']);
const HERRAMIENTAS_SHELL = new Set(['Bash', 'PowerShell']);

const EXT_SECRETAS = new Set(['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore', '.ppk']);
const EXT_CERTIFICADOS = new Set(['.crt', '.cer', '.der', '.csr']);
const NOMBRES_SECRETOS = new Set([
  'auth.json',
  '.npmrc',
  '.pgpass',
  '.netrc',
  'credentials.json',
  'id_rsa',
  'id_ecdsa',
  'id_ed25519',
]);
const LOCKFILES = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lockb',
  'bun.lock',
  'composer.lock',
  'deno.lock',
]);
const CARPETAS_SECRETAS = new Set(['secrets', 'secret', '.secrets']);
const CARPETAS_PROTEGIDAS = new Set(['.git', 'node_modules', 'vendor']);
/** Generados por scripts: se regeneran, no se editan a mano. */
const RUTAS_GENERADAS = new Set(['public/app-config.json']);

/** Partes de una ruta en minúsculas y con `/` (Windows no distingue mayúsculas). */
export function partesDeRuta(ruta, raiz) {
  const absoluta = path.resolve(raiz, ruta);
  const relativa = path.relative(raiz, absoluta);
  const base = relativa.startsWith('..') || path.isAbsolute(relativa) ? absoluta : relativa;
  const normalizada = base.replace(/\\/g, '/').toLowerCase();
  const segmentos = normalizada.split('/').filter(Boolean);
  return { normalizada, segmentos, nombre: segmentos.at(-1) ?? '' };
}

/** `.env`, `.env.staging`, `.env*`… pero no `.env.example` ni `.env.staging.example`. */
export function esEnvReal(nombre) {
  return /^\.env($|[.*?[])/.test(nombre) && !nombre.endsWith('.example');
}

/** Motivo por el que el archivo es secreto, o null. */
export function motivoSecreto(nombre, segmentos) {
  if (esEnvReal(nombre)) return 'archivo de entorno con credenciales (.env)';
  if (EXT_SECRETAS.has(path.extname(nombre))) return 'llave privada o almacén de certificados';
  if (NOMBRES_SECRETOS.has(nombre)) return 'archivo de credenciales';
  if (/^serviceaccount.*\.json$/.test(nombre)) return 'credencial de cuenta de servicio';
  if (nombre.endsWith('.empresa.json'))
    return 'datos reales de una empresa (scripts/crear-empresa.mjs)';
  if (segmentos.slice(0, -1).some((s) => CARPETAS_SECRETAS.has(s))) return 'carpeta de secretos';
  return null;
}

/** Motivo por el que el archivo no se edita a mano, o null. */
export function motivoProtegido(nombre, segmentos, normalizada) {
  if (LOCKFILES.has(nombre)) return 'lockfile: cambia solo con el gestor de paquetes y con tu OK';
  if (EXT_CERTIFICADOS.has(path.extname(nombre))) return 'certificado';
  const carpeta = segmentos.slice(0, -1).find((s) => CARPETAS_PROTEGIDAS.has(s));
  if (carpeta) return `carpeta ${carpeta}`;
  if (RUTAS_GENERADAS.has(normalizada)) return 'archivo generado (npm run config:staging)';
  return null;
}

/** Fragmentos de un comando de shell que parecen rutas. */
export function tokensDeComando(comando) {
  return comando
    .split(/[\s'"`=;|&<>(),]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !t.startsWith('-'));
}

/** Evalúa la entrada del hook. Devuelve el motivo del bloqueo o null. */
export function evaluar(entrada, raiz) {
  const herramienta = entrada?.tool_name ?? '';
  const datos = entrada?.tool_input ?? {};

  if (HERRAMIENTAS_SHELL.has(herramienta)) {
    const comando = typeof datos.command === 'string' ? datos.command : '';
    for (const token of tokensDeComando(comando)) {
      const nombre =
        token.replace(/\\/g, '/').split('/').filter(Boolean).at(-1)?.toLowerCase() ?? '';
      const { segmentos } = partesDeRuta(token, raiz);
      const motivo = motivoSecreto(nombre, segmentos);
      if (motivo)
        return `El comando nombra «${token}» (${motivo}). Los secretos no se leen ni se tocan desde Claude: pide al usuario que lo haga.`;
    }
    return null;
  }

  const esEscritura = HERRAMIENTAS_ESCRITURA.has(herramienta);
  const esLectura = HERRAMIENTAS_LECTURA.has(herramienta);
  if (!esEscritura && !esLectura) return null;

  const ruta = datos.file_path ?? datos.notebook_path ?? datos.path;
  if (typeof ruta !== 'string' || ruta.length === 0) return null;

  const { normalizada, segmentos, nombre } = partesDeRuta(ruta, raiz);
  const secreto = motivoSecreto(nombre, segmentos);
  if (secreto)
    return `«${ruta}» es un ${secreto}. Claude no lo lee ni lo edita: pide al usuario que lo haga.`;

  if (esEscritura) {
    const protegido = motivoProtegido(nombre, segmentos, normalizada);
    if (protegido) return `«${ruta}» está protegido (${protegido}). No se edita a mano.`;
  }
  return null;
}

async function leerStdin() {
  let texto = '';
  for await (const trozo of process.stdin) texto += trozo;
  return texto;
}

async function main() {
  const texto = await leerStdin();
  let entrada;
  try {
    entrada = JSON.parse(texto);
  } catch {
    // Falla cerrada: si no se entiende la entrada, no se deja pasar nada sin revisar.
    process.stderr.write(
      'proteger-archivos: la entrada del hook no es JSON válido; se bloquea por seguridad.\n',
    );
    process.exit(2);
  }
  const raiz = process.env.CLAUDE_PROJECT_DIR || entrada.cwd || process.cwd();
  const motivo = evaluar(entrada, raiz);
  if (motivo) {
    process.stderr.write(`Bloqueado por .claude/hooks/proteger-archivos.mjs: ${motivo}\n`);
    process.exit(2);
  }
  process.exit(0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
