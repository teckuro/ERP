// node --test .claude/skills/galeria-maquetas/uso.test.mjs
// Cada ejemplo se usa como lo haría una persona. Sirve de modelo para probar una maqueta.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(process.cwd(), 'x.js'))('playwright');
let navegador;
before(async () => {
  const propio = fs.existsSync(chromium.executablePath());
  navegador = await chromium.launch(propio ? {} : { executablePath: '/opt/pw-browsers/chromium' });
});
after(() => navegador.close());

/** Abre un ejemplo en un estado. Cualquier error de JavaScript hace fallar la prueba al cerrar. */
async function usar(ejemplo, estado, pasos, [width, height] = [1366, 768]) {
  const pagina = await navegador.newPage({ viewport: { width, height } });
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(e.message));
  const archivo = pathToFileURL(path.join(aqui, 'ejemplos', `${ejemplo}.html`)).href;
  await pagina.goto(`${archivo}#${estado}`);
  await pasos(pagina);
  assert.deepEqual(errores, []);
  await pagina.close();
}
const conFoco = (pagina, selector) =>
  pagina.evaluate((s) => document.activeElement?.matches(s) ?? false, selector);

test('listado: cerrar el detalle devuelve al mismo lugar', () =>
  usar('listado', 'inicial', async (p) => {
    const filas = p.locator('.filas');
    await filas.evaluate((e) => (e.scrollTop = 4000));
    await p.locator('.fila .nombre button').nth(8).click();
    await p.locator('#lado dl').waitFor();
    assert.equal(await filas.evaluate((e) => e.scrollTop), 4000);
    await p.keyboard.press('Escape');
    await p.locator('#lado').waitFor({ state: 'hidden' });
    await p.waitForTimeout(100);
    assert.ok(await conFoco(p, '.nombre button'), 'el foco no volvió a la fila');
  }));

test('listado: dibuja pocas filas aunque haya miles', () =>
  usar('listado', 'inicial', async (p) => {
    await p.locator('.filas').evaluate((e) => (e.scrollTop = e.scrollHeight));
    await p.waitForTimeout(100);
    assert.ok((await p.locator('.filas .fila').count()) < 40);
  }));

test('listado: filtrar, elegir todos y volver a ver todo', () =>
  usar('listado', 'filtros', async (p) => {
    await p.getByLabel('No alcanza a llegar').check();
    assert.equal(await p.locator('.filas .fila').count(), 6);
    await p.locator('.filas input').first().check();
    await p.getByText('Elegir los 6').click();
    assert.match(await p.locator('.varios').textContent(), /6 elegidos/);
    await p.locator('#buscar').fill('zzz');
    await p.getByText('Ver todos').click();
    assert.ok((await p.locator('.filas .fila').count()) > 6);
  }));

for (const tamano of [
  [1366, 768],
  [390, 844],
])
  test(`trámite: equivocarse, corregir y terminar en ${tamano[0]}`, () =>
    usar(
      'tramite',
      'inicial',
      async (p) => {
        await p.getByText('Guardar conteo').click();
        assert.match(await p.locator('#ayuda').textContent(), /Escriba un número/);
        assert.ok(await conFoco(p, '#cajas'));
        await p.locator('#cajas').fill('1.100');
        await p.keyboard.press('Enter');
        await p.getByText('Faltan 100 cajas').waitFor();
        await p.getByText('Contar de nuevo').click();
        await p.locator('#cajas').fill('1200');
        await p.keyboard.press('Enter');
        await p.getByText('Llegó completo').waitFor();
      },
      tamano,
    ));

test('formulario: el error lleva al campo, y descartar recupera lo guardado', () =>
  usar('formulario', 'inicial', async (p) => {
    await p.locator('#peso').fill('');
    await p.getByText('Guardar', { exact: true }).click();
    assert.ok(await conFoco(p, '#peso'));
    await p.locator('#peso').fill('20');
    await p.locator('#correo').fill('a@b.cl');
    assert.match(await p.locator('#cambios').textContent(), /2 cambios/);
    await p.keyboard.press('Enter');
    await p.getByText('Ficha guardada').waitFor();
    await p.getByText('Gato').click();
    await p.getByText('Descartar').click();
    assert.ok(await p.locator('[value=Perro]').isChecked());
  }));

test('resumen: las causas suman la diferencia, y se abren', () =>
  usar('resumen', 'inicial', async (p) => {
    const numero = (t) => Number(t.replace('−', '-').replace(/[^\d-]/g, ''));
    const [antes, ...resto] = (await p.locator('.escalera .cifra').allTextContents()).map(numero);
    const ahora = resto.pop();
    assert.equal(
      resto.reduce((a, b) => a + b, antes),
      ahora,
    );
    await p.locator('[data-causa="1"]').click();
    await p.getByText('Horno nuevo, +').waitFor();
    await p.locator('#antes').click();
    await p.getByText('Se ahorraron').waitFor();
    assert.ok(await p.locator('#antes').isDisabled());
  }));

test('turnos: resolver un choque y deshacerlo', () =>
  usar('turnos', 'choque', async (p) => {
    await p.getByText('Pasar a Sala Chica').click();
    await p.getByText('Dúo Salvia quedó en Sala Chica').waitFor();
    await p.waitForTimeout(400); // El viaje tapa los clics mientras dura.
    await p.getByText('Deshacer').click();
    await p.getByText('Dúo Salvia choca con').waitFor();
  }));
