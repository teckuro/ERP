import { describe, expect, it } from 'vitest';

import {
  altoTexto,
  alturaEn,
  anchoTexto,
  crearLadera,
  puntoDelDia,
  trazoDias,
  trazoFilo,
  trazoGrabado,
  ubicarHoy,
  ubicarPlazos,
} from './acceso-ladera.rules';
import { plazosDelMes } from './plazos-mes.rules';

const TAMANOS = [
  [360, 640],
  [360, 740],
  [390, 844],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
] as const;

const plazo = (dia: number, ...rotulos: string[]) => ({ dia, rotulos, detalle: '' });

describe('crearLadera', () => {
  it.each(TAMANOS)('en %i × %i es plana al comienzo y sube hacia fin de mes', (ancho, alto) => {
    const ladera = crearLadera(ancho, alto, 31);
    expect(puntoDelDia(ladera, 1).y).toBe(ladera.suelo);
    expect(puntoDelDia(ladera, 29).y).toBeLessThan(puntoDelDia(ladera, 22).y);
    expect(alturaEn(ladera, ancho)).toBeCloseTo(ladera.cima);
    expect(ladera.cima).toBeLessThan(ladera.suelo);
  });

  it('en celular sube menos si la pantalla es corta o el formulario es largo', () => {
    const subida = (alto: number, baja = false) => {
      const ladera = crearLadera(390, alto, 31, baja);
      return ladera.suelo - ladera.cima;
    };
    expect(subida(640)).toBeLessThan(subida(844));
    expect(subida(844, true)).toBeLessThan(subida(640));
  });
});

describe('trazos', () => {
  const ladera = crearLadera(1366, 768, 31);

  it('el filo es una sola línea y el grabado, muchas; ninguno con números inválidos', () => {
    expect(trazoFilo(ladera).match(/M/g)).toHaveLength(1);
    expect(trazoGrabado(ladera).match(/M/g)).toHaveLength(56);
    expect(trazoFilo(ladera) + trazoGrabado(ladera)).not.toMatch(/NaN|Infinity/);
  });

  it('marca un día por vez y nada si el tramo está vacío', () => {
    expect(trazoDias(ladera, 1, 8).match(/M/g)).toHaveLength(8);
    expect(trazoDias(ladera, 32, 31)).toBe('');
  });
});

describe('ubicarPlazos', () => {
  const ladera = crearLadera(390, 844, 30);

  it('destaca solo el próximo, contando el de hoy', () => {
    const plazos = [plazo(13, 'A'), plazo(22, 'B'), plazo(29, 'C')];
    const proximos = (hoy: number) =>
      ubicarPlazos(ladera, plazos, hoy)
        .filter(({ proximo }) => proximo)
        .map(({ dia }) => dia);
    expect(proximos(1)).toEqual([13]);
    expect(proximos(22)).toEqual([22]);
    expect(proximos(30)).toEqual([]);
  });

  it('baja con una guía el texto que toparía con el del plazo siguiente', () => {
    const [lejos, pegado, ultimo] = ubicarPlazos(
      ladera,
      [plazo(13, 'Previred'), plazo(26, 'Libro DT'), plazo(28, 'Sueldos')],
      1,
    );
    expect(lejos.guia).toBe(0);
    expect(ultimo.guia).toBe(0);
    expect(pegado.guia).toBeGreaterThan(0);
    expect(pegado.textoY).toBeGreaterThanOrEqual(ultimo.textoY + altoTexto(ultimo));
  });
});

describe('ubicarHoy', () => {
  const ladera = crearLadera(390, 844, 31);
  const plazos = [plazo(13, 'A')];

  it('no se dibuja el día de un plazo y va sin rótulo si está pegado a uno', () => {
    expect(ubicarHoy(ladera, plazos, 13)).toBeNull();
    expect(ubicarHoy(ladera, plazos, 12)?.conRotulo).toBe(false);
    expect(ubicarHoy(ladera, plazos, 5)).toMatchObject({ conRotulo: true, enSubida: false });
    expect(ubicarHoy(ladera, plazos, 20)?.enSubida).toBe(true);
  });
});

it.each(TAMANOS.flatMap((tamano) => [[...tamano, false] as const, [...tamano, true] as const]))(
  'en %i × %i (baja: %s), durante diez años, ningún texto topa con otro ni sale de la pantalla',
  (ancho, alto, baja) => {
    for (let mes = 0; mes < 120; mes++) {
      const fecha = new Date(Date.UTC(2026, mes, 1)).toISOString().slice(0, 10);
      const { diasDelMes, plazos } = plazosDelMes(fecha);
      const ubicados = ubicarPlazos(crearLadera(ancho, alto, diasDelMes, baja), plazos, 1);
      for (const [i, uno] of ubicados.entries()) {
        expect(uno.textoX + anchoTexto(uno), fecha).toBeLessThanOrEqual(ancho);
        expect(uno.textoY + altoTexto(uno), fecha).toBeLessThanOrEqual(alto);
        for (const otro of ubicados.slice(i + 1)) {
          const separados =
            uno.textoX + anchoTexto(uno) <= otro.textoX ||
            otro.textoY + altoTexto(otro) <= uno.textoY ||
            uno.textoY + altoTexto(uno) <= otro.textoY;
          expect(separados, `${fecha}: ${uno.dia} y ${otro.dia}`).toBe(true);
        }
      }
    }
  },
);
