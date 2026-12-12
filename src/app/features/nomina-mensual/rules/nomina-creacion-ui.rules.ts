import type {
  NominaCreatePreview,
  SiguientePasoCreacion,
  TotalesCreacionPreview,
} from '../models/nomina-creacion-preview.models';
import type { NominaPeriodoResumen, TipoNomina } from '../models/nomina-periodo.models';
import {
  estadoNominaToBadge,
  proximoPasoToIcon,
  proximoPasoToLabel,
} from '../containers/administrador-nominas-container/utils/admin-nominas-presentacion.util';
import type { PasoSiguienteNomina } from '../models/nomina-periodo.models';
import { etiquetaPeriodoDesdeYm } from '../../../core/services/periodo-activo.service';

export type TabCreacionPreview = 'incluidos' | 'excluidos' | 'conflictos';

export interface CreacionPreviewEmptyVm {
  kicker: string;
  title: string;
  description: string;
  icon: 'users' | 'user-x' | 'alert-triangle';
}

export interface AvisoNominaExistenteVm {
  title: string;
  message: string;
  detail: string;
  estadoLabel: string;
}

export interface HandoffCreacionPreviewVm {
  texto: string;
  icono: string;
}

const PASO_CREACION_A_BANDEJA: Record<SiguientePasoCreacion, PasoSiguienteNomina> = {
  parameters: 'parametros',
  dotacion: 'dotacion',
};

/** «Julio 2026», igual que el pipe `periodo`. Un texto que no es `aaaa-mm` se devuelve tal cual. */
export function etiquetaPeriodoLegible(periodo: string): string {
  return etiquetaPeriodoDesdeYm(periodo);
}

export function buscarNominaCoincidenteBandeja(
  resumenes: readonly NominaPeriodoResumen[],
  periodo: string,
  empresaId: string,
  tipo: TipoNomina,
): NominaPeriodoResumen | null {
  if (!periodo || !empresaId) return null;
  return resumenes.find(
    (fila) => fila.periodo === periodo
      && fila.empresaId === empresaId
      && fila.tipo === tipo
      && fila.estado !== 'anulada',
  ) ?? null;
}

export function construirAvisoNominaExistente(fila: NominaPeriodoResumen): AvisoNominaExistenteVm {
  const estado = estadoNominaToBadge(fila.estado);
  return {
    title: 'Ya hay una nómina para este período',
    message: `${fila.empresaNombre} · ${etiquetaPeriodoLegible(fila.periodo)} · ${estado.label}`,
    detail: 'Si confirma, se reutilizará la nómina existente sin crear un duplicado.',
    estadoLabel: estado.label,
  };
}

export function inferirSiguientePasoPreview(
  preview: Pick<NominaCreatePreview, 'totales'>,
): SiguientePasoCreacion {
  return preview.totales.incluidos > 0 ? 'dotacion' : 'parameters';
}

export function construirHandoffCreacionPreview(
  preview: Pick<NominaCreatePreview, 'totales'>,
): HandoffCreacionPreviewVm {
  const paso = inferirSiguientePasoPreview(preview);
  const pasoBandeja = PASO_CREACION_A_BANDEJA[paso];
  const n = preview.totales.incluidos;
  const trabajadores = n === 1 ? '1 trabajador incluido' : `${n} trabajadores incluidos`;
  return {
    texto: `${trabajadores} · siguiente paso: ${proximoPasoToLabel(pasoBandeja)}`,
    icono: proximoPasoToIcon(pasoBandeja),
  };
}

export function construirEmptyCreacionPreview(
  tab: TabCreacionPreview,
  totales: TotalesCreacionPreview,
  opciones?: { busquedaActiva?: boolean },
): CreacionPreviewEmptyVm {
  if (opciones?.busquedaActiva) {
    return {
      kicker: 'Sin coincidencias',
      title: 'No hay resultados para la búsqueda',
      description: 'Pruebe con otro nombre o RUT, o limpie el filtro para ver la dotación completa.',
      icon: tab === 'excluidos' ? 'user-x' : 'users',
    };
  }

  if (tab === 'incluidos') {
    return {
      kicker: 'Dotación inicial',
      title: 'Sin trabajadores incluidos',
      description:
        'Verifique contratos vigentes y fichas aptas en Empleados antes de confirmar la creación.',
      icon: 'users',
    };
  }

  if (tab === 'excluidos') {
    return {
      kicker: 'Exclusiones',
      title: 'Sin exclusiones registradas',
      description: 'Todos los trabajadores evaluados cumplen los criterios para la dotación inicial.',
      icon: 'user-x',
    };
  }

  if (totales.conflictos > 0) {
    return {
      kicker: 'Bloqueantes',
      title: 'Revise los conflictos',
      description: 'Resuelva los bloqueantes listados antes de confirmar la creación de la nómina.',
      icon: 'alert-triangle',
    };
  }

  return {
    kicker: 'Conflictos',
    title: 'Sin conflictos detectados',
    description: 'No hay bloqueantes que impidan crear la nómina con la configuración actual.',
    icon: 'alert-triangle',
  };
}

/**
 * G6: nóminas mensuales de meses anteriores que siguen sin cerrar en la misma
 * empresa. Se advierte (no bloquea) al crear la del período elegido.
 */
export function nominasAnterioresAbiertas(
  resumenes: readonly NominaPeriodoResumen[],
  periodo: string,
  empresaId: string,
): NominaPeriodoResumen[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return [];
  return resumenes
    .filter(
      (r) =>
        r.periodo < periodo &&
        r.estado !== 'cerrada' &&
        r.estado !== 'anulada' &&
        r.tipo === 'mensual' &&
        (!empresaId || r.empresaId === empresaId),
    )
    .sort((a, b) => a.periodo.localeCompare(b.periodo));
}

/** Texto del aviso G6: «Quedan sin cerrar: Mayo 2026 y Junio 2026.» */
export function textoAvisoMesesAbiertos(abiertas: readonly NominaPeriodoResumen[]): string | null {
  if (abiertas.length === 0) return null;
  const periodos = [...new Set(abiertas.map((r) => etiquetaPeriodoLegible(r.periodo)))];
  const lista =
    periodos.length === 1
      ? periodos[0]
      : `${periodos.slice(0, -1).join(', ')} y ${periodos[periodos.length - 1]}`;
  return periodos.length === 1
    ? `La nómina de ${lista} sigue sin cerrar. Puede crear esta igual, pero conviene cerrarla primero.`
    : `Las nóminas de ${lista} siguen sin cerrar. Puede crear esta igual, pero conviene cerrarlas primero.`;
}
