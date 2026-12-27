import type {
  CertificadoEmitido,
  ContenidoCertificado,
  TrabajadorCertificable,
} from '../models/certificado.model';

/** Datos ficticios para los specs de Certificados. */
export function trabajadorCertificable(
  datos: Partial<TrabajadorCertificable> = {},
): TrabajadorCertificable {
  return {
    idContrato: 10,
    idPersona: 7,
    nombre: 'Ana Prueba Rojas',
    rut: '11.111.111-1',
    inicio: '2022-03-01',
    fechaTermino: null,
    terminado: false,
    ...datos,
  };
}

export function contenidoFicticio(datos: Partial<ContenidoCertificado> = {}): ContenidoCertificado {
  return {
    empresa: {
      razonSocial: 'Empresa de Prueba SpA',
      rut: '76.000.000-0',
      ciudad: 'Curicó',
      representante: 'Pedro Prueba',
    },
    trabajador: { nombre: 'Ana Prueba Rojas', rut: '11.111.111-1' },
    contrato: {
      inicio: '2022-03-01',
      termino: null,
      tipo: 'INDEFINIDO',
      finContrato: null,
      cargo: 'Vendedora',
      departamento: 'Bodega',
    },
    renta: [],
    vacaciones: null,
    ...datos,
  };
}

export function certificadoFicticio(datos: Partial<CertificadoEmitido> = {}): CertificadoEmitido {
  return {
    id: 1,
    numero: 1,
    tipo: 'antiguedad',
    destino: 'Arriendo',
    nombre: 'Ana Prueba Rojas',
    rut: '11.111.111-1',
    emitidoEl: '2026-12-22',
    contenido: contenidoFicticio(),
    ...datos,
  };
}
