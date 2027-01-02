import { esPeriodoRemuneracionValido } from '../../../../shared/dominio/periodo';
import { Injectable, inject } from '@angular/core';

import { HaberesDescuentosService } from '../../../haberes-descuentos/services/haberes-descuentos.service';
import { NominaVigenciaCalculoService } from '../../services/nomina-vigencia-calculo.service';
import { NovedadesMensualesRepository } from '../data-access/novedades-mensuales.repository';
import { esRegistroAusenciaLicencia } from '../models/motivo-ausencia.model';
import type {
  ActualizarNovedadMensualInput,
  CambiarEstadoNovedadMensualInput,
  CrearNovedadMensualInput,
  EstadoInicialNovedad,
  NovedadMensual,
} from '../models/novedad-mensual.model';
import {
  ausenciaSuperpuesta,
  mensajeAusenciaSuperpuesta,
  normalizarMoneda,
  novedadEnNomina,
  novedadPorAutorizar,
  puedeAnularNovedad,
  puedeAprobarNovedad,
  puedeCambiarEstadoNovedad,
  puedeEditarNovedad,
  puedeEliminarNovedad,
  requiereConceptoCatalogo,
  validarNovedadMensualInput,
  validarObservacionRechazo,
  vieneSoloEnHoras,
  type NovedadMensualValidacionInput,
  type ResultadoValidacionNovedadMensual,
} from '../rules/novedades-mensuales.rules';

const MSG_NO_ENCONTRADA = 'No se encontró el movimiento. Actualice la lista.';
const MSG_ID_NOVEDAD = 'Indique un movimiento válido.';
const MSG_PERIODO = 'El período debe tener formato YYYY-MM.';
const MSG_PERSONA = 'Debe indicar un trabajador válido.';

function assertValidacion(resultado: ResultadoValidacionNovedadMensual): void {
  if (!resultado.valido) {
    throw new Error(resultado.errores[0]?.mensaje ?? 'El movimiento no es válido.');
  }
}

function assertIdNovedad(idNovedad: number): void {
  if (idNovedad == null || idNovedad <= 0) {
    throw new Error(MSG_ID_NOVEDAD);
  }
}

function assertPeriodo(periodo: string): void {
  if (!esPeriodoRemuneracionValido(periodo)) {
    throw new Error(MSG_PERIODO);
  }
}

function assertPersona(idPersona: number): void {
  if (idPersona == null || idPersona <= 0) {
    throw new Error(MSG_PERSONA);
  }
}

function normalizarCrearInput(input: CrearNovedadMensualInput): CrearNovedadMensualInput {
  return {
    ...input,
    periodo: input.periodo.trim(),
    moneda: normalizarMoneda(input.moneda),
    origen: input.origen ?? 'manual',
    unidad: input.unidad?.trim() ? input.unidad.trim() : null,
    observacion: input.observacion?.trim() ? input.observacion.trim() : null,
    referenciaExterna: input.referenciaExterna?.trim() ? input.referenciaExterna.trim() : null,
  };
}

/** Lo anulado y lo observado no van a descontar días. */
function ausenciaVigente({ estado }: NovedadMensual): boolean {
  return estado !== 'anulada' && estado !== 'rechazada';
}

function mergeParaValidacion(
  actual: NovedadMensual,
  input: ActualizarNovedadMensualInput,
): NovedadMensualValidacionInput {
  return {
    periodo: input.periodo ?? actual.periodo,
    idPersona: input.idPersona ?? actual.idPersona,
    idContrato: input.idContrato !== undefined ? input.idContrato : actual.idContrato,
    idConcepto: input.idConcepto ?? actual.idConcepto,
    categoria: input.categoria ?? actual.categoria,
    tipoMovimiento: input.tipoMovimiento ?? actual.tipoMovimiento,
    cantidad: input.cantidad !== undefined ? input.cantidad : actual.cantidad,
    unidad: input.unidad !== undefined ? input.unidad : actual.unidad,
    monto: input.monto !== undefined ? input.monto : actual.monto,
    moneda: input.moneda ?? actual.moneda,
    origen: input.origen ?? actual.origen,
    fechaEvento: input.fechaEvento !== undefined ? input.fechaEvento : actual.fechaEvento,
    observacion: input.observacion !== undefined ? input.observacion : actual.observacion,
    referenciaExterna:
      input.referenciaExterna !== undefined ? input.referenciaExterna : actual.referenciaExterna,
    codigoMotivoAusencia:
      input.codigoMotivoAusencia !== undefined ? input.codigoMotivoAusencia : actual.codigoMotivoAusencia,
    idLicencia: input.idLicencia !== undefined ? input.idLicencia : actual.idLicencia,
    estado: actual.estado,
  };
}

@Injectable({ providedIn: 'root' })
export class NovedadesMensualesService {
  private readonly repository = inject(NovedadesMensualesRepository);
  private readonly haberesDescuentosService = inject(HaberesDescuentosService);
  private readonly vigencia = inject(NominaVigenciaCalculoService);

  private async assertConceptoPermiteNovedad(idConcepto: number, periodo: string): Promise<void> {
    const ref = new Date(`${periodo.trim()}-01T12:00:00`);
    await this.haberesDescuentosService.resolverSnapshotConceptoParaMovimientoVariableManual(
      idConcepto,
      ref,
    );
  }

  private async assertPuedeAutorizarse(input: NovedadMensualValidacionInput): Promise<void> {
    const esHorasExtra =
      vieneSoloEnHoras(input) && input.idConcepto != null
        ? await this.haberesDescuentosService.esConceptoDeHorasExtra(input.idConcepto)
        : false;
    assertValidacion(validarNovedadMensualInput(input, { paraAprobacion: true, esHorasExtra }));
  }

  /** Lo autorizado cambia el sueldo; lo que aún no se autoriza solo necesita que el mes siga abierto. */
  private async prepararNomina(
    { periodo, idPersona }: Pick<NovedadMensual, 'periodo' | 'idPersona'>,
    cambiaSueldo: boolean,
    motivo: string,
  ): Promise<void> {
    if (cambiaSueldo) await this.vigencia.prepararCambio(periodo, idPersona, motivo);
    else await this.vigencia.exigirMesAbierto(periodo, idPersona);
  }

  /** Al autorizar solo estorba lo ya autorizado: entre dos pendientes se puede elegir cuál vale. */
  private async assertSinSuperponer(
    novedad: NovedadMensualValidacionInput,
    cuentan: (registrada: NovedadMensual) => boolean,
  ): Promise<void> {
    const { periodo, idPersona, categoria, fechaEvento, cantidad, unidad } = novedad;
    if (!periodo || !idPersona || !categoria || !esRegistroAusenciaLicencia(categoria)) return;
    const registradas = await this.repository.listarPorPeriodoYPersona(periodo.trim(), idPersona);
    const otra = ausenciaSuperpuesta(
      {
        categoria,
        fechaEvento: fechaEvento ?? null,
        cantidad: cantidad ?? null,
        unidad: unidad ?? null,
      },
      registradas.filter(cuentan),
    );
    if (otra) throw new Error(mensajeAusenciaSuperpuesta(otra));
  }

  async listarNovedadesPeriodo(periodo: string): Promise<NovedadMensual[]> {
    assertPeriodo(periodo);
    return this.repository.listarPorPeriodo(periodo.trim());
  }

  async listarNovedadesPeriodoYPersona(periodo: string, idPersona: number): Promise<NovedadMensual[]> {
    assertPeriodo(periodo);
    assertPersona(idPersona);
    return this.repository.listarPorPeriodoYPersona(periodo.trim(), idPersona);
  }

  async obtenerNovedad(idNovedad: number): Promise<NovedadMensual | null> {
    assertIdNovedad(idNovedad);
    return this.repository.obtenerPorId(idNovedad);
  }

  validarNovedad(input: NovedadMensualValidacionInput): ResultadoValidacionNovedadMensual {
    return validarNovedadMensualInput(input);
  }

  async guardarBorrador(input: CrearNovedadMensualInput): Promise<NovedadMensual> {
    return this.crearNovedad(input);
  }

  async crearNovedad(
    input: CrearNovedadMensualInput,
    inicial?: EstadoInicialNovedad,
  ): Promise<NovedadMensual> {
    const normalizado = normalizarCrearInput(input);
    const borrador = { ...normalizado, estado: 'borrador' };
    if (inicial?.estado === 'aprobada') await this.assertPuedeAutorizarse(borrador);
    else assertValidacion(validarNovedadMensualInput(borrador));
    if (requiereConceptoCatalogo(normalizado.categoria) && normalizado.idConcepto != null) {
      await this.assertConceptoPermiteNovedad(normalizado.idConcepto, normalizado.periodo);
    }
    await this.assertSinSuperponer(normalizado, ausenciaVigente);
    await this.prepararNomina(
      normalizado,
      inicial?.estado === 'aprobada',
      'Movimiento registrado después del cálculo.',
    );
    return inicial
      ? this.repository.crear(normalizado, inicial)
      : this.repository.crear(normalizado);
  }

  async actualizarNovedad(idNovedad: number, input: ActualizarNovedadMensualInput): Promise<NovedadMensual> {
    assertIdNovedad(idNovedad);
    const actual = await this.obtenerExistente(idNovedad);
    assertValidacion(puedeEditarNovedad(actual));
    const merged = mergeParaValidacion(actual, input);
    assertValidacion(validarNovedadMensualInput(merged));
    if (requiereConceptoCatalogo(merged.categoria!) && merged.idConcepto != null) {
      await this.assertConceptoPermiteNovedad(merged.idConcepto, merged.periodo!);
    }
    await this.assertSinSuperponer(
      merged,
      (otra) => otra.idNovedad !== idNovedad && ausenciaVigente(otra),
    );
    await this.prepararNomina(actual, novedadEnNomina(actual.estado), 'Movimiento modificado.');
    return this.repository.actualizar(idNovedad, input);
  }

  async enviarARevision(idNovedad: number): Promise<NovedadMensual> {
    const actual = await this.obtenerExistente(idNovedad);
    assertValidacion(puedeCambiarEstadoNovedad(actual.estado, 'pendiente_revision'));
    return this.repository.cambiarEstado(idNovedad, 'pendiente_revision');
  }

  async aprobarNovedad(idNovedad: number, usuario: string): Promise<NovedadMensual> {
    const actual = await this.obtenerExistente(idNovedad);
    assertValidacion(puedeAprobarNovedad(actual));
    await this.assertPuedeAutorizarse(actual);
    await this.prepararAutorizacion(actual);
    return this.repository.cambiarEstado(idNovedad, 'aprobada', { aprobadoPor: usuario });
  }

  /**
   * Lleva a «aprobada» lo que falta autorizar, pase por donde pase: borrador y observada
   * recorren antes los estados que les faltan. Se valida primero para no dejarla a medio camino.
   */
  async autorizarNovedad(
    idNovedad: number,
    usuario: string,
    motivo?: string | null,
  ): Promise<NovedadMensual> {
    const actual = await this.obtenerExistente(idNovedad);
    if (!novedadPorAutorizar(actual.estado)) {
      assertValidacion(puedeCambiarEstadoNovedad(actual.estado, 'aprobada'));
    }
    await this.assertPuedeAutorizarse(actual);
    await this.prepararAutorizacion(actual);
    if (actual.estado === 'rechazada') {
      await this.repository.cambiarEstado(idNovedad, 'borrador');
    }
    if (actual.estado !== 'pendiente_revision') {
      await this.repository.cambiarEstado(idNovedad, 'pendiente_revision');
    }
    return this.repository.cambiarEstado(idNovedad, 'aprobada', {
      aprobadoPor: usuario,
      observacion: motivo,
    });
  }

  async rechazarNovedad(idNovedad: number, observacion: string): Promise<NovedadMensual> {
    const actual = await this.obtenerExistente(idNovedad);
    assertValidacion(puedeCambiarEstadoNovedad(actual.estado, 'rechazada'));
    assertValidacion(validarObservacionRechazo(observacion));
    await this.prepararRetiro(actual, 'Movimiento observado.');
    return this.repository.cambiarEstado(idNovedad, 'rechazada', { observacion });
  }

  async anularNovedad(idNovedad: number, observacion?: string | null): Promise<NovedadMensual> {
    const actual = await this.obtenerExistente(idNovedad);
    assertValidacion(puedeAnularNovedad(actual));
    await this.prepararRetiro(actual, 'Movimiento anulado.');
    return this.repository.anular(idNovedad, observacion);
  }

  async eliminarSoloBorrador(idNovedad: number): Promise<void> {
    const actual = await this.obtenerExistente(idNovedad);
    assertValidacion(puedeEliminarNovedad(actual));
    await this.repository.eliminarSoloBorrador(idNovedad);
  }

  private async prepararAutorizacion(actual: NovedadMensual): Promise<void> {
    await this.assertSinSuperponer(
      actual,
      (otra) => otra.idNovedad !== actual.idNovedad && novedadEnNomina(otra.estado),
    );
    await this.prepararNomina(actual, true, 'Movimiento autorizado después del cálculo.');
  }

  /** Lo que nunca entró al sueldo se puede quitar aunque el mes ya esté cerrado. */
  private async prepararRetiro(actual: NovedadMensual, motivo: string): Promise<void> {
    if (novedadEnNomina(actual.estado)) await this.prepararNomina(actual, true, motivo);
  }

  private async obtenerExistente(idNovedad: number): Promise<NovedadMensual> {
    assertIdNovedad(idNovedad);
    const actual = await this.repository.obtenerPorId(idNovedad);
    if (!actual) {
      throw new Error(MSG_NO_ENCONTRADA);
    }
    return actual;
  }
}
