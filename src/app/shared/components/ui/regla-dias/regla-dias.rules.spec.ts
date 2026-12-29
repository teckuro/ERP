import { describe, expect, it } from 'vitest';

import {
  columnaDe,
  DIAS_REGLA,
  diasDeRegla,
  mesesDeRegla,
  textoRegla,
  type MarcaRegla,
} from './regla-dias.rules';

const HOY = '2026-12-29';
const marca = (fecha: string, etiqueta: string): MarcaRegla => ({
  fecha,
  etiqueta,
  detalle: `Vence ${etiqueta}`,
});
const SUELDOS = marca('2026-12-31', 'Sueldos');
const compacta = { compacta: true, hasta: null };

describe('regla de días', () => {
  it('muestra 35 días desde hoy, con feriados y fines de semana aparte', () => {
    const dias = diasDeRegla(HOY, [], { compacta: false, hasta: null });
    expect(dias).toHaveLength(DIAS_REGLA);
    expect(dias.slice(0, 5).map((d) => [d.numero, d.pie, d.libre])).toEqual([
      [29, 'hoy', false],
      [30, 'mi', false],
      [31, 'ju', false],
      [1, 'vi', true],
      [2, 'sá', true],
    ]);
  });

  it('pinta el tramo hasta el plazo destacado, sin contar hoy', () => {
    const dias = diasDeRegla(HOY, [SUELDOS], { compacta: false, hasta: SUELDOS.fecha });
    expect(dias.filter((d) => d.tramo).map((d) => d.numero)).toEqual([30, 31]);
    expect(dias[2]).toMatchObject({ marca: true, pie: 'ju', detalle: 'Vence Sueldos' });
  });

  it('compacta nombra los plazos y no los encima', () => {
    const dias = diasDeRegla(HOY, [SUELDOS, marca('2027-01-02', 'Contrato')], compacta);
    expect(dias[2].pie).toBe('Sueldos');
    expect(dias[4]).toMatchObject({ marca: true, pie: '' });
    expect(dias[1].pie).toBe('');
  });

  it('mañana el nombre crece hacia la derecha para no tapar «hoy»', () => {
    const manana = [marca('2026-12-30', 'Previred')];
    expect(diasDeRegla(HOY, manana, compacta)[1].lado).toBe('inicio');
    expect(diasDeRegla(HOY, [marca('2027-02-01', 'Libro')], compacta)[34].lado).toBe('fin');
    expect(diasDeRegla(HOY, manana, { compacta: false, hasta: null })[1].lado).toBe('centro');
  });

  it('un plazo que vence hoy se marca y sigue diciendo «hoy»', () => {
    const [hoy] = diasDeRegla(HOY, [marca(HOY, 'Previred')], compacta);
    expect(hoy).toMatchObject({ marca: true, pie: 'hoy', detalle: 'Vence Previred' });
  });

  it('junta en un día los plazos que coinciden', () => {
    const dias = diasDeRegla(HOY, [SUELDOS, marca(SUELDOS.fecha, 'Contrato')], compacta);
    expect(dias[2].detalle).toBe('Vence Sueldos · Vence Contrato');
  });

  it('nombra los meses que caben y agrega el año si cambia', () => {
    expect(mesesDeRegla(HOY).map((m) => [m.nombre, m.dias])).toEqual([
      ['', 3],
      ['Enero 2027', 31],
      ['', 1],
    ]);
    expect(mesesDeRegla('2026-10-05').map((m) => m.nombre)).toEqual(['Octubre', 'Noviembre']);
  });

  it('ubica la columna y descarta lo que queda fuera', () => {
    expect(columnaDe(HOY, HOY)).toBe(0);
    expect(columnaDe(HOY, '2027-02-01')).toBe(34);
    expect(columnaDe(HOY, '2027-02-02')).toBeNull();
    expect(columnaDe(HOY, '2026-12-28')).toBeNull();
  });

  it('se lee como texto', () => {
    expect(textoRegla(null)).toContain('revisando');
    expect(textoRegla([])).toContain('sin plazos');
    expect(textoRegla([SUELDOS])).toBe('Calendario de plazos. Vence Sueldos, 31-12.');
  });
});
