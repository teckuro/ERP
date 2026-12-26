/** Barra de pasos del generador: qué dice y cómo se marca cada paso según la nómina. */

import {
  ETIQUETA_PASO_NOMINA,
  ORDEN_PASOS_NOMINA,
  type PayrollStepId,
} from '../../models/nomina-generador.models';
import type { NominaPeriodo } from '../../models/nomina-periodo.models';
import {
  esCalculoNoVigente,
  indiceUltimoPasoCompletado,
  MENSAJE_CALCULO_NO_VIGENTE,
  tooltipPasoNoAccesible,
} from '../containers/nomina-mensual-v2-container/facade/nomina-mensual-v2-navegacion';

/** `listo`: ✓. `atencion`: algo por resolver. `pendiente`: solo el número. */
export type MarcaPasoNomina = 'listo' | 'atencion' | 'pendiente';

export interface PasoNominaVista {
  id: PayrollStepId;
  numero: number;
  titulo: string;
  detalle: string;
  marca: MarcaPasoNomina;
  actual: boolean;
  deshabilitado: boolean;
  /** Por qué no se puede abrir, o qué le pasa al paso. */
  ayuda: string | null;
}

export interface EntradaPasosNomina {
  nomina: NominaPeriodo | null;
  pasoActual: PayrollStepId;
  indiceMaximoAccesible: number;
  /** El paso actual está guardando: no se puede avanzar. */
  avanceBloqueado?: boolean;
  /** `null`: todavía no se sabe. */
  movimientosPendientes?: number | null;
  /** Por qué el cálculo vigente quedó antiguo; `null` si sigue al día. */
  motivoRecalcular?: string | null;
}

type Situacion = Pick<PasoNominaVista, 'detalle' | 'marca'>;

export function construirPasosNomina(entrada: EntradaPasosNomina): PasoNominaVista[] {
  const indiceActual = ORDEN_PASOS_NOMINA.indexOf(entrada.pasoActual);
  return ORDEN_PASOS_NOMINA.map((id, indice) => {
    const noAccesible = indice > entrada.indiceMaximoAccesible;
    const vista = situacionPaso(id, indice, entrada);
    return {
      id,
      numero: indice + 1,
      titulo: ETIQUETA_PASO_NOMINA[id],
      ...vista,
      actual: indice === indiceActual,
      deshabilitado: noAccesible || (entrada.avanceBloqueado === true && indice > indiceActual),
      ayuda: noAccesible
        ? tooltipPasoNoAccesible(id)
        : id !== 'calculation'
          ? null
          : esCalculoNoVigente(entrada.nomina?.evidenciaCalculo)
            ? MENSAJE_CALCULO_NO_VIGENTE
            : (entrada.motivoRecalcular ?? null),
    };
  });
}

function situacionPaso(
  id: PayrollStepId,
  indice: number,
  { nomina, movimientosPendientes, motivoRecalcular }: EntradaPasosNomina,
): Situacion {
  const completo = indice <= indiceUltimoPasoCompletado(nomina);
  const segunAvance = (listo: string, falta: string): Situacion =>
    completo ? { detalle: listo, marca: 'listo' } : { detalle: falta, marca: 'pendiente' };

  switch (id) {
    case 'parameters':
      return segunAvance('Confirmados', 'Por confirmar');
    case 'dotacion': {
      const criticas = contarPendientes(nomina, 'critica');
      if (criticas > 0) {
        return {
          detalle: `${contar(criticas, 'crítica', 'críticas')} por resolver`,
          marca: 'atencion',
        };
      }
      const personas = nomina?.trabajadorIds.length ?? 0;
      return segunAvance(
        contar(personas, 'persona', 'personas'),
        personas > 0 ? contar(personas, 'persona', 'personas') : 'Sin personas',
      );
    }
    case 'movements': {
      const pendientes = movimientosPendientes ?? 0;
      if (pendientes > 0) return { detalle: `${pendientes} por cargar`, marca: 'atencion' };
      return segunAvance('Cargados', 'Por revisar');
    }
    case 'calculation': {
      const evidencia = nomina?.evidenciaCalculo;
      if (motivoRecalcular || esCalculoNoVigente(evidencia)) {
        return { detalle: 'Hay que recalcular', marca: 'atencion' };
      }
      return evidencia?.calculoVigente && evidencia.versionCalculo > 0
        ? { detalle: `Versión ${evidencia.versionCalculo}`, marca: 'listo' }
        : { detalle: 'Falta calcular', marca: 'pendiente' };
    }
    case 'closure':
      return situacionCierre(nomina);
  }
}

function situacionCierre(nomina: NominaPeriodo | null): Situacion {
  const pendiente = (detalle: string): Situacion => ({ detalle, marca: 'pendiente' });
  switch (nomina?.estado) {
    case 'cerrada':
      return { detalle: 'Nómina cerrada', marca: 'listo' };
    case 'liquidada':
      return pendiente('Falta cerrar');
    case 'aprobada':
      return pendiente('Falta liquidar');
    case 'validada':
      return pendiente('Falta aprobar');
    case 'calculada': {
      if (esCalculoNoVigente(nomina.evidenciaCalculo)) return pendiente('Espera el cálculo');
      const faltan = contarPendientes(nomina);
      return faltan > 0
        ? { detalle: `Falta resolver ${faltan}`, marca: 'atencion' }
        : pendiente('Falta validar');
    }
    default:
      return pendiente('Espera el cálculo');
  }
}

/** Incidencias que alguien todavía tiene que decidir. */
export function contarPendientes(
  nomina: Pick<NominaPeriodo, 'incidencias'> | null,
  severidad?: 'critica' | 'advertencia',
): number {
  return (nomina?.incidencias ?? []).filter(
    (incidencia) =>
      incidencia.severidad !== 'informativa' &&
      (!severidad || incidencia.severidad === severidad) &&
      (incidencia.estadoDecision ?? 'pendiente') === 'pendiente',
  ).length;
}

/** «1 persona», «12 personas». */
export function contar(cantidad: number, uno: string, varios: string): string {
  return `${cantidad} ${cantidad === 1 ? uno : varios}`;
}
