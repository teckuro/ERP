import type { AnexoEmitido, DatosAnexo, VistaAnexo } from '../models/contrato-anexo.model';
import { datosContratoDePrueba, hojaContratoDePrueba } from './contrato-documento.fixture';

/** Datos ficticios. */
export function datosAnexoDePrueba(over: Partial<DatosAnexo> = {}): DatosAnexo {
  return {
    ...datosContratoDePrueba(),
    temas: ['sueldo'],
    otro: '',
    rige: '2027-01-01',
    contratoFecha: '2026-03-02',
    ...over,
  };
}

export function vistaAnexoDePrueba(over: Partial<VistaAnexo> = {}): VistaAnexo {
  return {
    idPersona: 7,
    nombre: 'Ana Prueba',
    contrato: 14,
    horas: '42',
    sinHorario: false,
    conVariable: false,
    cambios: [
      { tema: 'cargo', antes: 'Vendedora', ahora: 'Vendedora' },
      { tema: 'sueldo', antes: '$900.000', ahora: '$950.000' },
    ],
    faltan: [],
    avisos: [],
    datos: datosAnexoDePrueba(),
    documento: hojaContratoDePrueba({
      titulo: 'Anexo de contrato de trabajo',
      clausulas: [
        {
          titulo: 'Sueldo base',
          partes: [{ t: 'Será de ' }, { m: 'Sueldo base', t: '$950.000' }, { t: '.' }],
        },
      ],
    }),
    ...over,
  };
}

export function anexoEmitidoDePrueba(over: Partial<AnexoEmitido> = {}): AnexoEmitido {
  return {
    id: 5,
    numero: 2,
    idContrato: 9,
    idPersona: 7,
    temas: ['sueldo', 'cargo'],
    emitidoEl: '2026-12-29',
    fecha: '2026-12-29',
    rige: '2027-01-01',
    emitidoPor: 'Rosa Soto',
    rutaFirmado: null,
    seFirmo: false,
    registradoEl: null,
    ...over,
  };
}
