import type { EstadoTono } from '../../../shared/components/ui/data-grid/data-grid-piezas';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { sumarDias } from '../../../shared/dominio/feriados';
import { sinCortar } from '../../../shared/dominio/texto-contrato';
import type {
  CampoContrato,
  ContratoEmitido,
  FaltaContrato,
  TipoContratoDocumento,
} from '../models/contrato-documento.model';

export const NOMBRES_TIPO_CONTRATO: Readonly<Record<TipoContratoDocumento, string>> = {
  INDEFINIDO: 'Indefinido',
  PLAZO_FIJO: 'Plazo fijo',
  OBRA_SERVICIO: 'Obra o faena',
};

/** Clave que usa la base, 1 = lunes. */
export const DIAS_SEMANA: readonly { id: number; nombre: string; letra: string }[] = [
  { id: 1, nombre: 'Lunes', letra: 'L' },
  { id: 2, nombre: 'Martes', letra: 'M' },
  { id: 3, nombre: 'Miércoles', letra: 'X' },
  { id: 4, nombre: 'Jueves', letra: 'J' },
  { id: 5, nombre: 'Viernes', letra: 'V' },
  { id: 6, nombre: 'Sábado', letra: 'S' },
  { id: 7, nombre: 'Domingo', letra: 'D' },
];

export const DIAS_PAGO: readonly { id: string; texto: string }[] = [
  { id: 'ultimo_habil', texto: 'Último día hábil' },
  { id: 'ultimo', texto: 'Último día' },
  ...[1, 2, 3, 4, 5].map((dia) => ({ id: String(dia), texto: `Día ${dia} siguiente` })),
];

export const FORMAS_PAGO: readonly { id: string; texto: string }[] = [
  { id: 'transferencia', texto: 'Transferencia' },
  { id: 'cheque', texto: 'Cheque' },
  { id: 'vale_vista', texto: 'Vale vista' },
  { id: 'efectivo', texto: 'Efectivo' },
];

/** Art. 154 bis y 156: con diez o más personas, el reglamento interno; si no, el protocolo. */
export const DOCUMENTOS_ENTREGADOS: readonly { id: string; texto: string }[] = [
  { id: 'reglamento', texto: 'Reglamento interno, con su protocolo de acoso' },
  { id: 'protocolo', texto: 'Protocolo de acoso y violencia' },
  { id: 'aparte', texto: 'Se entregan aparte, con otro recibo' },
];

const fechaEntera = (iso: string): string => sinCortar(formatearFecha(iso));

export interface EstadoContrato {
  texto: string;
  tono: EstadoTono;
}

/**
 * Art. 9 bis: quince días desde que se celebra. La Dirección del Trabajo habla de días hábiles;
 * se cuentan corridos, como dice la ley, que es el plazo más corto.
 */
export const registrarHasta = ({ fecha }: Pick<ContratoEmitido, 'fecha'>): string =>
  sumarDias(fecha, 15);

/** Art. 9 del Código del Trabajo: el plazo corre desde que la persona empieza a trabajar. */
export function estadoContrato(
  { rutaFirmado, firmarHasta, registradoEl, fecha }: ContratoEmitido,
  hoy: string,
): EstadoContrato {
  if (rutaFirmado && registradoEl) return { texto: 'Firmado y registrado', tono: 'listo' };
  const plazo = rutaFirmado ? registrarHasta({ fecha }) : firmarHasta;
  const falta = rutaFirmado ? 'Firmado, por registrar' : 'Por firmar';
  return plazo < hoy
    ? { texto: `${falta}, el plazo venció el ${fechaEntera(plazo)}`, tono: 'critico' }
    : { texto: `${falta}, a más tardar el ${fechaEntera(plazo)}`, tono: 'pendiente' };
}

/** Qué contrato emitido tiene el plazo vencido, para la cabecera de la ficha. `''` si ninguno. */
export function atrasoContrato(
  contratos: readonly ContratoEmitido[],
  idContrato: number | null,
  hoy: string,
): string {
  const atrasado = contratos.find(
    (contrato) =>
      contrato.idContrato === idContrato && estadoContrato(contrato, hoy).tono === 'critico',
  );
  if (!atrasado) return '';
  return atrasado.rutaFirmado ? 'Contrato sin registrar' : 'Contrato sin firmar';
}

/** Lo que muestran los pasos después de emitir, sea un contrato o un anexo. */
export interface PapelEnPasos {
  papel: 'contrato' | 'anexo';
  titulo: string;
  estado: EstadoContrato;
  detalle: string;
  firmado: boolean;
  /** `aaaa-mm-dd`. La ley fija un plazo para firmar el contrato, no para un anexo. */
  firmarHasta: string | null;
  registrarHasta: string;
  registradoEl: string | null;
}

export const pasosDelContrato = (contrato: ContratoEmitido, hoy: string): PapelEnPasos => ({
  papel: 'contrato',
  titulo: `Contrato N° ${contrato.numero}`,
  estado: estadoContrato(contrato, hoy),
  detalle: detalleEmision(contrato),
  firmado: contrato.rutaFirmado !== null,
  firmarHasta: contrato.firmarHasta,
  registrarHasta: registrarHasta(contrato),
  registradoEl: contrato.registradoEl,
});

export interface FilaContrato {
  id: number;
  titulo: string;
  detalle: string;
  estado: EstadoContrato;
  firmado: boolean;
  enlace: (string | number)[];
}

export const enlaceContrato = (idPersona: number, idContrato: number): (string | number)[] => [
  '/empleados',
  idPersona,
  'contrato',
  idContrato,
];

export function filasContrato(contratos: readonly ContratoEmitido[], hoy: string): FilaContrato[] {
  return contratos.map((contrato) => ({
    id: contrato.id,
    titulo: `Contrato de trabajo N° ${contrato.numero}`,
    detalle: detalleEmision(contrato),
    estado: estadoContrato(contrato, hoy),
    firmado: contrato.rutaFirmado !== null,
    enlace: enlaceContrato(contrato.idPersona, contrato.idContrato),
  }));
}

export function detalleEmision({ tipo, emitidoEl, emitidoPor }: ContratoEmitido): string {
  const quien = emitidoPor ? ` por ${emitidoPor}` : '';
  return `${NOMBRES_TIPO_CONTRATO[tipo]}, emitido el ${fechaEntera(emitidoEl)}${quien}`;
}

/** Honorarios no lleva contrato de trabajo; el de casa particular todavía no se crea aquí. */
export function admiteContrato(contrato: Record<string, unknown>): boolean {
  return (
    contrato['relacionLaboral'] === 'CONTRATO' && contrato['tipoContrato'] !== 'CASA_PARTICULAR'
  );
}

const CAMPOS: readonly string[] = [
  'funciones',
  'lugar',
  'obra',
  'variable',
  'horario',
  'colacion',
  'diaPago',
  'formaPago',
  'zona',
  'procedencia',
  'beneficios',
  'documentos',
  'fecha',
  'temas',
  'otro',
  'rige',
  'contratoFecha',
] satisfies CampoContrato[];

/** Separa lo que se corrige en esta pantalla de lo que se corrige en otra. */
export function repartirFaltas(faltan: readonly FaltaContrato[]): {
  aqui: { campo: CampoContrato; texto: string }[];
  fuera: FaltaContrato[];
} {
  const esDeAqui = ({ en, campo }: FaltaContrato) => en === 'datos' && CAMPOS.includes(campo);
  return {
    aqui: faltan
      .filter(esDeAqui)
      .map(({ campo, texto }) => ({ campo: campo as CampoContrato, texto })),
    fuera: faltan.filter((falta) => !esDeAqui(falta)),
  };
}

/** Lo que falta en esta pantalla, por campo: el primero de cada uno. */
export function erroresPorCampo(
  faltan: readonly FaltaContrato[],
): Partial<Record<CampoContrato, string>> {
  return Object.fromEntries(
    repartirFaltas(faltan)
      .aqui.reverse()
      .map(({ campo, texto }) => [campo, `${texto}.`]),
  );
}

export const tituloFaltas = (cantidad: number): string =>
  cantidad === 1 ? 'Falta un dato para emitir' : `Faltan ${cantidad} datos para emitir`;

/** «Contrato N° 14», desde lo que CON-01 deja en el historial de la ficha. */
export function detalleHistorialContrato(datos: unknown): string {
  const { numero } = (datos ?? {}) as { numero?: number };
  return numero ? `Contrato N° ${numero}` : 'Contrato de trabajo';
}
