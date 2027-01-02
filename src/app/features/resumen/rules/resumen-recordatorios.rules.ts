import type { TipoVencimiento, Vencimiento } from '../../vencimientos/models/vencimiento.model';
import { diasEntre } from '../../vencimientos/rules/vencimientos.rules';
import { diaCorto } from './resumen-hilos.rules';

/** Recordatorios propios y avisos del sistema que no son un plazo mensual de la empresa. */
export interface RecordatorioVista {
  clave: string;
  fecha: string;
  /** «Hoy», «Mañana», «Jueves 14». */
  cuando: string;
  titulo: string;
  detalle: string;
  tipo: TipoVencimiento;
  /** Solo los propios se marcan aquí; el resto lleva a su pantalla. */
  idRecordatorio: number | null;
  listo: boolean;
  ruta: string;
  queryParams: Record<string, string>;
}

export interface SeccionRecordatorios {
  titulo: string;
  filas: RecordatorioVista[];
}

interface Familia {
  titulo: (cantidad: number) => string;
  ruta: string;
}

/** Por el comienzo del id. Los contratos se ven uno a uno en Vencimientos. */
const FAMILIAS: Readonly<Record<string, Familia>> = {
  firma: { titulo: (n) => `Firmar ${n} contratos`, ruta: '/vencimientos' },
  'firma-dt': { titulo: (n) => `Registrar ${n} contratos en la DT`, ruta: '/vencimientos' },
  anexo: { titulo: (n) => `Firmar ${n} anexos`, ruta: '/vencimientos' },
  'anexo-dt': { titulo: (n) => `Registrar ${n} anexos en la DT`, ruta: '/vencimientos' },
  'crear-contrato': { titulo: (n) => `Hacer ${n} contratos`, ruta: '/vencimientos' },
  contrato: { titulo: (n) => `Terminan ${n} contratos`, ruta: '/finiquitos' },
  vacaciones: { titulo: (n) => `Dar vacaciones a ${n} personas`, ruta: '/vacaciones' },
  licencia: { titulo: (n) => `Tramitar ${n} licencias médicas`, ruta: '/licencias-medicas' },
  finiquito: { titulo: (n) => `Pagar ${n} finiquitos`, ruta: '/finiquitos' },
};

const familiaDe = ({ id, titulo }: Vencimiento): string => {
  const familia = id.replace(/-\d+$/, '');
  return titulo.startsWith('Registrar en la DT') ? `${familia}-dt` : familia;
};

function cuandoEs(fecha: string, hoy: string): string {
  const dias = diasEntre(hoy, fecha);
  if (dias === 0) return 'Hoy';
  return dias === 1 ? 'Mañana' : diaCorto(fecha, hoy);
}

/**
 * Lo que viene, del más cercano al más lejano. Los avisos del mismo tipo y día van en una sola fila:
 * así 14 contratos por firmar no alargan la lista. `marcados` deja a la vista lo recién resuelto.
 */
export function construirRecordatorios(
  vencimientos: readonly Vencimiento[],
  hoy: string,
  marcados: ReadonlySet<number> = new Set(),
): RecordatorioVista[] {
  const grupos = new Map<string, Vencimiento[]>();
  for (const item of vencimientos) {
    const propio = item.idRecordatorio;
    const visible = !item.listo || (propio !== undefined && marcados.has(propio));
    if (item.mensual || item.fecha < hoy || !visible) continue;
    const clave = propio === undefined ? `${familiaDe(item)}|${item.fecha}` : item.id;
    grupos.set(clave, [...(grupos.get(clave) ?? []), item]);
  }
  return [...grupos].map(([clave, items]) => {
    const [primero] = items;
    const familia = FAMILIAS[clave.split('|')[0]];
    const juntos = items.length > 1 && familia !== undefined;
    return {
      clave,
      fecha: primero.fecha,
      cuando: cuandoEs(primero.fecha, hoy),
      titulo: juntos ? familia.titulo(items.length) : primero.titulo,
      detalle: juntos || primero.detalle === 'Recordatorio propio' ? '' : primero.detalle,
      tipo: primero.tipo,
      idRecordatorio: primero.idRecordatorio ?? null,
      listo: primero.listo,
      ruta: juntos ? familia.ruta : primero.ruta,
      queryParams: juntos ? {} : primero.queryParams,
    };
  });
}

/** Semanas de lunes a domingo, como se leen en un calendario. */
export function seccionesRecordatorios(
  filas: readonly RecordatorioVista[],
  hoy: string,
): SeccionRecordatorios[] {
  const diaSemana = (new Date(hoy).getUTCDay() + 6) % 7;
  const domingo = 6 - diaSemana;
  const tramos: readonly (readonly [string, number])[] = [
    ['Hoy', 0],
    ['Esta semana', domingo],
    ['Próxima semana', domingo + 7],
    ['Más adelante', Infinity],
  ];
  let desde = 0;
  return tramos
    .map(([titulo, hasta]) => {
      const tramo = filas.filter(({ fecha }) => {
        const dias = diasEntre(hoy, fecha);
        return dias >= desde && dias <= hasta;
      });
      desde = Math.max(desde, hasta + 1);
      return { titulo, filas: tramo };
    })
    .filter((seccion) => seccion.filas.length > 0);
}
