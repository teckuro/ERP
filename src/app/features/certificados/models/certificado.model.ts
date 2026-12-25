export type TipoCertificado = 'antiguedad' | 'renta' | 'vacaciones';

export const TIPOS_CERTIFICADO: Readonly<Record<TipoCertificado, string>> = {
  antiguedad: 'Antigüedad laboral',
  renta: 'Renta de los últimos 3 meses',
  vacaciones: 'Saldo de vacaciones',
};

/** Una fila del listado, sin el contenido (trae sueldos). */
export interface Certificado {
  id: number;
  numero: number;
  tipo: TipoCertificado;
  destino: string | null;
  nombre: string;
  rut: string;
  /** `aaaa-mm-dd` */
  emitidoEl: string;
}

/** Copia fija de la ficha al momento de emitir. */
export interface ContenidoCertificado {
  empresa: {
    razonSocial: string;
    rut: string;
    ciudad: string | null;
    representante: string | null;
  };
  trabajador: { nombre: string; rut: string };
  contrato: {
    inicio: string;
    termino: string | null;
    tipo: string | null;
    finContrato: string | null;
    cargo: string | null;
    departamento: string | null;
  };
  renta: { periodo: string; haberes: number; descuentos: number; liquido: number }[];
  vacaciones: { dias: number; al: string } | null;
}

export interface CertificadoEmitido extends Certificado {
  contenido: ContenidoCertificado;
}

/** Contrato de trabajo ya iniciado, vigente o terminado. */
export interface TrabajadorCertificable {
  idContrato: number;
  idPersona: number;
  nombre: string;
  rut: string;
  inicio: string;
  fechaTermino: string | null;
  terminado: boolean;
}

export interface PedidoCertificado {
  idContrato: number;
  tipo: TipoCertificado;
  destino: string;
  /** Solo para el de vacaciones. */
  dias: number | null;
}

export interface SaldoCertificado {
  dias: number;
  faltaSaldo: boolean;
}
