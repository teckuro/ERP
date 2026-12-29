import type { Json } from '../../../core/models/database.types';
import { codigoJornadaLre } from '../../lre/rules/lre-identificacion.rules';
import { resolverCodigoLreConcepto } from '../../lre/rules/lre-codigo-concepto.rules';
import type { ConceptoDj, FiniquitoDj, JornadaDj, LiquidacionDj } from '../models/dj1887.model';

export interface LiquidacionDjRow {
  id_liquidacion_trabajador: number;
  id_liquidacion_periodo: number;
  id_calculo_periodo?: number | null;
  id_persona: number | null;
  nombre_trabajador: string;
  rut: string | null;
  base_tributable: number | string;
  base_imponible: number | string;
  total_haberes: number | string;
  fecha_pago: string | null;
  estado_revision: string | null;
}

export interface ConceptoDjRow {
  id_liquidacion_trabajador: number;
  tipo: string;
  codigo_lre: string | null;
  monto: number | string;
  metadata: Json;
}

export interface RebajaZonaRow {
  valor_resultado: Json;
  trabajador: { id_calculo_periodo: number; id_persona: number | null };
}

export interface FiniquitoDjRow {
  estado: string;
  termino: string;
  lineas: Json;
  contrato: {
    id_persona: number;
    persona: {
      rut: string;
      dv: string;
      nombres: string;
      apellido_paterno: string;
      apellido_materno: string | null;
    };
  };
}

/** Falta saber a qué mes y tipo de nómina pertenece: eso lo dice su versión. */
export interface LiquidacionLeida extends Omit<LiquidacionDj, 'periodo' | 'esRectificacion'> {
  idVersion: number;
}

const PAGADAS: ReadonlySet<string> = new Set(['pago_registrado', 'documento_enviado']);

type Objeto = { [clave: string]: Json | undefined };
const objeto = (valor: Json | undefined): Objeto =>
  valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : {};

function mapConcepto(fila: ConceptoDjRow): ConceptoDj {
  const metadata = objeto(fila.metadata);
  const { codigo } = objeto(metadata['trazabilidad']);
  const { tributable } = metadata;
  return {
    tipo: fila.tipo,
    codigoLre:
      fila.codigo_lre?.trim() ||
      resolverCodigoLreConcepto(typeof codigo === 'string' ? codigo : null),
    tributable: typeof tributable === 'boolean' ? tributable : null,
    monto: Number(fila.monto),
  };
}

export function mapLiquidacionDj(
  fila: LiquidacionDjRow,
  conceptos: readonly ConceptoDjRow[],
  rebajaZona = 0,
): LiquidacionLeida {
  return {
    idVersion: fila.id_liquidacion_periodo,
    idPersona: fila.id_persona,
    nombre: fila.nombre_trabajador,
    rut: fila.rut,
    baseTributable: Number(fila.base_tributable),
    baseImponible: Number(fila.base_imponible),
    totalHaberes: Number(fila.total_haberes),
    rebajaZona,
    pagada: !!fila.fecha_pago || PAGADAS.has(fila.estado_revision ?? ''),
    fechaPago: fila.fecha_pago,
    conceptos: conceptos.map(mapConcepto),
  };
}

function mapLineas(valor: Json | undefined): { clave: string; monto: number }[] {
  if (!Array.isArray(valor)) return [];
  return valor.map((linea) => {
    const { clave, monto } = objeto(linea);
    return { clave: String(clave ?? ''), monto: Number(monto ?? 0) };
  });
}

export function mapFiniquitoDj({ estado, termino, lineas, contrato }: FiniquitoDjRow): FiniquitoDj {
  const { persona } = contrato;
  const { haberes, descuentos } = objeto(lineas);
  return {
    idPersona: contrato.id_persona,
    nombre: [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
      .filter(Boolean)
      .join(' '),
    rut: `${persona.rut}-${persona.dv}`,
    termino,
    pagado: estado === 'pagado',
    lineas: mapLineas(haberes),
    descuentos: mapLineas(descuentos),
  };
}

/** La jornada exenta del artículo 22 se informa como completa. */
export function jornadaDj(nombre: string | null): JornadaDj | null {
  const codigo = codigoJornadaLre(nombre);
  return codigo === null ? null : codigo === '201' ? 'P' : 'C';
}
