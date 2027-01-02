import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HaberesDescuentosService } from '../../../haberes-descuentos/services/haberes-descuentos.service';
import { NominaVigenciaCalculoService } from '../../services/nomina-vigencia-calculo.service';
import type { MovimientoVista } from '../models/movimiento-vista.model';
import { formularioInicial } from '../rules/movimiento-registro.rules';
import {
  asignacionFicticia,
  CONCEPTO_DESCUENTO,
  conceptoFicticio,
  novedadFicticia,
} from '../testing/movimientos.fixtures';
import { NovedadesMensualesService } from './novedades-mensuales.service';
import { RegistroMovimientosService } from './registro-movimientos.service';

const PERIODO = '2026-12';
const contexto = { periodo: PERIODO, usuario: 'usuario-1', concepto: conceptoFicticio() };

describe('RegistroMovimientosService', () => {
  const novedades = { crearNovedad: vi.fn(), actualizarNovedad: vi.fn(), anularNovedad: vi.fn() };
  const recurrentes = { crear: vi.fn(), actualizar: vi.fn(), cerrarAsignacion: vi.fn() };
  const vigencia = { recalcularAbiertas: vi.fn() };
  let servicio: RegistroMovimientosService;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: NovedadesMensualesService, useValue: novedades },
        { provide: HaberesDescuentosService, useValue: recurrentes },
        { provide: NominaVigenciaCalculoService, useValue: vigencia },
      ],
    });
    servicio = TestBed.inject(RegistroMovimientosService);
  });

  it('registra a cada persona ya autorizada por quien registra', async () => {
    const formulario = {
      ...formularioInicial('mes', PERIODO, [1, 2]),
      idConcepto: 5,
      monto: 80_000,
    };
    expect(await servicio.registrar(formulario, contexto)).toEqual({ guardados: 2, fallos: [] });
    expect(novedades.crearNovedad).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ idPersona: 2, monto: 80_000, creadoPor: 'usuario-1' }),
      { estado: 'aprobada', aprobadoPor: 'usuario-1' },
    );
  });

  it('si autoriza otra persona, queda pendiente', async () => {
    const formulario = { ...formularioInicial('mes', PERIODO, [1]), autorizaOtraPersona: true };
    await servicio.registrar(formulario, contexto);
    expect(novedades.crearNovedad).toHaveBeenCalledWith(expect.anything(), {
      estado: 'pendiente_revision',
    });
  });

  it('lo que falla para una persona no detiene a las demás', async () => {
    recurrentes.crear.mockRejectedValueOnce(
      new Error('Ya existe una asignación vigente para este concepto en el trabajador.'),
    );
    const formulario = {
      ...formularioInicial('repite', PERIODO, [1, 2]),
      idConcepto: 6,
      monto: 1000,
    };
    expect(
      await servicio.registrar(formulario, { ...contexto, concepto: CONCEPTO_DESCUENTO }),
    ).toEqual({
      guardados: 1,
      fallos: [
        {
          idPersona: 1,
          motivo: 'Ya existe una asignación vigente para este concepto en el trabajador.',
        },
      ],
    });
  });

  it('nunca muestra el texto técnico de un error', async () => {
    novedades.crearNovedad.mockRejectedValueOnce(
      new TypeError("Cannot read properties of undefined (reading 'trim')"),
    );
    const { fallos } = await servicio.registrar(formularioInicial('mes', PERIODO, [1]), contexto);
    expect(fallos[0].motivo).not.toContain('Cannot read');
  });

  it('termina a fin de mes lo que venía de antes y cierra lo que recién empieza', async () => {
    const movimiento = (vigenciaInicio: string) =>
      ({ novedad: null, asignacion: asignacionFicticia({ vigenciaInicio }) }) as MovimientoVista;
    await servicio.terminarOAnular(movimiento('2026-06-01'), PERIODO);
    expect(recurrentes.actualizar).toHaveBeenCalledWith(
      200,
      expect.objectContaining({ vigenciaFin: '2026-12-31' }),
    );
    await servicio.terminarOAnular(movimiento('2026-12-01'), PERIODO);
    expect(recurrentes.cerrarAsignacion).toHaveBeenCalledWith(200);
  });

  it('anula lo del mes y actualiza sin cambiar su estado', async () => {
    const movimiento = {
      idPersona: 1,
      novedad: novedadFicticia(),
      asignacion: null,
    } as MovimientoVista;
    await servicio.terminarOAnular(movimiento, PERIODO);
    expect(novedades.anularNovedad).toHaveBeenCalledWith(100);
    const formulario = { ...formularioInicial('mes', PERIODO, [1]), idConcepto: 5, monto: 90_000 };
    await servicio.actualizar(movimiento, formulario, contexto);
    expect(novedades.actualizarNovedad).toHaveBeenCalledWith(
      100,
      expect.objectContaining({ monto: 90_000 }),
    );
  });

  it('lo que se repite obliga a calcular de nuevo la nómina abierta', async () => {
    await servicio.registrar(
      { ...formularioInicial('repite', PERIODO, [1]), idConcepto: 5, monto: 80_000 },
      contexto,
    );
    expect(vigencia.recalcularAbiertas).toHaveBeenCalledWith(PERIODO, 1, expect.any(String));
  });
});
