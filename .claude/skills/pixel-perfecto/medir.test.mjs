// node --test .claude/skills/pixel-perfecto/medir.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const carpeta = path.dirname(fileURLToPath(import.meta.url));

function medir(...argumentos) {
  const r = spawnSync(process.execPath, [path.join(carpeta, 'medir.mjs'), ...argumentos], {
    encoding: 'utf8',
  });
  return { codigo: r.status, error: r.stderr, resultados: r.stdout ? JSON.parse(r.stdout) : [] };
}
const reglas = (resultado, nivel) =>
  new Set(resultado.medida.hallazgos.filter((h) => h.nivel === nivel).map((h) => h.regla));

test('encuentra los errores plantados en el ejemplo de antes', () => {
  const { codigo, resultados } = medir(path.join(carpeta, 'ejemplos/antes.html'), '--json');
  assert.equal(codigo, 1);
  const [pc, celular] = resultados;
  for (const regla of [
    'borde izquierdo',
    'alto de controles',
    'encabezado',
    'cifras',
    'contraste',
    'foco',
  ]) {
    assert.ok(reglas(pc, 'debe').has(regla), regla);
  }
  for (const regla of ['espacios fuera de la escala', 'letra chica', 'movimiento']) {
    assert.ok(reglas(pc, 'conviene').has(regla), regla);
  }
  assert.ok(reglas(celular, 'debe').has('desborde'));
});

test('el ejemplo de después queda sin observaciones', () => {
  const { codigo, resultados } = medir(path.join(carpeta, 'ejemplos/despues.html'), '--json');
  assert.equal(codigo, 0);
  assert.deepEqual(
    resultados.flatMap((r) => r.medida.hallazgos),
    [],
  );
});

test('avisa con código 2 si no puede medir', () => {
  assert.equal(medir('no-existe.html').codigo, 2);
  assert.equal(medir(path.join(carpeta, 'ejemplos/despues.html'), '--zona', '.no-esta').codigo, 2);
});
