import type { MotorCalculoPeriodoResultado } from '../models/proceso-mensual.model';

import {
  buildSnapshotHashInput,
  calcularSnapshotHash,
  mapResultadoMotorToSnapshotPayload,
  mapSnapshotCompletoToMotorCalculoPeriodo,
  validarResultadoSnapshotPreliminar,
} from './proceso-mensual-snapshot.rules';

function resultado(over: Partial<MotorCalculoPeriodoResultado> = {}): MotorCalculoPeriodoResultado {
  return {
    periodo: '2026-05',
    estado: 'calculado_preliminar',
    generadoEn: '2026-05-05T10:00:00.000Z',
    resumen: {
      totalTrabajadoresCalculados: 1,
      totalBloqueados: 0,
      totalConAdvertencias: 0,
      totalHaberes: 900000,
      totalDescuentos: 180000,
      totalLiquidoPreliminar: 720000,
    },
    liquidaciones: [{
      periodo: '2026-05',
      idPersona: 1,
      rut: '11.111.111-1',
      nombreCompleto: 'Ana Perez',
      haberesImponibles: [
        { codigo: 'SUELDO_BASE', descripcion: 'Sueldo base', monto: 800000, origen: 'contrato', imponible: true, tributable: true },
        { codigo: 'BONO', descripcion: 'Bono imponible', monto: 100000, origen: 'haber_recurrente', imponible: true, tributable: true },
      ],
      haberesNoImponibles: [],
      descuentosLegales: [
        { codigo: 'AFP', descripcion: 'AFP', monto: 100000, origen: 'afp_vigencia' },
        { codigo: 'SALUD', descripcion: 'Salud', monto: 70000, origen: 'salud' },
        { codigo: 'IMPUESTO_UNICO', descripcion: 'Impuesto único', monto: 10000, origen: 'tabla_impuesto_unico' },
      ],
      descuentosVoluntarios: [],
      baseImponiblePrevisional: 900000,
      baseTributable: 720000,
      gratificacionLegal: 0,
      asignacionFamiliar: 0,
      cotizacionAfp: 100000,
      cotizacionSalud: 70000,
      cotizacionAfc: 0,
      cotizacionAfcEmpleador: 0,
      cotizacionSis: 12000,
      cotizacionSanna: 300,
      cotizacionLey16744: 9000,
      impuestoUnico: 10000,
      totalHaberes: 900000,
      totalDescuentos: 180000,
      liquidoAPago: 720000,
      issues: [{
        codigo: 'IMPUESTO_CALCULADO',
        severidad: 'INFO',
        mensaje: 'Impuesto calculado',
        origen: 'tabla_impuesto_unico',
        campo: 'factor',
      }],
      trazabilidad: [{
        codigo: 'LIQUIDO_PRELIMINAR',
        origen: 'motor',
        tabla: 'resultado',
        campo: 'totalHaberes-totalDescuentos',
        valorEntrada: '900000-180000',
        formula: 'totalHaberes - totalDescuentos',
        valorResultado: 720000,
        vigenciaInicio: null,
        vigenciaFin: null,
        observacion: null,
      }],
      estado: 'calculado_preliminar',
    }],
    issues: [],
    ...over,
  };
}

describe('proceso-mensual-snapshot.rules', () => {
  it('no guarda snapshot si no existe calculo en memoria', () => {
    const issues = validarResultadoSnapshotPreliminar(null);
    expect(issues.some((i) => i.codigo === 'SNAPSHOT_SIN_CALCULO')).toBe(true);
  });

  it('no guarda snapshot si calculo tiene bloqueos', () => {
    const issues = validarResultadoSnapshotPreliminar(resultado({
      estado: 'con_bloqueos',
      issues: [{ codigo: 'FALTA_SIS', severidad: 'BLOQUEO', mensaje: 'Falta SIS', origen: 'parametros_generales' }],
    }));
    expect(issues.some((i) => i.codigo === 'SNAPSHOT_CALCULO_BLOQUEADO')).toBe(true);
  });

  it('guarda cabecera preliminar con resumen de periodo', () => {
    const snapshot = mapResultadoMotorToSnapshotPayload({
      resultado: resultado(),
      fechaGeneracion: '2026-05-05T10:00:00.000Z',
    });

    expect(snapshot.estado).toBe('preliminar');
    expect(snapshot.totalTrabajadores).toBe(1);
    expect(snapshot.totalHaberes).toBe(900000);
    expect(snapshot.totalLiquido).toBe(720000);
  });

  it('guarda detalle por trabajador', () => {
    const snapshot = mapResultadoMotorToSnapshotPayload({ resultado: resultado(), fechaGeneracion: 'now' });
    expect(snapshot.trabajadores[0].idPersona).toBe(1);
    expect(snapshot.trabajadores[0].baseImponiblePrevisional).toBe(900000);
    expect(snapshot.trabajadores[0].liquidoPreliminar).toBe(720000);
  });

  it('guarda conceptos asociados de haberes descuentos cotizaciones e impuesto', () => {
    const conceptos = mapResultadoMotorToSnapshotPayload({ resultado: resultado(), fechaGeneracion: 'now' }).trabajadores[0].conceptos;
    expect(conceptos.some((c) => c.tipo === 'haber' && c.nombreConceptoSnapshot === 'Sueldo base')).toBe(true);
    expect(conceptos.some((c) => c.tipo === 'descuento' && c.nombreConceptoSnapshot === 'AFP')).toBe(true);
    expect(conceptos.some((c) => c.tipo === 'impuesto')).toBe(true);
    expect(conceptos.some((c) => c.tipo === 'cotizacion' && c.afectaLiquido === false)).toBe(true);
  });

  it('asigna codigoLreSnapshot según catálogo oficial', () => {
    const conceptos = mapResultadoMotorToSnapshotPayload({ resultado: resultado(), fechaGeneracion: 'now' }).trabajadores[0].conceptos;
    const sueldo = conceptos.find((c) => c.nombreConceptoSnapshot === 'Sueldo base');
    const afp = conceptos.find((c) => c.nombreConceptoSnapshot === 'AFP');
    const impuesto = conceptos.find((c) => c.tipo === 'impuesto');
    const sis = conceptos.find((c) => c.nombreConceptoSnapshot.includes('SIS'));

    expect(sueldo?.codigoLreSnapshot).toBe('2101');
    expect(afp?.codigoLreSnapshot).toBe('3141');
    expect(impuesto?.codigoLreSnapshot).toBe('3161');
    expect(sis?.codigoLreSnapshot).toBe('4155');
  });

  it('conserva el concepto: sin código propio, el Libro lo toma del catálogo', () => {
    const base = resultado();
    base.liquidaciones[0].haberesImponibles[0].idConcepto = 0;
    base.liquidaciones[0].haberesImponibles[1].idConcepto = 20;
    const payload = mapResultadoMotorToSnapshotPayload({ resultado: base, fechaGeneracion: 'now' });
    const ids = payload.trabajadores[0].conceptos.map((c) => [c.nombreConceptoSnapshot, c.idConcepto]);
    expect(ids).toContainEqual(['Bono imponible', 20]);
    expect(ids).toContainEqual(['Sueldo base', null]);
  });

  it('guarda issues de periodo y trabajador', () => {
    const snapshot = mapResultadoMotorToSnapshotPayload({ resultado: resultado(), fechaGeneracion: 'now' });
    expect(snapshot.trabajadores[0].issues.some((i) => i.codigo === 'IMPUESTO_CALCULADO')).toBe(true);
  });

  it('guarda trazabilidad de formulas', () => {
    const snapshot = mapResultadoMotorToSnapshotPayload({ resultado: resultado(), fechaGeneracion: 'now' });
    expect(snapshot.trabajadores[0].trazabilidad.some((t) => t.codigo === 'LIQUIDO_PRELIMINAR')).toBe(true);
  });

  it('normaliza periodos mensuales como fecha valida para trazabilidad SQL', () => {
    const base = resultado();
    const snapshot = mapResultadoMotorToSnapshotPayload({
      resultado: {
        ...base,
        liquidaciones: [{
          ...base.liquidaciones[0],
          trazabilidad: [{
            ...base.liquidaciones[0].trazabilidad[0],
            vigenciaInicio: '2026-04',
            vigenciaFin: 'fecha-invalida',
          }],
        }],
      },
      fechaGeneracion: 'now',
    });

    expect(snapshot.trabajadores[0].trazabilidad[0].vigenciaInicio).toBe('2026-04-01');
    expect(snapshot.trabajadores[0].trazabilidad[0].vigenciaFin).toBeNull();
  });

  it('marca origen recalculo al construir reemplazo', () => {
    const snapshot = mapResultadoMotorToSnapshotPayload({
      resultado: resultado(),
      fechaGeneracion: 'now',
      origen: 'recalculo',
    });
    expect(snapshot.estado).toBe('recalculado');
    expect(snapshot.origen).toBe('recalculo');
  });

  it('hash_snapshot cambia si cambian montos', () => {
    const a = mapResultadoMotorToSnapshotPayload({ resultado: resultado(), fechaGeneracion: 'now' });
    const b = mapResultadoMotorToSnapshotPayload({
      resultado: resultado({
        resumen: { ...resultado().resumen, totalLiquidoPreliminar: 720001 },
        liquidaciones: [{ ...resultado().liquidaciones[0], liquidoAPago: 720001 }],
      }),
      fechaGeneracion: 'now',
    });
    expect(a.hashSnapshot).not.toBe(b.hashSnapshot);
  });

  it('hash no depende del orden de claves del objeto', () => {
    const a = calcularSnapshotHash({ b: 1, a: 2 });
    const b = calcularSnapshotHash({ a: 2, b: 1 });
    expect(a).toBe(b);
  });

  it('no marca periodo como cerrado', () => {
    const snapshot = mapResultadoMotorToSnapshotPayload({ resultado: resultado(), fechaGeneracion: 'now' });
    expect(snapshot.estado).not.toBe('cerrado');
  });

  it('no genera PDF Previred ni LRE en el payload', () => {
    const hashInput = JSON.stringify(buildSnapshotHashInput(mapResultadoMotorToSnapshotPayload({ resultado: resultado(), fechaGeneracion: 'now' })));
    expect(hashInput).not.toMatch(/pdf|previred|lre|contabil/i);
  });

  it('rehidrata MotorCalculoPeriodoResultado desde snapshot guardado', () => {
    const snapshot = mapResultadoMotorToSnapshotPayload({
      resultado: resultado(),
      fechaGeneracion: '2026-05-05T10:00:00.000Z',
    });
    const rehidratado = mapSnapshotCompletoToMotorCalculoPeriodo({
      cabecera: {
        ...snapshot,
        trabajadores: snapshot.trabajadores,
        issues: snapshot.issues,
        trazabilidad: snapshot.trazabilidad,
      },
      trabajadores: snapshot.trabajadores,
      conceptos: snapshot.trabajadores.flatMap((t) => t.conceptos),
      observaciones: [
        ...snapshot.issues,
        ...snapshot.trabajadores.flatMap((t) => t.issues),
      ],
      trazabilidad: snapshot.trabajadores.flatMap((t) => t.trazabilidad),
      aprobacionOperativa: null,
      cierreOperativo: null,
      resumen: {
        totalConceptos: snapshot.trabajadores.reduce((acc, t) => acc + t.conceptos.length, 0),
        totalObservaciones: snapshot.trabajadores.reduce((acc, t) => acc + t.issues.length, 0),
        totalTrazas: snapshot.trabajadores.reduce((acc, t) => acc + t.trazabilidad.length, 0),
        totalTrabajadoresSinDetalle: 0,
        esActivoVigente: true,
        fueReemplazado: false,
      },
    });

    expect(rehidratado.liquidaciones).toHaveLength(1);
    expect(rehidratado.liquidaciones[0].liquidoAPago).toBe(720000);
    expect(rehidratado.liquidaciones[0].descuentosLegales.some((d) => d.codigo === 'AFP')).toBe(true);
    expect(rehidratado.resumen.totalLiquidoPreliminar).toBe(720000);
    expect(rehidratado.liquidaciones[0].trazabilidad.some((t) => t.codigo === 'LIQUIDO_PRELIMINAR')).toBe(true);
  });
});
