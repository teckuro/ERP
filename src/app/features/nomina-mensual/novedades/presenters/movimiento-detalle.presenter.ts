import { mesCortoDesdeYm } from '../../../../core/services/periodo-activo.service';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import type { MovimientoVista } from '../models/movimiento-vista.model';
import type { NovedadMensualOrigen } from '../models/novedad-mensual.model';
import { asignacionTerminaEnPeriodo } from '../rules/movimiento-registro.rules';
import {
  puedeAnularNovedad,
  puedeCambiarEstadoNovedad,
  puedeEditarNovedad,
  puedeEliminarNovedad,
} from '../rules/novedades-mensuales.rules';
import { valorPactado } from './movimientos-vista.presenter';

export type AccionMovimiento =
  'autorizar' | 'editar' | 'observar' | 'anular' | 'eliminar' | 'terminar';

export interface OpcionMovimiento {
  id: AccionMovimiento;
  etiqueta: string;
  principal?: boolean;
}

export interface DatoMovimiento {
  nombre: string;
  valor: string;
  total?: boolean;
}

export interface TextosConfirmacion {
  titulo: string;
  mensaje: string;
  boton: string;
  /** Etiqueta del motivo; vacío si no hace falta pedirlo. */
  campo: string;
}

const TIPOS: Readonly<Record<MovimientoVista['tipo'], string>> = {
  mes: 'Haber o descuento del mes',
  repite: 'Se repite cada mes',
  ausencia: 'Ausencia o licencia',
};

const ORIGENES: Partial<Record<NovedadMensualOrigen, string>> = {
  importacion: 'Desde un archivo',
  asistencia: 'Control de asistencia',
  integracion_externa: 'Licencias médicas',
  regularizacion: 'Regularización',
  ajuste_administrativo: 'Ajuste administrativo',
};

/** Lo que se muestra de un movimiento; solo aparece lo que tiene dato. */
export function datosMovimiento(movimiento: MovimientoVista, periodo: string): DatoMovimiento[] {
  const { novedad, asignacion } = movimiento;
  const datos: (DatoMovimiento | null)[] = [
    { nombre: 'Tipo', valor: TIPOS[movimiento.tipo] },
    movimiento.tipo === 'ausencia'
      ? null
      : { nombre: 'Monto', valor: movimiento.montoTexto, total: true },
    asignacion && movimiento.monto != null && asignacion.tipoValor !== 'FIJO'
      ? { nombre: 'Se pactó en', valor: valorPactado(asignacion) }
      : null,
    movimiento.tipo === 'ausencia'
      ? { nombre: 'Días', valor: String(movimiento.dias ?? '—'), total: true }
      : null,
    { nombre: nombreDetalle(movimiento), valor: movimiento.detalle },
    movimiento.efecto ? { nombre: 'En el sueldo', valor: movimiento.efecto } : null,
    novedad?.fechaEvento && movimiento.tipo === 'mes' && novedad.cantidad != null
      ? { nombre: 'Fecha', valor: formatearFecha(novedad.fechaEvento) }
      : null,
    asignacion?.vigenciaInicio
      ? { nombre: 'Desde', valor: formatearFecha(asignacion.vigenciaInicio) }
      : null,
    asignacion?.vigenciaFin
      ? { nombre: 'Hasta', valor: formatearFecha(asignacion.vigenciaFin) }
      : null,
    novedad?.referenciaExterna
      ? {
          nombre: movimiento.tipo === 'ausencia' ? 'Folio o referencia' : 'Referencia',
          valor: novedad.referenciaExterna,
        }
      : null,
    observacionVisible(movimiento),
    novedad && ORIGENES[novedad.origen]
      ? { nombre: 'Llegó por', valor: ORIGENES[novedad.origen] ?? '' }
      : null,
    novedad ? { nombre: 'Registrado', valor: formatearFecha(novedad.fechaCreacion) } : null,
    movimiento.estado === 'listo' && novedad?.fechaAprobacion
      ? { nombre: 'Autorizado', valor: formatearFecha(novedad.fechaAprobacion) }
      : null,
    movimiento.estado === 'anulado'
      ? { nombre: 'Estado', valor: `Anulado, no entra a la nómina de ${mes(periodo)}` }
      : null,
  ];
  return datos.filter((dato): dato is DatoMovimiento => dato !== null);
}

function nombreDetalle({ tipo, detalle }: MovimientoVista): string {
  if (tipo === 'ausencia') return 'Fechas';
  return /^\d{2}-\d{2}-\d{4}$/.test(detalle) ? 'Fecha' : 'Detalle';
}

/** Si la observación ya está destacada arriba como motivo, no se repite abajo. */
function observacionVisible(movimiento: MovimientoVista): DatoMovimiento | null {
  const texto = (
    movimiento.novedad?.observacion ??
    movimiento.asignacion?.observacion ??
    ''
  ).trim();
  return texto && texto !== movimiento.motivo ? { nombre: 'Observación', valor: texto } : null;
}

function mes(periodo: string): string {
  return mesCortoDesdeYm(periodo).toLowerCase();
}

export function accionesMovimiento(
  movimiento: MovimientoVista,
  periodo: string,
): OpcionMovimiento[] {
  const { novedad, asignacion } = movimiento;
  if (asignacion) {
    return [
      { id: 'editar', etiqueta: 'Editar' },
      asignacionTerminaEnPeriodo(asignacion, periodo)
        ? { id: 'terminar', etiqueta: 'Terminar' }
        : { id: 'anular', etiqueta: 'Anular' },
    ];
  }
  if (!novedad || movimiento.estado === 'anulado') return [];
  const acciones: OpcionMovimiento[] = [];
  if (movimiento.estado === 'autorizar') {
    acciones.push({ id: 'autorizar', etiqueta: 'Autorizar', principal: true });
  }
  if (puedeEditarNovedad(novedad).valido) acciones.push({ id: 'editar', etiqueta: 'Editar' });
  if (puedeCambiarEstadoNovedad(novedad.estado, 'rechazada').valido) {
    acciones.push({ id: 'observar', etiqueta: 'Observar' });
  }
  if (puedeEliminarNovedad(novedad).valido) {
    acciones.push({ id: 'eliminar', etiqueta: 'Eliminar' });
  } else if (puedeAnularNovedad(novedad).valido) {
    acciones.push({ id: 'anular', etiqueta: 'Anular' });
  }
  return acciones;
}

export function textosConfirmacion(
  accion: Exclude<AccionMovimiento, 'editar'>,
  movimiento: MovimientoVista,
  periodo: string,
): TextosConfirmacion {
  const nombreMes = mes(periodo);
  switch (accion) {
    case 'autorizar':
      return {
        titulo: 'Autorizar movimiento',
        mensaje: movimiento.motivo ? `${movimiento.motivo.replace(/\.$/, '')}.` : '',
        boton: 'Autorizar',
        campo: 'Por qué está correcto',
      };
    case 'observar':
      return {
        titulo: 'Observar movimiento',
        mensaje: 'Quedará marcado y fuera de la nómina hasta que alguien lo autorice.',
        boton: 'Observar',
        campo: 'Qué hay que revisar',
      };
    case 'terminar':
      return {
        titulo: '¿Terminar este movimiento?',
        mensaje: `Se aplica por última vez en ${nombreMes}. Lo ya pagado no cambia.`,
        boton: 'Terminar',
        campo: '',
      };
    case 'eliminar':
      return {
        titulo: '¿Eliminar este borrador?',
        mensaje: 'Se borra por completo y no se puede recuperar.',
        boton: 'Eliminar',
        campo: '',
      };
    case 'anular':
      return {
        titulo: '¿Anular este movimiento?',
        mensaje: movimiento.asignacion
          ? `No se incluirá en la nómina de ${nombreMes} ni en las siguientes.`
          : `No se incluirá en la nómina de ${nombreMes}.`,
        boton: 'Anular',
        campo: '',
      };
  }
}
