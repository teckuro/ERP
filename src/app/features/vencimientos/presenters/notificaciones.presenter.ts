import {
  CalendarClock,
  FileSignature,
  FileText,
  HeartPulse,
  Landmark,
  TreePalm,
  type LucideIconData,
} from 'lucide-angular';

import type { GrupoNotificacion, ShellNotificacion } from '../../../layout/shell-notificaciones';
import type { EstadoVencimiento, TipoVencimiento, Vencimiento } from '../models/vencimiento.model';
import { diasEntre } from '../rules/vencimientos.rules';
import { textoPlazo } from './vencimientos-vista.presenter';

/** El ícono con que el menú muestra ese asunto; pagar sueldos usa el de Pagos. */
const ICONO: Readonly<Record<TipoVencimiento, LucideIconData>> = {
  Declaración: FileText,
  Nómina: Landmark,
  Contrato: FileSignature,
  Vacaciones: TreePalm,
  Licencia: HeartPulse,
  Finiquito: FileSignature,
  Recordatorio: CalendarClock,
};

/** Lo que está a tiempo o listo no se notifica. */
const GRUPO: Readonly<Partial<Record<EstadoVencimiento, GrupoNotificacion>>> = {
  vencido: 'vencida',
  hoy: 'hoy',
  proximo: 'proxima',
};

/** Vencimientos que van a la campana, en el mismo orden en que llegan. */
export function presentarNotificaciones(
  vencimientos: readonly Vencimiento[],
  hoy: string,
): ShellNotificacion[] {
  return vencimientos.flatMap((item) => {
    const grupo = GRUPO[item.estado];
    if (!grupo) return [];
    return {
      id: item.id,
      tipo: item.tipo,
      icono: ICONO[item.tipo],
      titulo: item.titulo,
      detalle: item.detalle,
      fecha: item.fecha,
      plazo: textoPlazo(diasEntre(hoy, item.fecha)),
      grupo,
      // Los recordatorios se resuelven en la misma pantalla de Vencimientos.
      ...(item.idRecordatorio === undefined
        ? { ruta: item.ruta, queryParams: item.queryParams }
        : {
            ruta: '/vencimientos',
            queryParams: { recordatorio: String(item.idRecordatorio) },
          }),
    };
  });
}
