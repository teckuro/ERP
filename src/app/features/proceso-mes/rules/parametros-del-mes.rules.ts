import type { EstadoParametrosMes } from '../../parametros-generales/models/parametros-vista.model';
import { avisoParametros } from '../../parametros-generales/presenters/parametros-vista.presenter';
import { evaluarCompletitudParametrosMensual } from '../../parametros-generales/rules/parametros-completitud.rules';
import type { ParametrosDelMes } from '../models/avance-mes.model';

/** Los parámetros se juzgan con el mismo aviso de su pantalla, para que nunca digan otra cosa. */
export function parametrosDelMes(vista: EstadoParametrosMes): ParametrosDelMes {
  const { actual, periodoRemuneracion } = vista;
  const cerrado = periodoRemuneracion?.estado === 'cerrado';
  const aviso = avisoParametros({
    periodo: actual.periodo,
    oficial: !!actual.oficial,
    confirmado: !!actual.config,
    cerrado,
    puedeEditar: false,
    completitud: evaluarCompletitudParametrosMensual({
      periodo: actual.periodo,
      periodoRemuneracion,
      oficial: actual.oficial,
      clienteConfig: actual.config,
      catalogos: actual.catalogos,
    }),
  });
  const listos = !aviso.cantidad;
  // El contexto es «Mayo 2026, falta confirmar»: la cabecera ya dice el mes.
  const nota = listos ? 'listos' : aviso.contexto.split(', ')[1];
  return {
    listos,
    nota: nota.charAt(0).toUpperCase() + nota.slice(1),
    titulo: aviso.titulo,
    detalle: aviso.detalle ?? (listos ? 'Listos para calcular.' : 'Se necesitan para calcular.'),
  };
}
