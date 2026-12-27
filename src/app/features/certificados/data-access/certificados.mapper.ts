import type { Json, Tables } from '../../../core/models/database.types';
import { formatRut } from '../../../shared/dominio/rut';
import type {
  Certificado,
  CertificadoEmitido,
  ContenidoCertificado,
  TipoCertificado,
  TrabajadorCertificable,
} from '../models/certificado.model';

export type CertificadoRow = Pick<
  Tables<'certificado_trabajador'>,
  'id_certificado' | 'numero' | 'tipo' | 'destino' | 'nombre' | 'rut' | 'dv' | 'emitido_el'
>;

export interface ContratoCertificadoRow {
  id_contrato: number;
  id_persona: number;
  fecha_inicio: string;
  fecha_termino: string | null;
  estado: string | null;
  persona: {
    rut: string | null;
    dv: string | null;
    nombres: string | null;
    apellido_paterno: string | null;
    apellido_materno: string | null;
  };
}

export function mapCertificado(row: CertificadoRow): Certificado {
  return {
    id: row.id_certificado,
    numero: row.numero,
    tipo: row.tipo as TipoCertificado,
    destino: row.destino,
    nombre: row.nombre,
    rut: formatRut(row.rut, row.dv),
    emitidoEl: row.emitido_el,
  };
}

export function mapTrabajadorCertificable(
  row: ContratoCertificadoRow,
  hoy: string,
): TrabajadorCertificable {
  const { persona } = row;
  return {
    idContrato: row.id_contrato,
    idPersona: row.id_persona,
    nombre: [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
      .map((parte) => (parte ?? '').trim())
      .filter(Boolean)
      .join(' '),
    rut: formatRut(persona.rut ?? '', persona.dv ?? ''),
    inicio: row.fecha_inicio,
    fechaTermino: row.fecha_termino,
    // La misma regla que usa la base para el certificado.
    terminado: row.estado === 'TERMINADO' || (!!row.fecha_termino && row.fecha_termino < hoy),
  };
}

type Objeto = Record<string, Json | undefined>;

const objeto = (valor: Json | undefined): Objeto =>
  valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : {};
const texto = (valor: Json | undefined): string | null =>
  typeof valor === 'string' && valor.trim() ? valor : null;
const numero = (valor: Json | undefined): number => (typeof valor === 'number' ? valor : 0);

export function mapContenido(valor: Json): ContenidoCertificado {
  const raiz = objeto(valor);
  const empresa = objeto(raiz['empresa']);
  const trabajador = objeto(raiz['trabajador']);
  const contrato = objeto(raiz['contrato']);
  const vacaciones = objeto(raiz['vacaciones']);
  const razonSocial = texto(empresa['razonSocial']);
  const nombre = texto(trabajador['nombre']);
  const inicio = texto(contrato['inicio']);
  if (!razonSocial || !nombre || !inicio) throw new Error('El certificado está incompleto.');
  const rut = (parte: Objeto) => formatRut(texto(parte['rut']) ?? '', texto(parte['dv']) ?? '');
  const al = texto(vacaciones['al']);
  const renta = Array.isArray(raiz['renta']) ? raiz['renta'] : [];
  return {
    empresa: {
      razonSocial,
      rut: rut(empresa),
      ciudad: texto(empresa['ciudad']),
      representante: texto(empresa['representante']),
    },
    trabajador: { nombre, rut: rut(trabajador) },
    contrato: {
      inicio,
      termino: texto(contrato['termino']),
      tipo: texto(contrato['tipo']),
      finContrato: texto(contrato['finContrato']),
      cargo: texto(contrato['cargo']),
      departamento: texto(contrato['departamento']),
    },
    renta: renta.map(objeto).map((mes) => ({
      periodo: texto(mes['periodo']) ?? '',
      haberes: numero(mes['haberes']),
      descuentos: numero(mes['descuentos']),
      liquido: numero(mes['liquido']),
    })),
    vacaciones: al ? { dias: numero(vacaciones['dias']), al } : null,
  };
}

export function mapCertificadoEmitido(
  row: CertificadoRow & { contenido: Json },
): CertificadoEmitido {
  return { ...mapCertificado(row), contenido: mapContenido(row.contenido) };
}
