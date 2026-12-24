/** Historial de una nómina repartido en sus cinco pasos: quién hizo qué y cuándo. */

import type { FilaHistorialAdministrativo } from '../../containers/administrador-nominas-container/utils/admin-nominas-auditoria.presenter';
import {
  ETIQUETA_PASO_NOMINA,
  ORDEN_PASOS_NOMINA,
  type PayrollStepId,
} from '../../models/nomina-generador.models';
import type { EventoAuditoriaNomina } from '../../models/nomina-periodo.models';
import type { EventoTrazabilidadNomina } from '../models/nomina-trazabilidad.models';
import { formatoFechaTrazabilidad } from '../utils/nomina-trazabilidad-presentacion.util';

export interface RegistroPaso {
  id: string;
  texto: string;
  /** Persona y fecha. */
  detalle: string;
  motivo: string | null;
}

export interface GrupoRegistroPaso {
  paso: PayrollStepId;
  titulo: string;
  control: string;
  registros: RegistroPaso[];
}

const CONTROL: Readonly<Record<PayrollStepId, string>> = {
  parameters: 'datos oficiales y de la empresa confirmados',
  dotacion: 'fichas completas y contrato vigente',
  movements: 'movimientos autorizados y cargados',
  calculation: 'cálculo verificado contra el servidor',
  closure: 'aprobación, liquidaciones y cierre',
};

const PASO_DE_ACCION: Readonly<Record<EventoAuditoriaNomina['accion'], PayrollStepId>> = {
  creada: 'dotacion',
  dotacion_confirmada: 'dotacion',
  movimientos_actualizados: 'movements',
  calculo_invalidado: 'calculation',
  calculada: 'calculation',
  validada: 'closure',
  aprobada: 'closure',
  liquidada: 'closure',
  cerrada: 'closure',
  reabierta: 'closure',
  anulada: 'closure',
};

/**
 * La auditoría de la base manda. Un paso sin auditoría (Parámetros no la tiene) muestra lo
 * que registró el generador.
 */
export function registroPorPaso(
  auditoria: readonly EventoAuditoriaNomina[],
  historial: readonly FilaHistorialAdministrativo[],
  trazabilidad: readonly EventoTrazabilidadNomina[],
): GrupoRegistroPaso[] {
  const pasoDe = new Map(auditoria.map((evento) => [evento.id, PASO_DE_ACCION[evento.accion]]));
  return ORDEN_PASOS_NOMINA.map((paso) => {
    const auditados = historial
      .filter((fila) => pasoDe.get(fila.id) === paso)
      .map((fila) => ({
        id: fila.id,
        texto: fila.accion,
        detalle: `${fila.usuario}, ${fila.fechaCorta}`,
        motivo: fila.motivo,
      }));
    return {
      paso,
      titulo: ETIQUETA_PASO_NOMINA[paso],
      control: CONTROL[paso],
      registros: auditados.length > 0 ? auditados : registrosDelGenerador(trazabilidad, paso),
    };
  });
}

function registrosDelGenerador(
  eventos: readonly EventoTrazabilidadNomina[],
  paso: PayrollStepId,
): RegistroPaso[] {
  return eventos
    .filter((evento) => evento.paso === paso)
    .sort((a, b) => b.fechaEvento.localeCompare(a.fechaEvento))
    .map((evento) => ({
      id: evento.idEvento,
      texto: evento.descripcion.replace(/\.$/, ''),
      detalle: `${nombreVisible(evento.usuarioNombre)}, ${formatoFechaTrazabilidad(evento.fechaEvento)}`,
      motivo:
        evento.integridad.estadoIntegridad === 'invalidado'
          ? 'Quedó sin efecto por un cambio posterior'
          : null,
    }));
}

function nombreVisible(nombre: string): string {
  return nombre && nombre !== '—' ? nombre : 'Usuario no informado';
}
