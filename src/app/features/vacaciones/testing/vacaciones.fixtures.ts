import type {
  DatosVacaciones,
  PersonaVacaciones,
  SolicitudVacaciones,
} from '../models/vacaciones.model';

/** Datos ficticios para los specs de Vacaciones. */
export function personaFicticia(datos: Partial<PersonaVacaciones> = {}): PersonaVacaciones {
  return {
    idContrato: 10,
    nombre: 'Ana Prueba Rojas',
    rut: '11.111.111-1',
    area: 'Bodega',
    idSucursal: 1,
    fechaInicio: '2022-03-01',
    fechaTermino: null,
    datos: {
      cuentaDesde: null,
      diasAnuales: 15,
      saldoInicialFecha: null,
      saldoInicialDias: null,
      mesesOtrosEmpleadores: 0,
      mesesMismaEmpresa: 0,
      acreditadoEl: null,
    },
    ...datos,
  };
}

export function solicitudFicticia(datos: Partial<SolicitudVacaciones> = {}): SolicitudVacaciones {
  return {
    id: 1,
    idContrato: 10,
    desde: '2027-01-18',
    hasta: '2027-01-29',
    diasHabiles: 10,
    diasAnticipo: 0,
    acuerdoAnticipo: false,
    estado: 'pendiente',
    comentario: '',
    motivo: '',
    solicitadaEl: '2026-12-21',
    comprobanteFirmadoEl: null,
    diasEfectivos: 10,
    ...datos,
  };
}

export function datosFicticios(datos: Partial<DatosVacaciones> = {}): DatosVacaciones {
  return {
    personas: [personaFicticia()],
    solicitudes: [solicitudFicticia()],
    feriados: [],
    sucursales: [{ id: 1, nombre: 'Casa matriz' }],
    ...datos,
  };
}
