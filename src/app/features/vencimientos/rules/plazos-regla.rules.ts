import {
  columnaDe,
  type MarcaRegla,
} from '../../../shared/components/ui/regla-dias/regla-dias.rules';
import type { ObligacionMensual, TipoVencimiento, Vencimiento } from '../models/vencimiento.model';
import { diasEntre, moverPeriodo, nombreMes, ultimoDiaHabil } from './vencimientos.rules';

const ETIQUETA_MENSUAL: Readonly<Record<ObligacionMensual, string>> = {
  sueldos: 'Sueldos',
  previred: 'Previred',
  libro: 'Libro',
};

const ETIQUETA_TIPO: Readonly<Record<TipoVencimiento, string>> = {
  Declaración: 'Declarar',
  Nómina: 'Sueldos',
  Contrato: 'Contrato',
  Vacaciones: 'Vacaciones',
  Licencia: 'Licencia',
  Finiquito: 'Finiquito',
  Recordatorio: 'Aviso',
};

const CORTO: Readonly<Record<ObligacionMensual, string | null>> = {
  // Puede haber dos pagos a la vista: el mes los distingue.
  sueldos: null,
  previred: 'Pagar Previred',
  libro: 'Enviar el Libro',
};

/** Un plazo de la empresa que cae en la regla de días. */
export interface PlazoMensual {
  id: string;
  fecha: string;
  dias: number;
  /** Ej.: «Pagar Previred de diciembre». */
  titulo: string;
  /** Ej.: «Pagar Previred». */
  corto: string;
  obligacion: ObligacionMensual;
  periodo: string;
  /** `null`: todavía no hay nada que abrir (los sueldos del mes que viene). */
  destino: Pick<Vencimiento, 'ruta' | 'queryParams'> | null;
}

/**
 * Sueldos, Previred y Libro que siguen pendientes en las próximas cinco semanas. El pago del mes que
 * viene aún no es un vencimiento, pero se muestra si ya entra en el calendario.
 */
export function plazosMensuales(
  vencimientos: readonly Vencimiento[],
  hoy: string,
  conNomina: boolean,
): PlazoMensual[] {
  const plazos = vencimientos.flatMap((item): PlazoMensual[] => {
    if (item.listo || !item.mensual || columnaDe(hoy, item.fecha) === null) return [];
    const { id, fecha, titulo, mensual, ruta, queryParams } = item;
    return [
      {
        id,
        fecha,
        titulo,
        corto: CORTO[mensual.obligacion] ?? titulo,
        ...mensual,
        dias: diasEntre(hoy, fecha),
        destino: { ruta, queryParams },
      },
    ];
  });
  const periodo = moverPeriodo(hoy.slice(0, 7), 1);
  const fecha = ultimoDiaHabil(periodo);
  if (conNomina && columnaDe(hoy, fecha) !== null) {
    const titulo = `Pagar los sueldos de ${nombreMes(periodo, periodo)}`;
    plazos.push({
      id: `sueldos-${periodo}`,
      fecha,
      dias: diasEntre(hoy, fecha),
      titulo,
      corto: titulo,
      obligacion: 'sueldos',
      periodo,
      destino: null,
    });
  }
  return plazos.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Todo lo pendiente que cae en la regla. Lo de la empresa va primero: es lo que se nombra. */
export function marcasDeRegla(
  vencimientos: readonly Vencimiento[],
  hoy: string,
  conNomina: boolean,
): MarcaRegla[] {
  const mensuales = plazosMensuales(vencimientos, hoy, conNomina).map((plazo) => ({
    fecha: plazo.fecha,
    etiqueta: ETIQUETA_MENSUAL[plazo.obligacion],
    detalle: plazo.titulo,
  }));
  const otros = vencimientos
    .filter((item) => !item.listo && !item.mensual && columnaDe(hoy, item.fecha) !== null)
    .map(({ fecha, tipo, titulo }) => ({ fecha, etiqueta: ETIQUETA_TIPO[tipo], detalle: titulo }));
  return [...mensuales, ...otros].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

const enMinuscula = (texto: string): string => texto.charAt(0).toLowerCase() + texto.slice(1);

/** «Quedan 2 días para pagar los sueldos de diciembre». */
export function cuentaRegresiva({ dias, titulo }: Pick<PlazoMensual, 'dias' | 'titulo'>): string {
  const tarea = enMinuscula(titulo);
  if (dias === 0) return `Hoy es el último día para ${tarea}`;
  return dias === 1 ? `Queda 1 día para ${tarea}` : `Quedan ${dias} días para ${tarea}`;
}

/** Botón que lleva a la pantalla donde se resuelve. */
export function accionDePlazo({ ruta, queryParams }: Pick<Vencimiento, 'ruta' | 'queryParams'>) {
  const pantalla = ruta.split('/').filter(Boolean);
  if (queryParams['pestana'])
    return queryParams['pestana'] === 'lre' ? 'Ir al Libro' : 'Ir a Previred';
  if (pantalla.includes('nominas')) return queryParams['nueva'] ? 'Crear nómina' : 'Ir a la nómina';
  if (pantalla[0] === 'empleados')
    return pantalla.includes('anexo') ? 'Ir al anexo' : 'Ir al contrato';
  const nombres: Readonly<Record<string, string>> = {
    liquidaciones: 'Ir a Liquidaciones',
    finiquitos: 'Ir a Finiquitos',
    vacaciones: 'Ir a Vacaciones',
    'licencias-medicas': 'Ir a Licencias',
  };
  return nombres[pantalla[pantalla.length - 1]] ?? 'Resolver';
}
