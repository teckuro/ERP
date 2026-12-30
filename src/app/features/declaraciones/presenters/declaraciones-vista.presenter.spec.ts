import { describe, expect, it } from 'vitest';

import { crearFilaPrevired, crearLibro } from '../testing/declaraciones.fixtures';
import {
  avisoDeclaracion,
  bloquesLibro,
  bloquesPrevired,
  notaPestana,
  presentarLibro,
  presentarPrevired,
  type AvanceDeclaracion,
} from './declaraciones-vista.presenter';

const empleados = new Map([[1, { departamentoEmpresa: 'Ventas', rut: '11.111.111-1' }]]);
const COMUNA = { codigo: '1106', campo: 'Comuna', motivo: 'La empresa no tiene comuna.' };
const CAUSAL = { codigo: '1104', campo: 'Causal', motivo: 'Falta la causal de término.' };

describe('presentarPrevired', () => {
  it('ordena primero lo que impide enviar, después lo que solo hay que revisar', () => {
    const filas = presentarPrevired(
      [
        crearFilaPrevired({ idLiquidacionTrabajador: 1, nombreTrabajador: 'Ana Prueba' }),
        crearFilaPrevired({
          idLiquidacionTrabajador: 2,
          nombreTrabajador: 'Beto Prueba',
          advertencias: [
            { nivel: 'revision', mensaje: 'Beto Prueba: agregue el otro movimiento.' },
          ],
        }),
        crearFilaPrevired({
          idLiquidacionTrabajador: 3,
          nombreTrabajador: 'Carla Prueba',
          exportable: false,
          advertencias: [
            { nivel: 'bloqueo', mensaje: 'Carla Prueba: falta sexo en ficha.', seccion: 'general' },
          ],
        }),
      ],
      empleados,
    );
    expect(filas.map((fila) => fila.estado)).toEqual(['corregir', 'revisar', 'listo']);
    // Sin repetir el nombre, que ya es el título del panel.
    expect(filas[0].correcciones).toEqual([
      {
        tipo: 'ficha',
        titulo: 'Falta sexo en ficha',
        detalle: 'Se corrige en la ficha.',
        seccion: 'general',
      },
    ]);
    expect(filas[1].correcciones[0].tipo).toBe('aviso');
    expect(filas[2]).toMatchObject({ departamento: 'Ventas', pagar: 170_000 });
  });

  it('muestra las fechas y el código solo si hay un movimiento que declarar', () => {
    const valor = (movimiento: { codigo: number; desde: string; hasta: string }) =>
      bloquesPrevired(crearFilaPrevired({ movimiento }))[0].pares.at(-1);
    expect(valor({ codigo: 0, desde: '', hasta: '' })?.nota).toBeUndefined();
    expect(valor({ codigo: 4, desde: '03-11-2026', hasta: '05-11-2026' })?.nota).toBe(
      'Código 4, del 03-11-2026 al 05-11-2026',
    );
    expect(valor({ codigo: 2, desde: '', hasta: '20-11-2026' })).toEqual({
      nombre: 'Movimiento',
      valor: 'Retiro',
      nota: 'Código 2, el 20-11-2026',
    });
  });

  it('muestra también los demás movimientos del mes', () => {
    const [{ pares }] = bloquesPrevired(
      crearFilaPrevired({
        movimiento: { codigo: 3, desde: '03-11-2026', hasta: '05-11-2026' },
        otrosMovimientos: [{ codigo: 7, desde: '02-11-2026', hasta: '' }],
      }),
    );
    expect(pares.filter((p) => p.nombre === 'Movimiento').map((p) => p.valor)).toEqual([
      'Licencia médica',
      'Contratación a plazo fijo',
    ]);
  });
});

describe('presentarLibro', () => {
  it('lleva cada dato pendiente al lugar donde se corrige', () => {
    const [ana, beto] = presentarLibro(
      crearLibro({ pendientes: [COMUNA, CAUSAL], sinCodigo: true }),
      empleados,
    );
    expect(ana.correcciones.map((c) => c.tipo)).toEqual(['comuna', 'ficha', 'codigo']);
    expect(ana.correcciones[1]).toMatchObject({ seccion: 'laboral' });
    expect(ana.correcciones[2]).toMatchObject({ idConcepto: 20, descuento: false });
    expect(beto.correcciones.map((c) => c.tipo)).toEqual(['comuna', 'ficha']);
  });

  it('un concepto que no viene del catálogo se corrige en Movimientos', () => {
    const libro = crearLibro({ sinCodigo: true });
    libro.conceptosSinCodigo![0].idConcepto = null;
    const [fila] = presentarLibro(libro, empleados);
    expect(fila.correcciones[0]).toMatchObject({ tipo: 'aviso' });
    expect(fila.correcciones[0].detalle).toContain('Movimientos');
  });

  it('un aporte de la empresa sin código pide volver a calcular, aunque tenga concepto', () => {
    const libro = crearLibro({ sinCodigo: true });
    libro.conceptosSinCodigo![0].tipo = 'cotizacion';
    const [fila] = presentarLibro(libro, empleados);
    expect(fila.correcciones[0]).toMatchObject({ tipo: 'aviso' });
    expect(fila.correcciones[0].detalle).toContain('vuelva a calcular la nómina');
    expect(fila.correcciones[0].detalle).not.toContain('Movimientos');
  });

  it('distingue en el libro lo que paga la empresa', () => {
    const libro = crearLibro();
    const [ana] = libro.trabajadores!;
    ana.lineas = [
      { ...ana.lineas[0], codigoLre: '4155', nombreConcepto: 'SIS empleador', tipo: 'cotizacion' },
    ];
    expect(bloquesLibro(ana)[0].pares[0].nota).toBe('Código 4155, lo paga la empresa');
  });

  it('sin pendientes queda listo y muestra los códigos de la Dirección del Trabajo', () => {
    const libro = crearLibro();
    expect(presentarLibro(libro, empleados).every((fila) => fila.estado === 'listo')).toBe(true);
    const [montos, datos] = bloquesLibro(libro.trabajadores![0]);
    expect(montos.pares.map((par) => par.nota)).toEqual([
      'Código 2101',
      'Código 5201',
      'Código 5301',
      'Código 5501',
    ]);
    expect(datos.pares).toEqual([{ nombre: 'Comuna', nota: 'Código 1106', valor: '13101' }]);
  });

  it('con avisos queda por revisar, sin impedir el envío', () => {
    const avisos = ['Primera frase del aviso. Qué hacer.'];
    const [ana] = presentarLibro(crearLibro({ avisos }), empleados);
    expect(ana.estado).toBe('revisar');
    expect(ana.correcciones).toEqual([
      { tipo: 'aviso', titulo: 'Primera frase del aviso', detalle: 'Qué hacer.' },
    ]);

    const [conFalta] = presentarLibro(crearLibro({ avisos, pendientes: [CAUSAL] }), empleados);
    expect(conFalta.estado).toBe('corregir');
    expect(conFalta.correcciones.map((c) => c.tipo)).toEqual(['ficha', 'aviso']);
  });

  it('sin libro cargado no hay filas', () => {
    expect(presentarLibro({ conceptosSinCodigo: [] }, empleados)).toEqual([]);
  });
});

describe('avisoDeclaracion', () => {
  const avance = (datos: Partial<AvanceDeclaracion> = {}): AvanceDeclaracion => ({
    tipo: 'lre',
    filas: presentarLibro(crearLibro(), empleados),
    descargado: false,
    envio: null,
    vence: '2026-12-22',
    hoy: '2026-12-20',
    puedeRegistrar: true,
    puedeEditarEmpresa: true,
    ...datos,
  });

  it('va de corregir a descargar y de descargar a registrar el envío', () => {
    const conPendientes = presentarLibro(crearLibro({ sinCodigo: true }), empleados);
    expect(avisoDeclaracion(avance({ filas: conPendientes }))).toMatchObject({
      contexto: 'Vence el 22 de diciembre',
      titulo: 'Falta 1 persona para enviar el libro',
      accion: { tipo: 'corregir' },
    });
    expect(avisoDeclaracion(avance())?.accion?.tipo).toBe('descargar');
    expect(avisoDeclaracion(avance({ descargado: true }))?.accion?.tipo).toBe('registrar_envio');
  });

  it('si solo falta la comuna, pide ese dato y no nombra a todas las personas', () => {
    const filas = presentarLibro(crearLibro({ pendientes: [COMUNA] }), empleados);
    expect(avisoDeclaracion(avance({ filas }))).toMatchObject({
      titulo: 'Falta la comuna de la empresa para enviar el libro',
      cantidad: 1,
    });
  });

  it('sin mutual reconocida lleva a Empresas y no dice que la planilla está lista', () => {
    const filas = presentarPrevired([crearFilaPrevired()], empleados);
    const aviso = avisoDeclaracion(avance({ tipo: 'previred', filas, faltaMutual: true }));
    expect(aviso).toMatchObject({
      titulo: 'Falta la mutual de la empresa para enviar la planilla',
      accion: { tipo: 'empresa' },
    });
  });

  it('a quien no es el dueño le pide avisar, sin un botón que no puede usar (EMP-02)', () => {
    const previred = presentarPrevired([crearFilaPrevired()], empleados);
    const libro = presentarLibro(crearLibro({ pendientes: [COMUNA] }), empleados);
    for (const datos of [
      { tipo: 'previred' as const, filas: previred, faltaMutual: true },
      { filas: libro },
    ]) {
      const aviso = avisoDeclaracion(avance({ ...datos, puedeEditarEmpresa: false }));
      expect(aviso?.titulo).toContain('Pida al administrador del ERP');
      expect(aviso?.accion).toBeUndefined();
    }
  });

  it('sin la caja del mes lleva a Parámetros, en Previred y en el libro', () => {
    const filas = presentarPrevired([crearFilaPrevired()], empleados);
    expect(avisoDeclaracion(avance({ tipo: 'previred', filas, faltaCaja: true }))).toMatchObject({
      titulo: 'Falta la caja de compensación del mes para enviar la planilla',
      accion: { tipo: 'caja' },
    });
    expect(avisoDeclaracion(avance({ tipo: 'lre', filas, faltaCaja: true }))?.titulo).toBe(
      'Falta la caja de compensación del mes para enviar el libro',
    );
  });

  it('con solo consulta no ofrece registrar el envío', () => {
    const aviso = avisoDeclaracion(avance({ descargado: true, puedeRegistrar: false }));
    expect(aviso?.accion).toBeUndefined();
  });

  it('enviada deja constancia del folio y nada pendiente', () => {
    const aviso = avisoDeclaracion(avance({ envio: { folio: '123', fecha: '2026-12-10' } }));
    expect(aviso?.contexto).toBe('Enviado el 10-12-2026, folio 123');
    expect(aviso?.cantidad).toBeUndefined();
    expect(aviso?.accion).toBeUndefined();
  });

  it('sin personas no hay aviso', () => {
    expect(avisoDeclaracion(avance({ filas: [] }))).toBeNull();
  });
});

describe('notaPestana', () => {
  it('dice si se envió, cuándo vence o si pasó el plazo sin registrarlo', () => {
    const vence = '2026-12-22';
    expect(notaPestana({ folio: '1', fecha: vence }, vence, '2027-01-05')).toBe('enviado');
    expect(notaPestana(null, vence, '2026-12-01')).toBe('vence el 22 de diciembre');
    expect(notaPestana(null, vence, vence)).toBe('vence hoy');
    expect(notaPestana(null, vence, '2026-12-23')).toBe('sin registrar');
  });
});
