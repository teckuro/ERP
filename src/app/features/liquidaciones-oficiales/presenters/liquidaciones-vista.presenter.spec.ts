import { describe, expect, it } from 'vitest';

import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { crearConcepto, crearFilas, crearLiquidacion } from '../testing/liquidaciones.fixtures';
import {
  accionSiguiente,
  avisoLiquidaciones,
  elegirNomina,
  liquidacionesDeVista,
  nominasConLiquidacion,
  nominasVecinas,
  presentarDocumento,
  presentarLiquidaciones,
  textosConfirmacion,
  textoSinLiquidaciones,
} from './liquidaciones-vista.presenter';

const evidenciaCalculo = { idCalculoPeriodo: 1, versionCalculo: 1, calculoVigente: true };
const nomina = (id: string, periodo: string, extra = {}) =>
  crearNominaResumen({ id, periodo, estado: 'liquidada', evidenciaCalculo, ...extra });

const PENDIENTE = { idLiquidacionTrabajador: 1, nombreTrabajador: 'Zoe', liquidoPagar: 100 };
const AUTORIZADA = {
  idLiquidacionTrabajador: 2,
  nombreTrabajador: 'Beto',
  liquidoPagar: 200,
  estadoRevision: 'autorizada' as const,
};
const PAGADA = {
  idLiquidacionTrabajador: 3,
  nombreTrabajador: 'Ana',
  liquidoPagar: 400,
  estadoRevision: 'pago_registrado' as const,
  fechaPago: '2026-11-30',
};
const POR_RECTIFICAR = {
  idLiquidacionTrabajador: 4,
  nombreTrabajador: 'Carla',
  liquidoPagar: 800,
  estadoRevision: 'rectificacion_solicitada' as const,
};

describe('presentarLiquidaciones', () => {
  it('ordena por lo que falta y luego por nombre', () => {
    const filas = crearFilas(PAGADA, AUTORIZADA, POR_RECTIFICAR, PENDIENTE);
    expect(filas.map((fila) => fila.estadoTexto)).toEqual([
      'Falta autorizar',
      'Por rectificar',
      'Por pagar',
      'Pagada',
    ]);
    expect(filas.map(accionSiguiente)).toEqual([
      'autorizar',
      'rectificar_nomina',
      'registrar_pago',
      null,
    ]);
  });

  it('completa departamento y cargo con la ficha, sin pisar lo guardado en la liquidación', () => {
    const empleados = new Map([
      [1, { departamento: 'Ventas', cargo: 'Vendedor', rut: '11.111.111-1' }],
    ]);
    const [deFicha] = presentarLiquidaciones([crearLiquidacion()], empleados);
    expect(deFicha).toMatchObject({ departamento: 'Ventas', cargo: 'Vendedor' });

    const [propia] = presentarLiquidaciones(
      [crearLiquidacion({ centroCosto: 'Bodega' })],
      empleados,
    );
    expect(propia.departamento).toBe('Bodega');

    const [sinDatos] = crearFilas({ idPersona: null, rut: null });
    expect(sinDatos).toMatchObject({ departamento: 'Sin departamento', cargo: '—', rut: '—' });
  });

  it('una liquidación ya pagada con rectificación pedida sigue contando como pagada', () => {
    const filas = crearFilas({ ...POR_RECTIFICAR, fechaPago: '2026-11-30' });
    expect(liquidacionesDeVista(filas, 'pagadas')).toHaveLength(1);
    expect(liquidacionesDeVista(filas, 'por-pagar')).toHaveLength(0);
  });
});

describe('avisoLiquidaciones', () => {
  const opciones = { sinLiquidacion: 0, puedeEscribir: true };

  it('dice cuánto falta y ofrece autorizar antes que pagar', () => {
    const aviso = avisoLiquidaciones(crearFilas(PENDIENTE, AUTORIZADA, PAGADA), opciones);
    expect(aviso).toMatchObject({
      contexto: 'Faltan 2 pagos',
      titulo: 'Quedan $300 por pagar',
      detalle: '1 sin autorizar.',
      cantidad: 2,
      accion: { tipo: 'autorizar', label: 'Autorizar 1 liquidación' },
    });
  });

  it('con todo autorizado ofrece registrar los pagos', () => {
    const aviso = avisoLiquidaciones(crearFilas(AUTORIZADA, PAGADA), opciones);
    expect(aviso?.accion).toMatchObject({ tipo: 'registrar_pago', label: 'Registrar 1 pago' });
    expect(aviso?.contexto).toBe('Falta 1 pago');
  });

  it('en solo consulta informa sin ofrecer la acción', () => {
    const aviso = avisoLiquidaciones(crearFilas(PENDIENTE), { ...opciones, puedeEscribir: false });
    expect(aviso?.accion).toBeNull();
  });

  it('calla con todo pagado, salvo que falten liquidaciones', () => {
    expect(avisoLiquidaciones(crearFilas(PAGADA), opciones)).toBeNull();
    expect(avisoLiquidaciones(crearFilas(PAGADA), { ...opciones, sinLiquidacion: 2 })?.titulo).toBe(
      '2 trabajadores de la nómina no tienen liquidación.',
    );
  });
});

describe('presentarDocumento', () => {
  it('separa haberes, descuentos y aportes, y omite lo que está en cero', () => {
    const documento = presentarDocumento(
      [
        crearConcepto({
          nombre: 'AFP',
          tipo: 'descuento',
          monto: 110,
          base: 1000,
          tasa: 11,
          orden: 5,
        }),
        crearConcepto({ nombre: 'Impuesto', tipo: 'impuesto', monto: 90, orden: 6 }),
        crearConcepto({ nombre: 'SIS', tipo: 'cotizacion', monto: 15, orden: 9 }),
        crearConcepto({ nombre: 'Bono', monto: 0, orden: 2 }),
        crearConcepto(),
      ],
      { haberes: 1000, liquido: 800 },
    );
    expect(documento.haberes.map((linea) => linea.nombre)).toEqual(['Sueldo base']);
    expect(documento.descuentos.map((linea) => linea.monto)).toEqual([110, 90]);
    expect(documento.descuentos[0].nota).toBe('11 % de $1.000');
    expect(documento.totalAportes).toBe(15);
    expect(documento.porcentajeLiquido).toBe(80);
  });

  it('sin haberes no calcula un porcentaje', () => {
    expect(presentarDocumento([], { haberes: 0, liquido: 0 }).porcentajeLiquido).toBeNull();
  });
});

describe('nóminas con liquidaciones', () => {
  const nominas = nominasConLiquidacion([
    nomina('sep', '2026-09'),
    nomina('nov-rect', '2026-11', { naturaleza: 'rectificacion' }),
    nomina('nov', '2026-11'),
    nomina('oct', '2026-10', { estado: 'reabierta' }),
    nomina('dic', '2026-12', { estado: 'en_revision' }),
    nomina('ago', '2026-08', { evidenciaCalculo: undefined }),
  ]);

  it('deja las liquidadas y las reabiertas, la del mes antes que su rectificación', () => {
    expect(nominas.map((n) => n.id)).toEqual(['nov', 'nov-rect', 'oct', 'sep']);
  });

  it('elige la pedida, si no la del mes y si no la más reciente', () => {
    expect(elegirNomina(nominas, { idNomina: 'sep', periodo: '2026-10' })?.id).toBe('sep');
    expect(elegirNomina(nominas, { idNomina: 'no-existe', periodo: '2026-10' })).toBeNull();
    expect(elegirNomina(nominas, { idNomina: null, periodo: '2026-10' })?.id).toBe('oct');
    expect(elegirNomina(nominas, { idNomina: null, periodo: '2026-12' })?.id).toBe('nov');
    expect(elegirNomina([], { idNomina: null, periodo: '2026-12' })).toBeNull();
  });

  it('las flechas saltan al mes vecino con liquidaciones, a su nómina principal', () => {
    const desde = (periodo: string) => {
      const { anterior, siguiente } = nominasVecinas(nominas, periodo);
      return [anterior?.id ?? null, siguiente?.id ?? null];
    };
    expect(desde('2026-10')).toEqual(['sep', 'nov']);
    expect(desde('2026-11')).toEqual(['oct', null]);
    expect(desde('2026-09')).toEqual([null, 'oct']);
  });

  it('sin liquidaciones explica por qué', () => {
    expect(textoSinLiquidaciones([]).descripcion).toContain('cuando cree la nómina');
    expect(textoSinLiquidaciones([nomina('dic', '2026-12')]).descripcion).toContain(
      'diciembre 2026',
    );
  });
});

describe('textosConfirmacion', () => {
  it('avisa qué saldrá como borrador al imprimir', () => {
    expect(textosConfirmacion('imprimir', crearFilas(PENDIENTE)).mensaje).toContain(
      'Saldrá con la marca BORRADOR',
    );
    expect(textosConfirmacion('imprimir', crearFilas(PENDIENTE, PAGADA)).mensaje).toContain(
      'Las que faltan por autorizar (1) saldrán',
    );
    expect(textosConfirmacion('imprimir', crearFilas(PAGADA)).mensaje).not.toContain('BORRADOR');
  });

  it('suma el líquido de lo que se autoriza', () => {
    const textos = textosConfirmacion(
      'autorizar',
      crearFilas(PENDIENTE, { ...PENDIENTE, idLiquidacionTrabajador: 9 }),
    );
    expect(textos).toMatchObject({ titulo: 'Autorizar 2 liquidaciones', boton: 'Autorizar 2' });
    expect(textos.mensaje).toContain('Suman $200');
  });
});

describe('sueldos ya pagados con una versión anterior', () => {
  const pago = (monto: number) => ({ version: 1, fecha: '2026-12-04', monto });
  const filas = (monto: number) =>
    presentarLiquidaciones(
      [crearLiquidacion(PENDIENTE), crearLiquidacion(AUTORIZADA)],
      new Map(),
      new Map([[AUTORIZADA.idLiquidacionTrabajador, pago(monto)]]),
    );

  it('no se cuentan como pendientes y no ofrecen registrar otro pago', () => {
    const lista = filas(200);
    const beto = lista.find((fila) => fila.nombre === 'Beto')!;
    expect(beto).toMatchObject({
      estadoTexto: 'Ya pagada',
      notaEstado: 'Con la versión 1',
      pagadaEl: '2026-12-04',
      porPagar: 0,
    });
    expect(accionSiguiente(beto)).toBeNull();
    expect(liquidacionesDeVista(lista, 'por-pagar').map((fila) => fila.nombre)).toEqual(['Zoe']);
    expect(avisoLiquidaciones(lista, { sinLiquidacion: 0, puedeEscribir: true })).toMatchObject({
      contexto: 'Falta 1 pago',
      titulo: 'Quedan $100 por pagar',
      detalle: '1 sin autorizar. 1 ya se pagó con una versión anterior.',
    });
  });

  it('si la versión nueva es mayor, queda por pagar solo la diferencia', () => {
    const lista = filas(150);
    const beto = lista.find((fila) => fila.nombre === 'Beto')!;
    expect(beto).toMatchObject({ estadoTexto: 'Por pagar', notaEstado: 'Falta una diferencia' });
    expect(beto.porPagar).toBe(50);
    expect(avisoLiquidaciones(lista, { sinLiquidacion: 0, puedeEscribir: true })!.titulo).toBe(
      'Quedan $150 por pagar',
    );
  });

  it('al autorizar avisa que no se paguen otra vez', () => {
    expect(textosConfirmacion('autorizar', filas(200)).mensaje).toContain(
      '1 ya se pagó con una versión anterior',
    );
  });
});
