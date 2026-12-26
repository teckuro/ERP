import { describe, expect, it } from 'vitest';

import { finiquitoFicticio } from '../testing/finiquitos.fixtures';
import {
  avisoFiniquitos,
  camino,
  comprobacionesDe,
  documentoFiniquito,
  filasFiniquito,
  historialFiniquito,
  plazoDe,
} from './finiquitos-vista.presenter';

const HOY = '2026-12-25';

describe('filasFiniquito', () => {
  it('ordena por estado y marca en rojo lo vencido', () => {
    const filas = filasFiniquito(
      [
        finiquitoFicticio({ id: 1, estado: 'pagado', pagadoEl: '2026-12-10' }),
        finiquitoFicticio({ id: 2, plazoPago: '2026-12-01' }),
      ],
      HOY,
    );
    expect(filas.map((f) => f.id)).toEqual([2, 1]);
    expect(filas[0].tono).toBe('critico');
    expect(filas[1].pagarAntesTexto).toBe('Pagado 10-12-2026');
  });
});

describe('avisoFiniquitos', () => {
  it('toma el no pagado de plazo más antiguo', () => {
    const { aviso, urgente } = avisoFiniquitos([
      finiquitoFicticio({ id: 1 }),
      finiquitoFicticio({ id: 2, estado: 'firmado', plazoPago: '2026-12-02' }),
      finiquitoFicticio({ id: 3, estado: 'anulado', plazoPago: '2026-01-01' }),
    ]);
    expect(urgente?.id).toBe(2);
    expect(aviso.titulo).toBe('Falta pagar el finiquito de Ana Prueba Rojas');
    expect(aviso.cantidad).toBe(2);
  });

  it('sin pendientes lo dice', () => {
    expect(avisoFiniquitos([]).aviso.titulo).toBe('No hay finiquitos en proceso');
  });
});

describe('detalle', () => {
  it('avanza por los cuatro pasos', () => {
    expect(camino('aprobado').map((p) => p.estado)).toEqual([
      'hecho',
      'hecho',
      'actual',
      'pendiente',
    ]);
    expect(camino('pagado').every((p) => p.estado === 'hecho')).toBe(true);
    expect(camino('anulado')).toEqual([]);
  });

  it('dice hace cuánto venció el plazo', () => {
    expect(plazoDe(finiquitoFicticio({ plazoPago: '2026-12-24' }), HOY)).toMatchObject({
      vencido: true,
      nota: 'Vencido hace 1 día',
    });
    expect(plazoDe(finiquitoFicticio(), HOY).vencido).toBe(false);
  });

  it('con renuncia pide la ratificación y con las demás causales, la carta', () => {
    expect(comprobacionesDe(finiquitoFicticio())[0].texto).toContain('renuncia');
    expect(comprobacionesDe(finiquitoFicticio({ causal: 3 }))[0].texto).toContain('acuerdo');
    expect(comprobacionesDe(finiquitoFicticio({ causal: 18 }))[0].texto).toContain('carta');
  });

  it('arma el documento con el total en palabras y la firma', () => {
    const hoja = documentoFiniquito(
      finiquitoFicticio({
        estado: 'firmado',
        firmadoEl: '2026-12-20',
        firmadoAnte: 'notario',
      }),
      { razonSocial: 'Empresa Prueba', rut: '76.000.000-0', firma: '' },
    );
    expect(hoja.parrafo).toContain('RUT 11.111.111-1');
    expect(hoja.totalPalabras).toBe('seiscientos dieciséis mil seiscientos sesenta y siete pesos');
    expect(hoja.firmaTrabajador).toBe('Firmado el 20-12-2026 ante Notario');
    expect(hoja.firmaEmpresa).toBe('');
  });

  it('fallecimiento: certificado, recibo y sin firma del trabajador', () => {
    const muerte = finiquitoFicticio({
      causal: 5,
      estado: 'firmado',
      firmadoEl: '2026-12-20',
      firmadoAnte: 'recibo',
      recibe: 'Persona Prueba',
    });
    expect(comprobacionesDe(muerte)[0].texto).toBe('Tiene el certificado de defunción');
    expect(camino('aprobado', 5)[2].nombre).toBe('Recibo');
    const hoja = documentoFiniquito(muerte, { razonSocial: 'Empresa Prueba', rut: '', firma: '' });
    expect(hoja.titulo).toBe('Recibo de pago por fallecimiento');
    expect(hoja.firmaTrabajador).toBe('Recibido el 20-12-2026 por Persona Prueba');
    expect(hoja.parrafo).not.toContain('dejan constancia');
  });

  it('marca el borrador y solo declara las cotizaciones comprobadas', () => {
    const empresa = { razonSocial: 'Empresa Prueba', rut: '', firma: '' };
    const borrador = documentoFiniquito(finiquitoFicticio(), empresa);
    expect(borrador).toMatchObject({ marca: 'Borrador', cotizaciones: '' });
    const aprobado = documentoFiniquito(
      finiquitoFicticio({ estado: 'aprobado', cotizacionesPagadas: true }),
      empresa,
    );
    expect(aprobado.marca).toBeNull();
    expect(aprobado.cotizaciones).toContain('art. 162');
  });

  it('nombra cada movimiento del historial', () => {
    const [linea] = historialFiniquito([
      { id: 1, accion: 'devuelto', fecha: '2026-12-20', usuario: 'Usuario Prueba' },
    ]);
    expect(linea).toMatchObject({ accion: 'Vuelto a revisión', fecha: '20-12-2026' });
  });
});
