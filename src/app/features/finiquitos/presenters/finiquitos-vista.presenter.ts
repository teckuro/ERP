import type { ShellAviso } from '../../../layout/shell-page-context.service';
import { liquidoEnPalabras } from '../../../shared/components/documento-liquidacion-sheet/liquidacion-en-palabras';
import { formatearFecha, formatearFechaHora } from '../../../shared/dominio/fecha';
import { formatearClp } from '../../../shared/dominio/moneda';
import { CAUSALES_TERMINO_LRE } from '../../empleados/catalogs/causal-termino-lre.options';
import type {
  Comprobaciones,
  EstadoFiniquito,
  EventoFiniquito,
  Finiquito,
  FormaPagoFiniquito,
  MinistroDeFe,
} from '../models/finiquito.model';
import type { Linea } from '../rules/calculo-finiquito.rules';
import { avisoUfProvisional, usaUf } from '../rules/uf-finiquito.rules';

export type TonoVista = 'listo' | 'curso' | 'neutro' | 'pendiente' | 'critico';

/** En el orden en que se listan: primero lo que pide trabajo. */
export const ESTADOS_FINIQUITO: Readonly<
  Record<EstadoFiniquito, { texto: string; tono: TonoVista }>
> = {
  revision: { texto: 'Por revisar', tono: 'pendiente' },
  aprobado: { texto: 'Por firmar', tono: 'curso' },
  firmado: { texto: 'Por pagar', tono: 'curso' },
  pagado: { texto: 'Pagado', tono: 'listo' },
  anulado: { texto: 'Anulado', tono: 'neutro' },
};

export const MINISTROS_DE_FE: Readonly<Record<Exclude<MinistroDeFe, 'recibo'>, string>> = {
  notario: 'Notario',
  inspeccion: 'Inspección del Trabajo',
  mi_dt: 'Portal Mi DT',
  registro_civil: 'Registro Civil',
  sindicato: 'Delegado sindical o presidente del sindicato',
  municipal: 'Secretario municipal',
};

export const FORMAS_PAGO: Readonly<Record<FormaPagoFiniquito, string>> = {
  transferencia: 'Transferencia',
  cheque: 'Cheque o vale vista',
  efectivo: 'Efectivo',
};

export const PASOS_FINIQUITO = ['Cálculo', 'Aprobación', 'Firma', 'Pago'] as const;

/** Paso en curso; 4: todo hecho. */
const PASO_DE_ESTADO: Readonly<Record<EstadoFiniquito, number | null>> = {
  revision: 0,
  aprobado: 2,
  firmado: 3,
  pagado: 4,
  anulado: null,
};

export const textoCausal = (causal: number): string =>
  CAUSALES_TERMINO_LRE.find((c) => c.value === causal)?.label ?? `Causal ${causal}`;

const MUERTE = 5;

/** Con fallecimiento no hay firma del trabajador: se registra un recibo. */
export const esFallecimiento = (causal: number): boolean => causal === MUERTE;

export const textoEstado = ({ estado, causal }: Pick<Finiquito, 'estado' | 'causal'>): string =>
  estado === 'aprobado' && esFallecimiento(causal)
    ? 'Falta recibo'
    : ESTADOS_FINIQUITO[estado].texto;

/** Firmar y pagar exigen que el contrato siga con el término anotado al aprobar. */
export const contratoCambio = (f: Finiquito): boolean =>
  (f.estado === 'aprobado' || f.estado === 'firmado') &&
  (f.trabajador.fechaTermino !== f.termino || f.trabajador.causalTermino !== f.causal);

export const avisoUfDe = (f: Finiquito): string =>
  f.estado === 'revision' && usaUf(f.haberes)
    ? avisoUfProvisional(f.ufPeriodo, f.fechaPagoPrevista)
    : '';

export const enProceso = (estado: EstadoFiniquito): boolean =>
  estado !== 'pagado' && estado !== 'anulado';

export interface FilaFiniquito {
  id: number;
  idContrato: number;
  nombre: string;
  rut: string;
  area: string;
  causal: string;
  termino: string;
  /** Plazo legal o, ya pagado, la fecha de pago: para ordenar. */
  pagarAntes: string;
  pagarAntesTexto: string;
  estado: EstadoFiniquito;
  estadoTexto: string;
  ordenEstado: number;
  tono: TonoVista;
  total: number;
}

export function filasFiniquito(finiquitos: readonly Finiquito[], hoy: string): FilaFiniquito[] {
  const orden = Object.keys(ESTADOS_FINIQUITO);
  return finiquitos
    .map((f) => {
      const pagado = f.estado === 'pagado' && f.pagadoEl;
      const vencido = enProceso(f.estado) && f.plazoPago < hoy;
      return {
        id: f.id,
        idContrato: f.idContrato,
        nombre: f.trabajador.nombre,
        rut: f.trabajador.rut,
        area: f.trabajador.area,
        causal: textoCausal(f.causal),
        termino: f.termino,
        pagarAntes: pagado ? f.pagadoEl! : f.plazoPago,
        pagarAntesTexto:
          f.estado === 'anulado'
            ? '—'
            : pagado
              ? `Pagado ${formatearFecha(f.pagadoEl)}`
              : formatearFecha(f.plazoPago),
        estado: f.estado,
        estadoTexto: textoEstado(f),
        ordenEstado: orden.indexOf(f.estado),
        tono: vencido ? ('critico' as const) : ESTADOS_FINIQUITO[f.estado].tono,
        total: f.total,
      };
    })
    .sort((a, b) => a.ordenEstado - b.ordenEstado || a.pagarAntes.localeCompare(b.pagarAntes));
}

const TITULOS_AVISO: Partial<Record<EstadoFiniquito, string>> = {
  revision: 'Revise y apruebe el finiquito de',
  aprobado: 'Falta la firma del finiquito de',
  firmado: 'Falta pagar el finiquito de',
};

/** El de plazo más antiguo entre los que no se han pagado. */
export function avisoFiniquitos(finiquitos: readonly Finiquito[]): {
  aviso: Omit<ShellAviso, 'accion'>;
  urgente: Finiquito | null;
} {
  const vivos = finiquitos
    .filter((f) => enProceso(f.estado))
    .sort((a, b) => a.plazoPago.localeCompare(b.plazoPago));
  const urgente = vivos[0] ?? null;
  return {
    urgente,
    aviso: urgente
      ? {
          contexto: 'Finiquitos',
          titulo: `${
            urgente.estado === 'aprobado' && esFallecimiento(urgente.causal)
              ? 'Falta registrar el recibo del finiquito de'
              : TITULOS_AVISO[urgente.estado]
          } ${urgente.trabajador.nombre}`,
          detalle: `Pagar a más tardar el ${formatearFecha(urgente.plazoPago)}`,
          cantidad: vivos.length,
        }
      : { contexto: 'Finiquitos', titulo: 'No hay finiquitos en proceso' },
  };
}

export interface Paso {
  nombre: string;
  estado: 'hecho' | 'actual' | 'pendiente';
}

export function camino(estado: EstadoFiniquito, causal?: number): Paso[] {
  const actual = PASO_DE_ESTADO[estado];
  if (actual === null) return [];
  return PASOS_FINIQUITO.map((paso, i) => ({
    nombre: paso === 'Firma' && esFallecimiento(causal ?? 0) ? 'Recibo' : paso,
    estado: i < actual ? 'hecho' : i === actual ? 'actual' : 'pendiente',
  }));
}

export interface Plazo {
  texto: string;
  nota: string;
  vencido: boolean;
}

export function plazoDe(finiquito: Finiquito, hoy: string): Plazo {
  const dias = Math.round((Date.parse(hoy) - Date.parse(finiquito.plazoPago)) / 86_400_000);
  return {
    texto: formatearFecha(finiquito.plazoPago),
    vencido: dias > 0,
    nota:
      dias > 0
        ? `Vencido hace ${dias} ${dias === 1 ? 'día' : 'días'}`
        : 'Diez días hábiles desde el término',
  };
}

export interface Comprobacion {
  clave: keyof Comprobaciones;
  texto: string;
  marcada: boolean;
}

/** Lo que se revisa antes de aprobar. Con renuncia o mutuo acuerdo no hay carta de aviso. */
export function comprobacionesDe(finiquito: Finiquito): Comprobacion[] {
  const primera = esFallecimiento(finiquito.causal)
    ? 'Tiene el certificado de defunción'
    : finiquito.causal === 4
      ? 'La renuncia está ratificada ante ministro de fe'
      : finiquito.causal === 3
        ? 'El acuerdo está ratificado ante ministro de fe'
        : 'Se envió la carta de aviso al trabajador, con copia a la DT';
  return [
    { clave: 'avisoEnviado', texto: primera, marcada: finiquito.avisoEnviado },
    {
      clave: 'cotizacionesPagadas',
      texto: 'Las cotizaciones están pagadas hasta el último mes',
      marcada: finiquito.cotizacionesPagadas,
    },
    {
      clave: 'alimentosRevisado',
      texto: 'Se revisó si hay retención por pensión de alimentos',
      marcada: finiquito.alimentosRevisado,
    },
  ];
}

export interface EmpresaDocumento {
  razonSocial: string;
  rut: string;
  firma: string;
}

export interface Documento {
  titulo: string;
  /** `null`: se imprime; si no, la marca que impide usarlo. */
  marca: 'Borrador' | 'Anulado' | null;
  fallecimiento: boolean;
  empresa: string;
  rutEmpresa: string;
  trabajador: string;
  rut: string;
  parrafo: string;
  haberes: Linea[];
  descuentos: Linea[];
  total: string;
  totalPalabras: string;
  cotizaciones: string;
  reserva: string;
  firmaTrabajador: string;
  recibe: string;
  firmaEmpresa: string;
}

export function documentoFiniquito(finiquito: Finiquito, empresa: EmpresaDocumento): Documento {
  const { trabajador } = finiquito;
  const rutEmpresa = empresa.rut ? `, RUT ${empresa.rut},` : '';
  const fallecimiento = esFallecimiento(finiquito.causal);
  const sujetos = fallecimiento
    ? `${empresa.razonSocial}${rutEmpresa} deja constancia de que el contrato de trabajo de ` +
      `${trabajador.nombre}, RUT ${trabajador.rut},`
    : `${empresa.razonSocial}${rutEmpresa} y ${trabajador.nombre}, RUT ${trabajador.rut}, ` +
      `dejan constancia de que el contrato de trabajo`;
  const firma = fallecimiento
    ? finiquito.firmadoEl
      ? `Recibido el ${formatearFecha(finiquito.firmadoEl)} por ${finiquito.recibe}`
      : 'Pendiente'
    : finiquito.firmadoEl && finiquito.firmadoAnte && finiquito.firmadoAnte !== 'recibo'
      ? `Firmado el ${formatearFecha(finiquito.firmadoEl)} ante ${MINISTROS_DE_FE[finiquito.firmadoAnte]}`
      : 'Pendiente';
  return {
    titulo: fallecimiento ? 'Recibo de pago por fallecimiento' : 'Finiquito de contrato de trabajo',
    marca:
      finiquito.estado === 'revision'
        ? 'Borrador'
        : finiquito.estado === 'anulado'
          ? 'Anulado'
          : null,
    fallecimiento,
    empresa: empresa.razonSocial,
    rutEmpresa: empresa.rut,
    trabajador: trabajador.nombre,
    rut: trabajador.rut,
    parrafo:
      `${sujetos} iniciado el ` +
      `${formatearFecha(trabajador.inicio)} terminó el ${formatearFecha(finiquito.termino)} por ` +
      `la causal: ${textoCausal(finiquito.causal)}.`,
    haberes: finiquito.haberes,
    descuentos: finiquito.descuentos,
    total: formatearClp(finiquito.total),
    totalPalabras: liquidoEnPalabras(finiquito.total),
    cotizaciones: finiquito.cotizacionesPagadas
      ? 'El empleador declara que las cotizaciones previsionales del trabajador están pagadas ' +
        'hasta el último día del mes anterior al del término (art. 162 del Código del Trabajo).'
      : '',
    reserva: fallecimiento ? '' : finiquito.reserva,
    firmaTrabajador: firma,
    recibe: finiquito.recibe,
    firmaEmpresa: empresa.firma,
  };
}

const ACCIONES: Readonly<Record<EventoFiniquito['accion'], string>> = {
  creado: 'Creado',
  editado: 'Editado',
  aprobado: 'Aprobado',
  devuelto: 'Vuelto a revisión',
  firmado: 'Firma registrada',
  pagado: 'Pagado',
  anulado: 'Anulado',
  eliminado: 'Eliminado',
};

export interface LineaHistorial {
  id: number;
  accion: string;
  fecha: string;
  usuario: string;
}

export const historialFiniquito = (
  eventos: readonly EventoFiniquito[],
  causal?: number,
): LineaHistorial[] =>
  eventos.map((e) => ({
    id: e.id,
    accion:
      e.accion === 'firmado' && esFallecimiento(causal ?? 0)
        ? 'Recibo registrado'
        : (ACCIONES[e.accion] ?? e.accion),
    fecha: formatearFechaHora(e.fecha),
    usuario: e.usuario,
  }));
