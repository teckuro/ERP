import { describe, expect, it } from 'vitest';

import type {
  NominaParametrosResumen,
  ParametroResumenItem,
  ParametrosResumenValores,
} from '../models/nomina-parametros-resumen.models';
import { construirFilasParametros } from './nomina-parametros-lista.presenter';

const VALORES: ParametrosResumenValores = {
  uf: 39842.16,
  utm: 69889,
  sueldoMinimo: 539000,
  topeAfpUf: 90,
  topeCesantiaUf: 135.2,
  administradoras: 7,
  tramosAsignacion: 4,
};
const item = (o: Partial<ParametroResumenItem>): ParametroResumenItem =>
  ({
    id: 'x',
    label: 'Salud',
    estado: 'ok',
    detalle: 'Falta la tasa',
    ...o,
  }) as ParametroResumenItem;
const resumen = (
  items: ParametroResumenItem[],
  valores: ParametrosResumenValores | undefined = VALORES,
) =>
  ({ areas: [{ id: 'catalogosPrevisionales', items }], valores }) as unknown as Pick<
    NominaParametrosResumen,
    'areas' | 'valores'
  >;

describe('construirFilasParametros', () => {
  it('sin resumen no muestra filas', () => {
    expect(construirFilasParametros(null)).toEqual([]);
  });

  it('nombra los valores del mes cuando está verificado', () => {
    const filas = construirFilasParametros(resumen([item({})]));
    expect(filas).toHaveLength(10);
    expect(filas[1].detalle).toBe('UF $39.842,16, UTM $69.889 y sueldo mínimo $539.000');
    expect(filas[2].detalle.replace(/\u00a0/g, ' ')).toBe(
      '90,0 UF para AFP y salud, 135,2 UF para cesantía',
    );
    expect(filas.every((f) => f.estadoTexto === 'Verificado')).toBe(true);
  });

  it('sin valores dice qué se revisa', () => {
    const filas = construirFilasParametros({
      areas: resumen([item({})]).areas,
      valores: undefined,
    });
    expect(filas[1].detalle).toBe('UF, UTM y sueldo mínimo');
  });

  it('manda el control más grave y lleva a donde se corrige', () => {
    const filas = construirFilasParametros(
      resumen([
        item({ estado: 'revisar', detalle: 'Revise la fuente' }),
        item({ estado: 'bloqueo' }),
        item({ label: 'CCAF / Mutual', estado: 'revisar', detalle: 'Sin caja' }),
      ]),
    );
    expect(filas.find((f) => f.id === 'salud')).toMatchObject({
      estado: 'falta',
      detalle: 'Falta la tasa',
      pestana: 'salud',
    });
    expect(filas.find((f) => f.id === 'mutual')).toMatchObject({
      estado: 'revisar',
      detalle: 'Sin caja',
      pestana: 'empresa',
    });
  });
});
