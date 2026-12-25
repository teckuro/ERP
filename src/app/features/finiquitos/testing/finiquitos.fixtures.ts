import type { ContextoCalculo, Finiquito, Trabajador } from '../models/finiquito.model';

/** Datos ficticios para los specs de Finiquitos. */
export function trabajadorFicticio(datos: Partial<Trabajador> = {}): Trabajador {
  return {
    idContrato: 10,
    idPersona: 7,
    nombre: 'Ana Prueba Rojas',
    rut: '11.111.111-1',
    area: 'Bodega',
    idSucursal: 1,
    inicio: '2020-03-10',
    fechaTermino: null,
    causalTermino: null,
    casaParticular: false,
    ...datos,
  };
}

export function finiquitoFicticio(datos: Partial<Finiquito> = {}): Finiquito {
  return {
    id: 1,
    idContrato: 10,
    estado: 'revision',
    causal: 4,
    termino: '2026-12-18',
    avisoAnticipado: false,
    fechaPagoPrevista: '2026-12-31',
    saldoVacaciones: 10.5,
    remuneracionVacaciones: 1_000_000,
    remuneracionVacacionesManual: false,
    baseIndemnizacion: 1_000_000,
    baseManual: false,
    uf: 39_842.16,
    ufPeriodo: '2026-11',
    aporteCesantia: 0,
    prestamos: 0,
    otroPago: 0,
    otroPagoGlosa: '',
    idLiquidacion: null,
    liquidoUltimoMes: 0,
    haberes: [
      {
        clave: 'vacaciones',
        titulo: 'Vacaciones pendientes',
        monto: 616_667,
        detalle: '10,5 días hábiles, 18,5 corridos',
      },
    ],
    descuentos: [],
    totalHaberes: 616_667,
    totalDescuentos: 0,
    total: 616_667,
    avisoEnviado: false,
    cotizacionesPagadas: false,
    alimentosRevisado: false,
    plazoPago: '2026-12-31',
    firmadoEl: null,
    firmadoAnte: null,
    reserva: '',
    recibe: '',
    pagadoEl: null,
    formaPago: null,
    motivoAnulacion: '',
    trabajador: trabajadorFicticio(),
    ...datos,
  };
}

export function contextoFicticio(datos: Partial<ContextoCalculo> = {}): ContextoCalculo {
  return {
    idContrato: 10,
    termino: '2026-12-18',
    fechaPago: '2026-12-31',
    saldoVacaciones: 10.5,
    faltaSaldo: false,
    feriadosPropios: [],
    horasSemanales: 42,
    remuneracionVacaciones: 1_000_000,
    base: 1_323_354,
    periodosBase: ['2026-11'],
    horasExtraHabituales: false,
    conceptosSinCodigo: [],
    monedaSueldo: 'CLP',
    liquidacionExcedida: false,
    ufPeriodo: '2026-11',
    conLicencia: false,
    liquidacionMes: null,
    uf: 39_842.16,
    fallos: [],
    ...datos,
  };
}
