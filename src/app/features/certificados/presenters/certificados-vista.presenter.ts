import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearClp } from '../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import { diasTexto } from '../../vacaciones/presenters/vacaciones-vista.presenter';
import {
  TIPOS_CERTIFICADO,
  type Certificado,
  type CertificadoEmitido,
  type ContenidoCertificado,
  type TrabajadorCertificable,
} from '../models/certificado.model';

export interface FilaCertificado extends Certificado {
  numeroTexto: string;
  tipoTexto: string;
}

export interface LineaCertificado {
  titulo: string;
  detalle: string;
  valor: string;
}

export interface DocumentoCertificado {
  numero: string;
  titulo: string;
  nombre: string;
  parrafo: string;
  lineas: LineaCertificado[];
  total: LineaCertificado | null;
  cierre: string;
  /** Ciudad y fecha. */
  lugar: string;
  empresa: ContenidoCertificado['empresa'];
}

const CONTRATOS: Readonly<Record<string, string>> = {
  INDEFINIDO: 'con contrato indefinido',
  PLAZO_FIJO: 'con contrato a plazo fijo',
  OBRA_SERVICIO: 'con contrato por obra o faena',
};

export const numeroCertificado = (numero: number): string => String(numero).padStart(4, '0');

export function filasCertificado(certificados: readonly Certificado[]): FilaCertificado[] {
  return certificados.map((c) => ({
    ...c,
    numeroTexto: numeroCertificado(c.numero),
    tipoTexto: TIPOS_CERTIFICADO[c.tipo],
  }));
}

/** Con quien tiene más de un contrato o uno terminado, se dice cuál es. */
export function opcionesTrabajador(trabajadores: readonly TrabajadorCertificable[]) {
  const veces = new Map<number, number>();
  for (const t of trabajadores) veces.set(t.idPersona, (veces.get(t.idPersona) ?? 0) + 1);
  return trabajadores.map((t) => {
    const cual = t.terminado
      ? t.fechaTermino
        ? `terminó el ${formatearFecha(t.fechaTermino)}`
        : 'contrato terminado'
      : (veces.get(t.idPersona) ?? 0) > 1
        ? `desde el ${formatearFecha(t.inicio)}`
        : '';
    return {
      value: t.idContrato,
      label: cual ? `${t.nombre} (${cual})` : t.nombre,
      searchText: `${t.nombre} ${t.rut}`,
    };
  });
}

/** El contrato vigente más reciente de la persona; si no hay, el último que tuvo. */
export function contratoDePersona(
  trabajadores: readonly TrabajadorCertificable[],
  idPersona: number,
): number | null {
  const suyos = trabajadores
    .filter((t) => t.idPersona === idPersona)
    .sort((a, b) => Number(a.terminado) - Number(b.terminado) || b.inicio.localeCompare(a.inicio));
  return suyos[0]?.idContrato ?? null;
}

function parrafo({ empresa, trabajador, contrato }: ContenidoCertificado): string {
  const partes = [`${empresa.razonSocial} certifica que ${trabajador.nombre}`];
  partes.push(`RUT ${trabajador.rut}`);
  if (contrato.termino) {
    partes.push(
      `trabajó en la empresa desde el ${formatearFecha(contrato.inicio)} hasta el ${formatearFecha(contrato.termino)}`,
    );
  } else {
    partes.push(`trabaja en la empresa desde el ${formatearFecha(contrato.inicio)}`);
    const tipo = CONTRATOS[contrato.tipo ?? ''];
    if (tipo) {
      const hasta =
        contrato.tipo === 'PLAZO_FIJO' && contrato.finContrato
          ? ` hasta el ${formatearFecha(contrato.finContrato)}`
          : '';
      partes.push(`${tipo}${hasta}`);
    }
  }
  if (contrato.cargo) partes.push(`como ${contrato.cargo}`);
  if (contrato.departamento) partes.push(`en el departamento de ${contrato.departamento}`);
  return `${partes.join(', ')}.`;
}

/** «Arriendo» pasa a «arriendo»; una sigla como «AFP» queda igual. */
function enMinuscula(texto: string): string {
  return /^\p{Lu}(?!\p{Lu})/u.test(texto) ? texto[0].toLowerCase() + texto.slice(1) : texto;
}

export function documentoCertificado(certificado: CertificadoEmitido): DocumentoCertificado {
  const { contenido, tipo, destino, emitidoEl } = certificado;
  const lineas: LineaCertificado[] = contenido.renta.map((mes) => ({
    titulo: formatearPeriodo(mes.periodo),
    detalle: `Haberes ${formatearClp(mes.haberes)}, descuentos ${formatearClp(mes.descuentos)}`,
    valor: formatearClp(mes.liquido),
  }));
  const promedio = contenido.renta.reduce((suma, mes) => suma + mes.liquido, 0) / lineas.length;
  if (contenido.vacaciones) {
    const { dias, al } = contenido.vacaciones;
    lineas.push({
      titulo: `Saldo al ${formatearFecha(al)}`,
      detalle: '',
      valor: `${diasTexto(dias)} ${dias === 1 ? 'día hábil' : 'días hábiles'}`,
    });
  }
  const motivo = destino?.trim().replace(/\.+$/, '');
  return {
    numero: numeroCertificado(certificado.numero),
    titulo: TIPOS_CERTIFICADO[tipo],
    nombre: certificado.nombre,
    parrafo: parrafo(contenido),
    lineas,
    total: contenido.renta.length
      ? { titulo: 'Promedio líquido', detalle: '', valor: formatearClp(Math.round(promedio)) }
      : null,
    cierre: `Se emite para ${motivo ? enMinuscula(motivo) : 'los fines que estime convenientes'}.`,
    lugar: [contenido.empresa.ciudad, formatearFecha(emitidoEl)].filter(Boolean).join(', '),
    empresa: contenido.empresa,
  };
}
