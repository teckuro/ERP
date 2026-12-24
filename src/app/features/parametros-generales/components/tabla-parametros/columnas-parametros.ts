import type { DataGridColumn } from '../../../../shared/components/ui/data-grid';
import { mesCortoDesdeYm } from '../../../../core/services/periodo-activo.service';
import { desplazarPeriodo } from '../../../../shared/dominio/periodo';
import type { ParametroFila, PestanaParametros } from '../../models/parametros-vista.model';
import { TEXTOS_ESTADO_PARAMETRO } from '../../presenters/parametros-vista.presenter';

/** Las columnas de montos llevan el nombre del mes, para comparar de un vistazo. */
export function columnasParametros(
  pestana: PestanaParametros,
  periodo: string,
): DataGridColumn<ParametroFila>[] {
  const columnas: DataGridColumn<ParametroFila>[] = [
    {
      id: 'nombre',
      header: 'Parámetro',
      field: 'nombre',
      minWidth: '210px',
      sortable: false,
      hideable: false,
      priorityResponsive: 'primary',
    },
    {
      id: 'detalle',
      header: 'Para qué sirve',
      field: 'detalle',
      minWidth: '330px',
      sortable: false,
      sinTituloEnMovil: true,
      priorityResponsive: 'secondary',
    },
    {
      id: 'anterior',
      header: mesCortoDesdeYm(desplazarPeriodo(periodo, -1)),
      field: 'anterior',
      width: '140px',
      align: 'right',
      sortable: false,
      priorityResponsive: 'tertiary',
    },
    {
      id: 'actual',
      header: mesCortoDesdeYm(periodo),
      field: 'actual',
      width: '140px',
      align: 'right',
      sortable: false,
      hideable: false,
      destacada: true,
      priorityResponsive: 'secondary',
    },
    {
      id: 'estado',
      header: 'Estado',
      field: 'estado',
      width: '150px',
      sortable: false,
      format: (_, fila) => TEXTOS_ESTADO_PARAMETRO[fila.estado],
      priorityResponsive: 'secondary',
    },
  ];
  if (pestana !== 'empresa') return columnas;
  return [
    ...columnas,
    {
      id: 'acciones',
      header: 'Acciones',
      width: '100px',
      align: 'center',
      sortable: false,
      hideable: false,
    },
  ];
}
