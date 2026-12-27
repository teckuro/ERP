import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { VacacionesRepository } from './vacaciones.repository';

/** Consulta encadenable: registra cada paso y responde al esperarla. */
function consulta(data: unknown, error: unknown = null) {
  const pasos: [string, unknown[]][] = [];
  const cadena: Record<string, unknown> = {
    then: (ok: (v: unknown) => unknown) => Promise.resolve({ data, error }).then(ok),
  };
  for (const metodo of ['select', 'eq', 'or', 'order', 'range', 'in', 'returns']) {
    cadena[metodo] = (...args: unknown[]) => {
      pasos.push([metodo, args]);
      return cadena;
    };
  }
  return { cadena, pasos };
}

function crear(cliente: object): VacacionesRepository {
  TestBed.configureTestingModule({
    providers: [{ provide: SUPABASE_CLIENT, useValue: cliente }],
  });
  return TestBed.inject(VacacionesRepository);
}

describe('VacacionesRepository', () => {
  it('lee solo contratos de trabajo vigentes de personas activas, por páginas', async () => {
    const { cadena, pasos } = consulta([]);
    const from = vi.fn().mockReturnValue(cadena);
    await crear({ from }).listarContratos('2026-12-25');
    expect(from).toHaveBeenCalledWith('contrato');
    expect(pasos).toContainEqual(['eq', ['relacion_laboral', 'CONTRATO']]);
    expect(pasos).toContainEqual(['eq', ['persona.estado', 'ACTIVO']]);
    expect(pasos).toContainEqual(['or', ['fecha_termino.is.null,fecha_termino.gte.2026-12-25']]);
    expect(pasos).toContainEqual(['range', [0, 999]]);
  });

  it('el área es el departamento del contrato, no el centro de costo', async () => {
    const { cadena } = consulta([
      { id_contrato: 10, departamento_empresa: { nombre: ' Bodega ' } },
      { id_contrato: 11, departamento_empresa: null },
    ]);
    const from = vi.fn().mockReturnValue(cadena);
    const areas = await crear({ from }).listarAreas([10, 11]);
    expect(from).toHaveBeenCalledWith('contrato');
    expect([...areas]).toEqual([[10, 'Bodega']]);
  });

  it('con un contrato filtra cada lectura por él', async () => {
    const { cadena, pasos } = consulta([]);
    const rpc = vi.fn().mockReturnValue(cadena);
    const repository = crear({ from: () => cadena, rpc });
    await repository.listarContratos('2026-12-25', 10);
    await repository.listarDatos(10);
    await repository.listarSolicitudes(10);
    await repository.listarDiasPorMes('2026-01-01', '2026-01-31', 10);
    const filtros = pasos.filter(([m, [campo]]) => m === 'eq' && campo === 'id_contrato');
    expect(filtros).toHaveLength(4);
  });

  it('registra con los parámetros del contrato y devuelve una fila por persona', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ id_contrato: 10, id_solicitud: null, error: 'Se cruza.' }],
      error: null,
    });
    const resultado = await crear({ rpc }).registrar({
      idsContrato: [10],
      desde: '2027-01-18',
      hasta: '2027-01-29',
      comentario: 'Viaje',
      aprobar: true,
      cierreColectivo: true,
      anticipos: { 10: 2.5 },
      acuerdoAnticipo: true,
    });
    expect(rpc).toHaveBeenCalledWith('vacacion_registrar', {
      p_ids_contrato: [10],
      p_desde: '2027-01-18',
      p_hasta: '2027-01-29',
      p_comentario: 'Viaje',
      p_aprobar: true,
      p_cierre_colectivo: true,
      p_anticipos: { 10: 2.5 },
      p_acuerdo_anticipo: true,
    });
    expect(resultado).toEqual([{ idContrato: 10, error: 'Se cruza.' }]);
  });

  it('conserva el mensaje que escribió la base (P0001)', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'Solo se anulan vacaciones pendientes o aprobadas.' },
    });
    await expect(crear({ rpc }).anular(1, 'x')).rejects.toThrow(
      'Solo se anulan vacaciones pendientes o aprobadas.',
    );
  });

  it('traduce el rechazo por permisos sin mostrar el texto técnico', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied for function' },
    });
    await expect(crear({ rpc }).eliminarFeriado(3)).rejects.toThrow('solo consulta');
    expect(rpc).toHaveBeenCalledWith('vacacion_eliminar_feriado', { p_id_feriado: 3 });
  });

  it('envía los parámetros de responder, firmar y guardar un feriado', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const repository = crear({ rpc });
    await repository.responder({ idSolicitud: 4, aprobar: false, motivo: 'Cierre' });
    await repository.firmarComprobante(4, '2026-12-25');
    await repository.guardarFeriado({
      fecha: '2027-01-04',
      nombre: 'Aniversario',
      idSucursal: null,
    });
    expect(rpc).toHaveBeenNthCalledWith(
      1,
      'vacacion_responder',
      expect.objectContaining({ p_id_solicitud: 4, p_aprobar: false, p_motivo: 'Cierre' }),
    );
    expect(rpc).toHaveBeenNthCalledWith(2, 'vacacion_firmar_comprobante', {
      p_id_solicitud: 4,
      p_fecha: '2026-12-25',
    });
    expect(rpc).toHaveBeenNthCalledWith(3, 'vacacion_guardar_feriado', {
      p_fecha: '2027-01-04',
      p_nombre: 'Aniversario',
      p_id_sucursal: undefined,
    });
  });

  it('un error de lectura no expone el detalle de la base', async () => {
    const { cadena } = consulta(null, { message: 'relation "vacacion_solicitud" does not exist' });
    await expect(crear({ from: () => cadena }).listarSolicitudes()).rejects.toThrow(
      /cargar las solicitudes|base de datos|entorno/i,
    );
  });
});
