// node --test .claude/skills/pixel-perfecto/medir.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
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
  const [pc, , celular] = resultados;
  for (const regla of [
    'borde izquierdo',
    'alto de controles',
    'encabezado',
    'cifras',
    'contraste',
    'sin nombre',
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

test('ve una columna tapada, un aviso repetido y una línea larga', () => {
  const carpetaTemporal = fs.mkdtempSync(path.join(os.tmpdir(), 'medir-'));
  const archivo = path.join(carpetaTemporal, 'tabla.html');
  const fila = `<tr><td>Una persona</td><td><b style="color:#a14a00">Falta la firma</b></td><td>$12.500</td><td class="fija"><button>Ver</button></td></tr>`;
  fs.writeFileSync(
    archivo,
    `<!doctype html><meta name="viewport" content="width=device-width"><style>
      div { width: 340px; overflow-x: auto } table { width: 420px } td { white-space: nowrap }
      .fija { position: sticky; right: 0; background: #fff; width: 90px }
    </style><p>${'Texto corrido para leer. '.repeat(40)}</p>
    <div><table><thead><tr><th>Nombre</th><th>Aviso</th><th>Total</th><th>Acciones</th></tr></thead>
    <tbody>${fila.repeat(8)}</tbody></table></div>`,
  );
  try {
    const { codigo, resultados } = medir(archivo, '--tamanos', '1366x768', '--json');
    assert.equal(codigo, 1);
    assert.ok(reglas(resultados[0], 'debe').has('columna tapada'));
    assert.ok(reglas(resultados[0], 'conviene').has('aviso repetido'));
    assert.ok(reglas(resultados[0], 'conviene').has('líneas largas'));
  } finally {
    fs.rmSync(carpetaTemporal, { recursive: true });
  }
});
