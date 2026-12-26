import type {
  DatosFichaListado,
  EmpleadoFichaDetalle,
  PendienteListado,
} from '../models/empleado-listado.model';
import { TIPO_REGIMEN_OPTIONS } from '../catalogs/prevision.options';
import { textoPendienteFicha } from '../rules/empleado-pendientes-ficha.rules';
import { buildFaltantesCriticosDedup } from '../rules/ficha-empleado-presentacion.rules';
import { TEXTOS_ARREGLO, pendientesVisibles } from '../rules/pendiente-ficha-lugar.rules';
import type { EvaluacionCompletitudEmpleado } from '../utils/empleado-completitud.rules';
import {
  etiquetaCatalogo as etiqueta,
  plural,
  tiposContratoConRespaldo,
} from '../utils/empleado-texto.util';
import type { CatalogosFichaPayload, FichaEmpleadoRaw } from './empleado-ficha-payload.mapper';

/**
 * Lo que el listado muestra o filtra de una ficha ya leída para evaluarla: no pide nada nuevo a la
 * base. Sucursal, AFP y tipo de jornada no están: de ellos solo se lee el id, sin su nombre.
 */
export function datosFichaListado(
  ficha: EmpleadoFichaDetalle,
  catalogos: CatalogosFichaPayload,
  evaluacion: EvaluacionCompletitudEmpleado | undefined,
): DatosFichaListado {
  const { contrato, previsionSalud } = ficha.valoresGuardados as unknown as FichaEmpleadoRaw;
  const honorarios = contrato.relacionLaboral === 'HONORARIOS';
  const { horasSemanales: horas, diasSemanales: dias } = contrato;

  return {
    tipoContrato: honorarios
      ? 'Honorarios'
      : etiqueta(tiposContratoConRespaldo([]), contrato.tipoContrato) || undefined,
    jornada:
      honorarios || !horas
        ? undefined
        : `${plural(horas, 'hora', 'horas')}${dias ? ` en ${plural(dias, 'día', 'días')}` : ' a la semana'}`,
    regimenPrevisional:
      etiqueta(TIPO_REGIMEN_OPTIONS, previsionSalud?.tipoRegimenPrevisional) || undefined,
    salud: etiqueta(catalogos.entidadesSalud, previsionSalud?.idSalud) || undefined,
    pendientes:
      evaluacion && ficha.pasoAltaAvanzada === null ? pendientesListado(evaluacion) : undefined,
  };
}

/** Los mismos textos que muestra la ficha, sin los avisos que no impiden entrar a la nómina. */
function pendientesListado(evaluacion: EvaluacionCompletitudEmpleado): PendienteListado[] {
  return pendientesVisibles(
    buildFaltantesCriticosDedup({
      evaluacion,
      textoPendiente: textoPendienteFicha,
      maximoElementos: Number.POSITIVE_INFINITY,
    }),
  )
    .filter(({ obligatorio }) => obligatorio)
    .map(({ id, titulo, accion, arreglo }) =>
      // «Falta el banco» y «Falta el número de cuenta» se resuelven juntos y se filtran juntos.
      arreglo && accion === 'Registrar'
        ? { id: arreglo, texto: TEXTOS_ARREGLO[arreglo].titulo }
        : { id, texto: titulo },
    );
}
