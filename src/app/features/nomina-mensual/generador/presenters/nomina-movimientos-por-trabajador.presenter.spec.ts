import { describe, expect, it } from 'vitest';

import type {
  FilaTrabajadorMovimientos,
  ItemMovimientoTrabajador,
} from '../../models/movimiento-nomina.models';
import {
  cargaDeFila,
  columnasMovimientosPorTrabajador,
  filtroDePestanaMovimientos,
  FILTROS_MOVIMIENTOS_POR_TRABAJADOR,
  PERSISTENCIA_GRILLA_MOVIMIENTOS_POR_TRABAJADOR,
  calcularStatsMovimientosPorTrabajador,
  accionesDeItem,
  describirItem,
  etiquetaEstadoItem,
  etiquetaOrigenItem,
  itemAdmiteEliminacion,
  itemsPendientes,
} from './nomina-movimientos-por-trabajador.presenter';

function item(parcial: Partial<ItemMovimientoTrabajador> = {}): ItemMovimientoTrabajador {
  return {
    itemId: 'item-1',
    origen: 'configurado',
    estado: 'pendiente',
    concepto: 'BONO_X',
    categoria: 'haber',
    monto: 1000,
    ...parcial,
  };
}

function fila(parcial: Partial<FilaTrabajadorMovimientos> = {}): FilaTrabajadorMovimientos {
  return {
    trabajadorId: '10',
    nombre: 'Juan Pérez',
    rut: '12.345.678-9',
    cargo: 'Operario',
    centroCosto: 'CC-PROD',
    totalHaberes: 0,
    totalDescuentos: 0,
    cuentaAusencias: 0,
    cuentaInformativos: 0,
    cuentaPendientes: 0,
    cuentaAplicados: 0,
    cuentaOmitidos: 0,
    cuentaManualesAplicados: 0,
    items: [],
    ...parcial,
  };
}

describe('nomina-movimientos-por-trabajador.presenter', () => {
  it('los totales de las columnas son los de toda la nómina, no los de la página', () => {
    const columnas = columnasMovimientosPorTrabajador({ totalHaberes: 5000, totalDescuentos: 300 });
    const total = (id: string) => columnas.find((c) => c.id === id)?.total?.([]);

    expect(total('haberes')).toBe('$5.000');
    expect(total('descuentos')).toBe('$300');
    expect(columnas.at(-1)).toMatchObject({ id: 'acciones', hideable: false, sortable: false });
  });

  it.each([
    [{ cuentaPendientes: 2, cuentaAplicados: 1 }, '2 por cargar', 'pendiente'],
    [{ cuentaAplicados: 1 }, 'Cargado', 'listo'],
    [{ cuentaOmitidos: 1 }, 'Omitido este mes', 'neutro'],
    [{}, 'Sin movimientos', 'neutro'],
  ] as const)('carga de la fila %o: «%s»', (cuentas, texto, tono) => {
    expect(cargaDeFila(fila(cuentas))).toEqual({ texto, tono });
  });

  it('avisa cuando algo registrado en el mes falta autorizar', () => {
    const cuentas = { cuentaPendientes: 0, cuentaAplicados: 1, cuentaOmitidos: 0 };
    expect(cargaDeFila({ ...cuentas, cuentaItems: 3 }).texto).toBe('2 por autorizar');
    expect(cargaDeFila({ ...cuentas, cuentaItems: 1 }).texto).toBe('Cargado');
  });

  it('lo registrado en Movimientos es de lectura y dice de dónde viene', () => {
    const licencia = item({
      origen: 'registrado',
      estado: 'aplicado',
      categoria: 'ausencia',
      cantidad: 5,
      unidad: 'dias',
      vigenciaDesde: '2026-12-21',
      vigenciaHasta: '2026-12-25',
    });
    expect(accionesDeItem(licencia)).toEqual([]);
    expect(describirItem(licencia)).toBe(
      'Ausencia, registrado en movimientos, 5 días, desde 21-12-2026, hasta 25-12-2026',
    );
  });

  it('la pestaña «Por cargar» se suma a los demás filtros', () => {
    expect(filtroDePestanaMovimientos('pendientes', { busqueda: 'ana' })).toEqual({
      busqueda: 'ana',
      estado: 'con-pendientes',
    });
    expect(filtroDePestanaMovimientos('todos', { busqueda: 'ana' })).toEqual({ busqueda: 'ana' });
  });

  it('persistencia tiene clave estable versionada', () => {
    expect(PERSISTENCIA_GRILLA_MOVIMIENTOS_POR_TRABAJADOR).toBe(
      'nomina-v2-movimientos-por-trabajador-grid-v2',
    );
  });

  describe('etiquetas humanas (RRHH)', () => {
    it('estado pendiente → "Pendiente de cargar"', () => {
      expect(etiquetaEstadoItem('pendiente')).toBe('Pendiente de cargar');
    });
    it('estado aplicado → "Aplicado este mes"', () => {
      expect(etiquetaEstadoItem('aplicado')).toBe('Aplicado este mes');
    });
    it('estado omitido → "Omitido este mes"', () => {
      expect(etiquetaEstadoItem('omitido')).toBe('Omitido este mes');
    });
    it('origen configurado → "Configurado en ficha"', () => {
      expect(etiquetaOrigenItem('configurado')).toBe('Configurado en ficha');
    });
    it('origen manual → "Manual del período"', () => {
      expect(etiquetaOrigenItem('manual')).toBe('Manual del período');
    });
  });

  describe('filtro estado (predicate)', () => {
    const filtros = FILTROS_MOVIMIENTOS_POR_TRABAJADOR([]);
    const fEstado = filtros.find((f) => f.id === 'estado')!;

    it('con-pendientes selecciona solo trabajadores con cuentaPendientes > 0', () => {
      expect(fEstado.predicate!(fila({ cuentaPendientes: 1 }), 'con-pendientes')).toBe(true);
      expect(fEstado.predicate!(fila({ cuentaPendientes: 0 }), 'con-pendientes')).toBe(false);
    });

    it('solo-aplicados requiere aplicados > 0 y sin pendientes ni omitidos', () => {
      expect(
        fEstado.predicate!(
          fila({ cuentaAplicados: 2, cuentaPendientes: 0, cuentaOmitidos: 0 }),
          'solo-aplicados',
        ),
      ).toBe(true);
      expect(
        fEstado.predicate!(fila({ cuentaAplicados: 2, cuentaPendientes: 1 }), 'solo-aplicados'),
      ).toBe(false);
    });

    it('con-omitidos selecciona solo trabajadores con cuentaOmitidos > 0', () => {
      expect(fEstado.predicate!(fila({ cuentaOmitidos: 1 }), 'con-omitidos')).toBe(true);
      expect(fEstado.predicate!(fila({ cuentaOmitidos: 0 }), 'con-omitidos')).toBe(false);
    });
  });

  describe('filtro categoria (predicate)', () => {
    const filtros = FILTROS_MOVIMIENTOS_POR_TRABAJADOR([]);
    const fCat = filtros.find((f) => f.id === 'categoria')!;

    it('con-haberes detecta totalHaberes > 0 o items haber (pendientes)', () => {
      expect(fCat.predicate!(fila({ totalHaberes: 1000 }), 'con-haberes')).toBe(true);
      expect(
        fCat.predicate!(
          fila({ totalHaberes: 0, items: [item({ categoria: 'haber', estado: 'pendiente' })] }),
          'con-haberes',
        ),
      ).toBe(true);
      expect(fCat.predicate!(fila(), 'con-haberes')).toBe(false);
    });

    it('con-ausencias usa cuentaAusencias', () => {
      expect(fCat.predicate!(fila({ cuentaAusencias: 1 }), 'con-ausencias')).toBe(true);
      expect(fCat.predicate!(fila(), 'con-ausencias')).toBe(false);
    });
  });

  describe('filtro buscar (predicate)', () => {
    const filtros = FILTROS_MOVIMIENTOS_POR_TRABAJADOR([]);
    const fBuscar = filtros.find((f) => f.id === 'buscar')!;

    it('matchea por nombre (case-insensitive, sin tildes)', () => {
      expect(fBuscar.predicate!(fila({ nombre: 'María Pérez' }), 'maria perez')).toBe(true);
    });

    it('matchea por RUT', () => {
      expect(fBuscar.predicate!(fila({ rut: '25.050.001-7' }), '25050001')).toBe(true);
    });

    it('matchea por concepto dentro del expandible', () => {
      const f = fila({
        items: [item({ concepto: 'MOVILIZACION', glosa: 'mensual' })],
      });
      expect(fBuscar.predicate!(f, 'movilizacion')).toBe(true);
    });

    it('exige todos los tokens (AND)', () => {
      const f = fila({ nombre: 'Juan Pérez', rut: '12.345.678-9' });
      expect(fBuscar.predicate!(f, 'juan 12345')).toBe(true);
      expect(fBuscar.predicate!(f, 'juan ausente')).toBe(false);
    });

    it('valor vacío deja pasar todo', () => {
      expect(fBuscar.predicate!(fila(), '')).toBe(true);
    });
  });

  describe('calcularStatsMovimientosPorTrabajador', () => {
    it('cuenta trabajadores con items, con pendientes y suma haberes/descuentos', () => {
      const filas = [
        fila({ items: [item()], cuentaPendientes: 1 }),
        fila({
          trabajadorId: '11',
          items: [item({ itemId: 'b' })],
          cuentaAplicados: 1,
          totalHaberes: 5000,
          totalDescuentos: 1000,
        }),
        fila({ trabajadorId: '12' }), // sin movimientos
      ];
      const stats = calcularStatsMovimientosPorTrabajador(filas);

      expect(stats.trabajadoresConMovimientos).toBe(2);
      expect(stats.trabajadoresConPendientes).toBe(1);
      expect(stats.totalHaberes).toBe(5000);
      expect(stats.totalDescuentos).toBe(1000);
      expect(stats.totalPendientes).toBe(1);
    });

    it('dataset vacío devuelve ceros', () => {
      const stats = calcularStatsMovimientosPorTrabajador([]);
      expect(stats).toEqual({
        trabajadoresConMovimientos: 0,
        trabajadoresConPendientes: 0,
        totalHaberes: 0,
        totalDescuentos: 0,
        totalPendientes: 0,
      });
    });
  });

  describe('helpers de items', () => {
    it('itemsPendientes filtra correctamente', () => {
      const items = [
        item({ itemId: 'a', estado: 'pendiente' }),
        item({ itemId: 'b', estado: 'aplicado' }),
        item({ itemId: 'c', estado: 'omitido' }),
      ];
      expect(itemsPendientes(items).map((i) => i.itemId)).toEqual(['a']);
    });

    it('itemAdmiteEliminacion solo admite manuales', () => {
      expect(itemAdmiteEliminacion(item({ origen: 'manual' }))).toBe(true);
      expect(itemAdmiteEliminacion(item({ origen: 'configurado' }))).toBe(false);
    });
  });

  it.each([
    ['pendiente', ['cargar']],
    ['aplicado', ['omitir']],
    ['omitido', ['reaplicar']],
  ] as const)('un item configurado %s ofrece %j', (estado, esperadas) => {
    expect(accionesDeItem(item({ estado })).map((a) => a.id)).toEqual(esperadas);
  });

  it('un item manual aplicado se puede omitir o eliminar', () => {
    const manual = item({ origen: 'manual', estado: 'aplicado', movimientoNominaId: 'mov-1' });

    expect(accionesDeItem(manual).map((a) => a.id)).toEqual(['omitir', 'eliminar']);
  });

  it('describe el item en una línea y omite lo que no aplica', () => {
    expect(describirItem(item({ vigenciaDesde: '2026-05-01' }))).toBe(
      'Haber, configurado en ficha, desde 01-05-2026',
    );
  });
});
