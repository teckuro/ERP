import { describe, expect, it } from 'vitest';

import { crearDeclaracion, crearLiquidacion, RUT_LUIS } from '../testing/dj1887.fixtures';
import {
  avisosDeTotales,
  bloquesTotales,
  bloquesTrabajador,
  filasDj,
  tituloAviso,
} from './dj1887-vista.presenter';

describe('presentación de la DJ 1887', () => {
  it('quien falta corregir va primero, con el motivo', () => {
    const filas = filasDj(
      crearDeclaracion([
        crearLiquidacion(),
        crearLiquidacion({
          idPersona: 2,
          nombre: 'Luis Prueba Soto',
          rut: RUT_LUIS,
          totalHaberes: 1,
        }),
      ]),
    );
    expect(filas.map((f) => [f.nombre, f.estado])).toEqual([
      ['Luis Prueba Soto', 'corregir'],
      ['Ana Prueba Rojas', 'listo'],
    ]);
    expect(filas[0].accion).toBe('Corregir: Una liquidación no cuadra con su detalle');
    expect(filas[1]).toMatchObject({ rut: '11.111.111-1', meses: 1, renta: 1_312_500 });
    expect(filasDj(null)).toEqual([]);
  });

  it('el panel de una persona solo lista los meses con renta', () => {
    const [ana] = crearDeclaracion().trabajadores;
    const [anual, meses] = bloquesTrabajador(ana, 2026);
    expect(anual.pares[0]).toMatchObject({ valor: '$1.312.500' });
    expect(meses.pares).toEqual([
      {
        nombre: 'Enero',
        nota: 'Jornada completa. Impuesto $20.000. No gravada $50.000',
        valor: '$1.250.000',
      },
    ]);
    expect(bloquesTrabajador({ ...ana, informa: false }, 2026)).toEqual([]);
  });

  it('los totales traen los casos y las leyes sociales', () => {
    const [sinActualizar, resumen] = bloquesTotales(crearDeclaracion());
    const valor = (bloque: typeof resumen, nombre: string) =>
      bloque.pares.find((p) => p.nombre === nombre)?.valor;
    expect(valor(sinActualizar, 'Leyes sociales')).toBe('$286.000');
    expect(valor(sinActualizar, 'Remuneración imponible, actualizada')).toBe('$1.575.000');
    expect(valor(resumen, 'Total de casos informados')).toBe('1');
  });

  it('avisa lo que puede faltar en el año', () => {
    const declaracion = {
      ...crearDeclaracion([crearLiquidacion({ pagada: false, fechaPago: null })]),
      pendientes: {
        sinNomina: ['2026-01', '2026-02', '2026-03'],
        sinLiquidar: ['2026-10'],
        extraordinarios: ['2026-09'],
      },
    };
    expect(avisosDeTotales(declaracion).map((a) => a.titulo)).toEqual([
      'Sin nómina en enero, febrero y marzo',
      'Nómina sin terminar en octubre',
      'No incluye los pagos extraordinarios de septiembre',
      '1 persona por revisar',
    ]);
    expect(avisosDeTotales(crearDeclaracion())).toEqual([]);
    expect(avisosDeTotales(crearDeclaracion([crearLiquidacion({ rut: null })]))[0]).toMatchObject({
      nivel: 'corregir',
      titulo: '1 persona por corregir',
    });
  });

  it('el aviso de la cabecera cuenta a quienes faltan', () => {
    expect(tituloAviso(0)).toContain('descargue');
    expect(tituloAviso(1)).toBe('Falta 1 persona para la DJ 1887');
    expect(tituloAviso(3)).toBe('Faltan 3 personas para la DJ 1887');
  });
});
