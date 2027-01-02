import { Injectable, inject } from '@angular/core';

import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import type { ConceptoListado } from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import { HaberesDescuentosService } from '../../../haberes-descuentos/services/haberes-descuentos.service';
import { NominaVigenciaCalculoService } from '../../services/nomina-vigencia-calculo.service';
import type { FormularioMovimiento, MovimientoVista } from '../models/movimiento-vista.model';
import {
  asignacionDesdeFormulario,
  asignacionTerminada,
  asignacionTerminaEnPeriodo,
  novedadDesdeFormulario,
} from '../rules/movimiento-registro.rules';
import type { FilaImportable } from '../rules/movimientos-importacion.rules';
import { NovedadesMensualesService } from './novedades-mensuales.service';

export interface ContextoRegistro {
  periodo: string;
  /** Id del usuario conectado: queda como quien registra y, si corresponde, autoriza. */
  usuario: string;
  concepto: ConceptoListado | null;
}

export interface FalloRegistro {
  idPersona: number;
  motivo: string;
}

export interface ResultadoRegistro {
  guardados: number;
  fallos: FalloRegistro[];
}

/** Guarda lo que sale del formulario único y de la importación en el registro que corresponde. */
@Injectable({ providedIn: 'root' })
export class RegistroMovimientosService {
  private readonly novedades = inject(NovedadesMensualesService);
  private readonly recurrentes = inject(HaberesDescuentosService);
  private readonly vigencia = inject(NominaVigenciaCalculoService);

  /** Una persona que falla no detiene a las demás: se devuelve quién faltó y por qué. */
  registrar(
    formulario: FormularioMovimiento,
    contexto: ContextoRegistro,
  ): Promise<ResultadoRegistro> {
    return this.porPersona(
      formulario.personas,
      (idPersona) => idPersona,
      async (idPersona) => {
        if (formulario.tipo === 'repite') {
          await this.recalcularPorRecurrente(contexto.periodo, idPersona);
          await this.recurrentes.crear(
            asignacionDesdeFormulario(formulario, idPersona, contexto.concepto),
          );
          return;
        }
        await this.novedades.crearNovedad(
          {
            ...novedadDesdeFormulario(formulario, idPersona, contexto.periodo, contexto.concepto),
            creadoPor: contexto.usuario,
          },
          formulario.autorizaOtraPersona
            ? { estado: 'pendiente_revision' }
            : { estado: 'aprobada', aprobadoPor: contexto.usuario },
        );
      },
    );
  }

  importar(
    filas: readonly FilaImportable[],
    contexto: Omit<ContextoRegistro, 'concepto'>,
  ): Promise<ResultadoRegistro> {
    return this.porPersona(
      filas,
      (fila) => fila.persona.idPersona,
      async (fila) => {
        await this.novedades.crearNovedad(
          {
            periodo: contexto.periodo,
            idPersona: fila.persona.idPersona,
            idConcepto: fila.concepto.idConcepto,
            categoria: 'haber_variable',
            tipoMovimiento: fila.concepto.tipo === 'DESCUENTO' ? 'descuento' : 'haber',
            monto: fila.monto,
            origen: 'importacion',
            creadoPor: contexto.usuario,
          },
          { estado: 'aprobada', aprobadoPor: contexto.usuario },
        );
      },
    );
  }

  async actualizar(
    movimiento: MovimientoVista,
    formulario: FormularioMovimiento,
    contexto: ContextoRegistro,
  ): Promise<void> {
    if (movimiento.asignacion) {
      await this.recalcularPorRecurrente(contexto.periodo, movimiento.idPersona);
      await this.recurrentes.actualizar(
        movimiento.asignacion.idAsignacion,
        asignacionDesdeFormulario(formulario, movimiento.idPersona, contexto.concepto),
      );
      return;
    }
    if (!movimiento.novedad) return;
    await this.novedades.actualizarNovedad(
      movimiento.novedad.idNovedad,
      novedadDesdeFormulario(
        formulario,
        movimiento.idPersona,
        contexto.periodo,
        contexto.concepto,
        movimiento.novedad,
      ),
    );
  }

  /** Lo que se repite sigue contando este mes, salvo que recién empiece: ahí se anula. */
  async terminarOAnular(movimiento: MovimientoVista, periodo: string): Promise<void> {
    if (movimiento.novedad) {
      await this.novedades.anularNovedad(movimiento.novedad.idNovedad);
      return;
    }
    const { asignacion } = movimiento;
    if (!asignacion) return;
    // Terminarlo a fin de mes no cambia este sueldo; anularlo, sí.
    if (asignacionTerminaEnPeriodo(asignacion, periodo)) {
      await this.recurrentes.actualizar(
        asignacion.idAsignacion,
        asignacionTerminada(asignacion, periodo),
      );
      return;
    }
    await this.recalcularPorRecurrente(periodo, movimiento.idPersona);
    await this.recurrentes.cerrarAsignacion(asignacion.idAsignacion);
  }

  private recalcularPorRecurrente(periodo: string, idPersona: number): Promise<void> {
    return this.vigencia.recalcularAbiertas(
      periodo,
      idPersona,
      'Cambió un movimiento que se repite.',
    );
  }

  private async porPersona<T>(
    items: readonly T[],
    idPersona: (item: T) => number,
    guardar: (item: T) => Promise<void>,
  ): Promise<ResultadoRegistro> {
    const resultado: ResultadoRegistro = { guardados: 0, fallos: [] };
    for (const item of items) {
      try {
        await guardar(item);
        resultado.guardados += 1;
      } catch (error: unknown) {
        resultado.fallos.push({
          idPersona: idPersona(item),
          motivo: mensajeErrorParaUsuario(error, 'guardar el movimiento'),
        });
      }
    }
    return resultado;
  }
}
