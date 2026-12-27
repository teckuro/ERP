import { formatearClp } from '../../../shared/dominio/moneda';
import type {
  EmpleadoMonedaCatalogOption,
  EmpleadoStringCatalogOption,
} from '../models/empleado-catalogos.model';
import type { TipoContrato } from '../models/empleado.model';

const TIPOS_CONTRATO_BASE: EmpleadoStringCatalogOption<TipoContrato>[] = [
  { value: 'INDEFINIDO', label: 'Indefinido' },
  { value: 'PLAZO_FIJO', label: 'Plazo fijo' },
  { value: 'OBRA_SERVICIO', label: 'Obra o servicio' },
  { value: 'CASA_PARTICULAR', label: 'Casa particular' },
];

/** Los tipos del catálogo o, si la base no los trae, los cuatro de la ley. */
export function tiposContratoConRespaldo(
  catalogo: EmpleadoStringCatalogOption<TipoContrato>[],
): EmpleadoStringCatalogOption<TipoContrato>[] {
  return catalogo.length ? catalogo : TIPOS_CONTRATO_BASE;
}

/** Nombre de una opción de catálogo; vacío si no hay valor o el catálogo no la trae. */
export function etiquetaCatalogo<T>(
  opciones: readonly { value: T; label: string }[],
  valor: T | null | undefined,
): string {
  return valor == null ? '' : (opciones.find((opcion) => opcion.value === valor)?.label ?? '');
}

export function plural(cantidad: number, singular: string, varios: string): string {
  return `${cantidad.toLocaleString('es-CL')} ${cantidad === 1 ? singular : varios}`;
}

/** Une con comas lo que tiene texto. */
export function unirTextos(partes: readonly (string | false | null | undefined)[]): string {
  return partes
    .map((parte) => (parte || '').trim())
    .filter(Boolean)
    .join(', ');
}

/** «$900.000» si es en pesos (o no hay moneda) y «4,2 UF» en las demás. */
export function montoConMoneda(
  monto: number | null | undefined,
  idMoneda: number | null,
  monedas: readonly EmpleadoMonedaCatalogOption[],
): string {
  if (!monto) {
    return '';
  }
  const moneda = monedas.find((opcion) => opcion.value === idMoneda);
  return !moneda || /CLP|PESO/i.test(`${moneda.codigo ?? ''} ${moneda.label}`)
    ? formatearClp(monto)
    : `${monto.toLocaleString('es-CL', { maximumFractionDigits: 4 })} ${moneda.codigo ?? moneda.label}`;
}

/** Los catálogos traen unas AFP con la sigla y otras sin ella. */
export function nombreAfp(etiqueta: string): string {
  return !etiqueta || /^AFP\b/i.test(etiqueta) ? etiqueta : `AFP ${etiqueta}`;
}
