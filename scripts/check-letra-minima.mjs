/**
 * Falla si algún texto de la app se declara con menos de 12 px (D4).
 * 1rem = 15 px. No revisa el documento de la liquidación: es una hoja impresa y calza en una página.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const MINIMO_PX = 12;
const PX_POR_REM = 15;
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const EXCLUIDOS = ['documento-liquidacion-sheet/', '.spec.ts'];

const DECLARACION =
  /(?:font-size|--[\w-]*(?:text-(?:xs|sm|md)|font-size)|--(?:erp-)?text-[\w-]+)\s*:\s*(?:var\([^,()]+,\s*)?(\d*\.?\d+)(px|rem)|text-\[(\d*\.?\d+)(px|rem)\]/g;

export function letrasChicas(texto) {
  return texto.split(/\r?\n/).flatMap((linea, i) =>
    [...linea.matchAll(DECLARACION)]
      .filter((m) => {
        const valor = Number(m[1] ?? m[3]) * ((m[2] ?? m[4]) === 'rem' ? PX_POR_REM : 1);
        // 0 esconde el texto a propósito.
        return valor > 0 && valor < MINIMO_PX;
      })
      .map((m) => ({ linea: i + 1, texto: m[0] })),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hallazgos = readdirSync(join(RAIZ, 'src'), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(css|html|ts)$/.test(f.name))
    .map((f) => relative(RAIZ, join(f.parentPath, f.name)).replaceAll('\\', '/'))
    .filter((ruta) => !EXCLUIDOS.some((parte) => ruta.includes(parte)))
    .flatMap((ruta) =>
      letrasChicas(readFileSync(join(RAIZ, ruta), 'utf8')).map(
        (h) => `  ${ruta}:${h.linea}  ${h.texto}`,
      ),
    );
  if (hallazgos.length) {
    console.error(`✗ ${hallazgos.length} texto(s) con menos de ${MINIMO_PX} px (0.8rem):`);
    console.error(hallazgos.join('\n'));
    process.exit(1);
  }
  console.log(`✓ Ningún texto de la app baja de ${MINIMO_PX} px.`);
}
