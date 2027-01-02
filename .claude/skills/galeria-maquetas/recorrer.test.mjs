// node --test .claude/skills/galeria-maquetas/recorrer.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'recorrer-'));
after(() => fs.rmSync(carpeta, { recursive: true, force: true }));

function recorrer(archivo, ...opciones) {
  const salida = path.join(carpeta, path.basename(archivo, '.html'));
  const r = spawnSync(
    process.execPath,
    [path.join(aqui, 'recorrer.mjs'), archivo, '--salida', salida, ...opciones],
    { encoding: 'utf8' },
  );
  return { codigo: r.status, texto: r.stdout + r.stderr, salida };
}

function pagina(nombre, estados, cuerpo) {
  const ruta = path.join(carpeta, nombre);
  const atributo = estados ? ` data-estados="${estados}"` : '';
  fs.writeFileSync(
    ruta,
    `<!doctype html><html lang="es"${atributo}><meta charset="utf-8"><title>x</title><body>${cuerpo}</body></html>`,
  );
  return ruta;
}

test('la base y todos los ejemplos quedan sin nada por corregir', () => {
  const ejemplos = fs.readdirSync(path.join(aqui, 'ejemplos')).map((e) => path.join('ejemplos', e));
  for (const archivo of ['base.html', ...ejemplos]) {
    const r = recorrer(path.join(aqui, archivo));
    assert.equal(r.codigo, 0, `${archivo}\n${r.texto}`);
  }
});

test('avisa de un estado que no está dibujado', () => {
  const r = recorrer(pagina('igual.html', 'inicial error', '<p>Hola</p>'));
  assert.equal(r.codigo, 1);
  assert.match(r.texto, /se ve igual que «inicial»/);
});

test('avisa de errores de JavaScript y de lo que se pide afuera', () => {
  const cuerpo =
    '<p>Hola</p><img alt="" src="https://ejemplo.invalid/a.png"><script>falta()</script>';
  const r = recorrer(pagina('rota.html', 'inicial', cuerpo));
  assert.equal(r.codigo, 1);
  assert.match(r.texto, /error de JavaScript: .*falta/);
  assert.match(r.texto, /pide algo de afuera: https:\/\/ejemplo\.invalid/);
});

test('deja una lámina por tamaño y los cuadros de la animación', () => {
  const cuerpo =
    '<button style="min-height:44px" onclick="this.animate([{opacity:0},{}],400)">Abrir</button>';
  const ruta = pagina('cuadros.html', 'inicial', cuerpo);
  const r = recorrer(ruta, '--cuadros', 'button', '--tamano', 'celular');
  assert.ok(fs.existsSync(path.join(r.salida, 'cuadros.png')), r.texto);
  const t = recorrer(ruta);
  for (const f of ['lamina-pc', 'lamina-tableta', 'lamina-celular'])
    assert.ok(fs.existsSync(path.join(t.salida, `${f}.png`)), `${f}\n${t.texto}`);
});

test('sin estados anotados, lo dice y no aprueba', () => {
  const r = recorrer(pagina('sin.html', '', '<p>Hola</p>'));
  assert.equal(r.codigo, 2);
  assert.match(r.texto, /data-estados/);
});
