import type {
  ContratoEmitido,
  DatosContrato,
  HojaContrato,
  VistaContrato,
} from '../models/contrato-documento.model';

/** Datos ficticios. */
export function datosContratoDePrueba(over: Partial<DatosContrato> = {}): DatosContrato {
  return {
    funciones: 'Atender clientes',
    lugar: 'Av. Los Aromos 1250, Providencia',
    obra: '',
    variable: '',
    turnos: false,
    horarios: [{ dias: [1, 2, 3, 4, 5], entra: '09:00', sale: '18:24' }],
    colacion: 60,
    diaPago: 'ultimo_habil',
    formaPago: 'transferencia',
    zona: '',
    procedencia: '',
    beneficios: '',
    documentos: 'protocolo',
    fecha: '2026-12-29',
    opcionales: [],
    ...over,
  };
}

export function hojaContratoDePrueba(over: Partial<HojaContrato> = {}): HojaContrato {
  return {
    titulo: 'Contrato individual de trabajo',
    encabezado: [{ t: 'Entre ' }, { m: 'Empresa', t: 'Empresa Demo SpA' }, { t: ':' }],
    clausulas: [
      {
        titulo: 'Funciones',
        partes: [
          { t: 'Prestará servicios como ' },
          { m: 'Cargo', t: 'Vendedora' },
          { t: ', con estas funciones: ' },
          { m: 'Funciones', t: null, campo: 'funciones' },
          { t: '.' },
        ],
      },
      {
        titulo: 'Obligaciones',
        partes: [
          { t: 'Se obliga a:\na) cumplir su horario;\nb) avisar sus atrasos.\nSe pagará ' },
          { m: 'Día de pago', t: 'el día 5 del mes siguiente', campo: 'diaPago' },
          { t: '.' },
        ],
      },
    ],
    firmas: [
      ['Empleador', 'Rosa Soto', 'Empresa Demo SpA'],
      ['Persona trabajadora', 'Ana Prueba', 'RUT 27.000.010-K'],
    ],
    ...over,
  };
}

export function vistaContratoDePrueba(over: Partial<VistaContrato> = {}): VistaContrato {
  return {
    idPersona: 7,
    nombre: 'Ana Prueba',
    tipo: 'INDEFINIDO',
    inicio: '2026-12-28',
    firmarHasta: '2027-01-12',
    horas: '42',
    sinHorario: false,
    conVariable: false,
    opcionales: [{ clave: 'confidencialidad', titulo: 'Confidencialidad' }],
    faltan: [],
    avisos: [],
    datos: datosContratoDePrueba(),
    documento: hojaContratoDePrueba(),
    ...over,
  };
}

export function contratoEmitidoDePrueba(over: Partial<ContratoEmitido> = {}): ContratoEmitido {
  return {
    id: 3,
    numero: 14,
    idContrato: 9,
    idPersona: 7,
    tipo: 'INDEFINIDO',
    emitidoEl: '2026-12-29',
    fecha: '2026-12-29',
    firmarHasta: '2027-01-12',
    emitidoPor: 'Rosa Soto',
    rutaFirmado: null,
    seFirmo: false,
    registradoEl: null,
    ...over,
  };
}
