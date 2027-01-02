import { describe, expect, it } from 'vitest';

import type { Vencimiento } from '../models/vencimiento.model';
import { construirCinta } from './cinta-vencimientos.presenter';
import { presentarVencimientos } from './vencimientos-vista.presenter';

const HOY = '2027-01-02';
const item = (id: string, fecha: string, datos: Partial<Vencimiento> = {}): Vencimiento => ({
  id,
  fecha,
  titulo: id,
  detalle: '',
  tipo: 'Contrato',
  listo: false,
  ruta: '/x',
  queryParams: {},
  estado: 'a-tiempo',
  ...datos,
});
const cinta = (items: Vencimiento[], conNomina = true) =>
  construirCinta(presentarVencimientos(items, HOY), HOY, conNomina);
const previred = (listo: boolean) =>
  item('previred-2026-12', '2027-01-13', {
    titulo: 'Pagar Previred de diciembre',
    tipo: 'Declaración',
    mensual: { obligacion: 'previred', periodo: '2026-12' },
    listo,
  });

describe('construirCinta', () => {
  it('va día por día, sin saltos, con hoy marcado una vez', () => {
    const { dias } = cinta([]);
    expect(dias[0].fecha.slice(8)).toBe('01');
    expect(dias.filter(({ hoy }) => hoy).map(({ fecha }) => fecha)).toEqual([HOY]);
    expect(new Set(dias.map(({ fecha }) => fecha)).size).toBe(dias.length);
    expect(dias.find(({ fecha }) => fecha === '2027-01-01')?.libre).toBe(true);
  });

  it('marca lo que vence por ley aunque el mes no se haya abierto', () => {
    const dia = (conNomina: boolean) =>
      cinta([], conNomina).dias.find(({ fecha }) => fecha === '2027-02-13')!;
    expect(dia(true)).toMatchObject({ hito: true, collar: null });
    expect(dia(true).ayuda).toContain('todavía no se abre');
    expect(dia(false).hito).toBe(false);
  });

  it('lo cumplido no cuelga puntos', () => {
    const dia = (listo: boolean) =>
      cinta([previred(listo)]).dias.find(({ fecha }) => fecha === '2027-01-13')!;
    expect(dia(true)).toMatchObject({ cumplido: true, collar: null, pie: 'Previred' });
    expect(dia(false).cumplido).toBe(false);
    expect(dia(false).collar).toMatchObject({ total: 1, yTotal: null, personas: [] });
    expect(dia(false).collar!.empresa).toHaveLength(1);
  });

  it('con pocos hay un punto por plazo; con muchos, una barra con el número', () => {
    const contratos = (n: number) =>
      cinta(Array.from({ length: n }, (_, i) => item(`contrato-${i}`, '2027-01-20')));
    const collar = (n: number) =>
      contratos(n).dias.find(({ fecha }) => fecha === '2027-01-20')!.collar!;
    expect(collar(5).personas).toHaveLength(5);
    expect(collar(5).yTotal).not.toBeNull();
    expect(collar(900)).toMatchObject({ personas: [], total: 900 });
    expect(collar(900).barra).not.toBeNull();
    expect(contratos(900).alto).toBeLessThan(160);
  });

  it('alcanza hasta el atraso más antiguo y el plazo más lejano', () => {
    const { dias } = cinta([item('a-1', '2026-03-10'), item('b-1', '2027-06-20')]);
    expect(dias[0].fecha).toBe('2026-03-01');
    expect(dias.find(({ fecha }) => fecha === '2026-03-10')).toMatchObject({ antes: true });
    expect(dias.some(({ fecha }) => fecha === '2027-06-20')).toBe(true);
  });
});
