import { SIN_DEPARTAMENTO } from '../../empleados/models/empleado-listado.model';
import { sumarDias, feriadosDe } from '../../../shared/dominio/feriados';
import { formatearFecha } from '../../../shared/dominio/fecha';
import type { ShellAviso } from '../../../layout/shell-page-context.service';
import {
  type FeriadoEmpresa,
  type PersonaVacaciones,
  type SolicitudVacaciones,
} from '../models/vacaciones.model';
import { diaDeRegreso, feriadosEntre } from '../rules/dias-vacaciones.rules';
import {
  revisarSolicitud,
  type ContratoVacaciones,
  type Revision,
} from '../rules/revision-solicitud.rules';
import {
  calcularSaldo,
  redondearDias,
  situacionSaldo,
  type SaldoVacaciones,
  type SituacionSaldo,
} from '../rules/saldo-vacaciones.rules';

export type EstadoVista = 'sol' | 'cur' | 'apr' | 'tom' | 'rec' | 'anu';
export type TonoVista = 'listo' | 'curso' | 'neutro' | 'pendiente' | 'critico';

/** En el orden en que se listan: primero lo que pide respuesta. */
export const ESTADOS_SOLICITUD: Readonly<Record<EstadoVista, { texto: string; tono: TonoVista }>> =
  {
    sol: { texto: 'Por responder', tono: 'pendiente' },
    cur: { texto: 'En curso', tono: 'listo' },
    apr: { texto: 'Aprobadas', tono: 'curso' },
    tom: { texto: 'Tomadas', tono: 'neutro' },
    rec: { texto: 'Rechazadas', tono: 'neutro' },
    anu: { texto: 'Anuladas', tono: 'neutro' },
  };

/** `sin-saldo`: acumula varios períodos porque nadie cargó lo que tomó antes de usar el ERP. */
export type SituacionVista = SituacionSaldo | 'sin-saldo';

export const SITUACIONES: Readonly<Record<SituacionVista, { texto: string; tono: TonoVista }>> = {
  'sobre-maximo': { texto: 'Sobre el máximo', tono: 'critico' },
  'sin-saldo': { texto: 'Falta saldo de partida', tono: 'pendiente' },
  programar: { texto: 'Conviene programar', tono: 'pendiente' },
  'al-dia': { texto: 'Al día', tono: 'listo' },
  'primer-anio': { texto: 'Primer año', tono: 'neutro' },
};

export const AVISO_INGRESO_POSTERIOR =
  'Tiene una fecha de ingreso posterior a la fecha desde la que se cuentan sus vacaciones. ' +
  'Confirme que la antigüedad sea continua.';

export interface FilaSaldo {
  id: number;
  nombre: string;
  rut: string;
  area: string;
  ingreso: string;
  ganados: number;
  progresivos: number;
  tomados: number;
  saldo: number;
  /** Primer día de las próximas vacaciones; sin ellas, al final. */
  proximaDesde: string;
  proxima: string;
  situacion: SituacionVista;
  situacionTexto: string;
}

export interface FilaSolicitud {
  id: number;
  idContrato: number;
  nombre: string;
  rut: string;
  area: string;
  desde: string;
  hasta: string;
  dias: number;
  pedidaEl: string;
  estado: EstadoVista;
  estadoTexto: string;
  ordenEstado: number;
  comprobante: string;
}

export interface TiraCalendario {
  id: number;
  nombre: string;
  dias: string;
  /** Columnas de la grilla (la 1 es el nombre). */
  inicio: number;
  fin: number;
  porResponder: boolean;
}

export interface Calendario {
  semanas: { texto: string; columna: number }[];
  tiras: TiraCalendario[];
}

export interface LineaSaldo {
  nombre: string;
  valor: string;
  detalle: string;
  total?: boolean;
}

export interface DetallePersona {
  titulo: string;
  subtitulo: string;
  sobreMaximo: boolean;
  faltaSaldo: boolean;
  avisoIngreso: string;
  lineas: LineaSaldo[];
  solicitudes: { id: number; fechas: string; estado: string; dias: string }[];
}

export function hoyEnSantiago(ahora: Date): string {
  // `en-CA` escribe aaaa-mm-dd.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(ahora);
}

export const diasTexto = (dias: number): string => String(redondearDias(dias)).replace('.', ',');

export const enDias = (dias: number): string =>
  `${diasTexto(dias)} ${redondearDias(dias) === 1 ? 'día' : 'días'}`;

export const enPersonas = (cantidad: number): string =>
  `${cantidad} ${cantidad === 1 ? 'persona' : 'personas'}`;

const diaMes = (fecha: string): string => `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}`;

export const inicioDeCuenta = (persona: PersonaVacaciones): string =>
  persona.datos.cuentaDesde ?? persona.fechaInicio;

export function contratoParaSaldo(persona: PersonaVacaciones): ContratoVacaciones {
  const { datos } = persona;
  return {
    inicioContrato: inicioDeCuenta(persona),
    diasAnuales: datos.diasAnuales,
    mesesOtrosEmpleadores: datos.mesesOtrosEmpleadores,
    mesesMismaEmpresa: datos.mesesMismaEmpresa,
    acreditadoEl: datos.acreditadoEl,
    saldoInicial:
      datos.saldoInicialFecha && datos.saldoInicialDias !== null
        ? { fecha: datos.saldoInicialFecha, dias: datos.saldoInicialDias }
        : null,
    terminoContrato: persona.fechaTermino,
  };
}

/** Aprobadas que cuentan para el saldo: las anteriores al inicio de la cuenta se ignoran. */
function aprobadasDe(
  persona: PersonaVacaciones,
  solicitudes: readonly SolicitudVacaciones[],
): SolicitudVacaciones[] {
  const inicio = inicioDeCuenta(persona);
  return solicitudes.filter(
    (s) => s.idContrato === persona.idContrato && s.estado === 'aprobada' && s.desde >= inicio,
  );
}

export function saldoDe(
  persona: PersonaVacaciones,
  solicitudes: readonly SolicitudVacaciones[],
  al: string,
): SaldoVacaciones {
  const usos = aprobadasDe(persona, solicitudes).map((s) => ({
    desde: s.desde,
    dias: s.diasEfectivos,
  }));
  return calcularSaldo({ ...contratoParaSaldo(persona), usos }, al);
}

/** Ganados sin los progresivos, que van aparte; `saldo = inicial + base + progresivos − usados`. */
const ganadosBase = (saldo: SaldoVacaciones): number =>
  saldo.ganados + saldo.proporcional - saldo.progresivos;

function situacionDe(persona: PersonaVacaciones, saldo: SaldoVacaciones): SituacionVista {
  const situacion = situacionSaldo(saldo);
  return situacion === 'sobre-maximo' && persona.datos.saldoInicialFecha === null
    ? 'sin-saldo'
    : situacion;
}

export function filasSaldo(
  personas: readonly PersonaVacaciones[],
  solicitudes: readonly SolicitudVacaciones[],
  hoy: string,
): FilaSaldo[] {
  return personas
    .map((persona) => {
      const saldo = saldoDe(persona, solicitudes, hoy);
      const situacion = situacionDe(persona, saldo);
      const proxima = solicitudes
        .filter(
          (s) =>
            s.idContrato === persona.idContrato &&
            (s.estado === 'pendiente' || s.estado === 'aprobada') &&
            s.hasta >= hoy,
        )
        .sort((a, b) => a.desde.localeCompare(b.desde))[0];
      return {
        id: persona.idContrato,
        nombre: persona.nombre,
        rut: persona.rut,
        area: persona.area,
        ingreso: persona.fechaInicio,
        ganados: redondearDias(saldo.inicial + ganadosBase(saldo)),
        progresivos: redondearDias(saldo.progresivos),
        tomados: redondearDias(saldo.tomados + saldo.comprometidos),
        saldo: redondearDias(saldo.saldo),
        proximaDesde: proxima?.desde ?? '9999',
        proxima: proxima ? `${diaMes(proxima.desde)} al ${diaMes(proxima.hasta)}` : '—',
        situacion,
        situacionTexto: SITUACIONES[situacion].texto,
      };
    })
    .sort((a, b) => b.saldo - a.saldo || a.nombre.localeCompare(b.nombre, 'es'));
}

export function estadoSolicitud(solicitud: SolicitudVacaciones, hoy: string): EstadoVista {
  if (solicitud.estado === 'pendiente') return 'sol';
  if (solicitud.estado === 'rechazada') return 'rec';
  if (solicitud.estado === 'anulada') return 'anu';
  if (solicitud.hasta < hoy) return 'tom';
  return solicitud.desde <= hoy ? 'cur' : 'apr';
}

export function filasSolicitud(
  personas: readonly PersonaVacaciones[],
  solicitudes: readonly SolicitudVacaciones[],
  hoy: string,
): FilaSolicitud[] {
  const porContrato = new Map(personas.map((persona) => [persona.idContrato, persona]));
  const orden = Object.keys(ESTADOS_SOLICITUD);
  return solicitudes
    .flatMap((solicitud) => {
      const persona = porContrato.get(solicitud.idContrato);
      if (!persona) return [];
      const estado = estadoSolicitud(solicitud, hoy);
      const aprobada = solicitud.estado === 'aprobada';
      return [
        {
          id: solicitud.id,
          idContrato: persona.idContrato,
          nombre: persona.nombre,
          rut: persona.rut,
          area: persona.area,
          desde: solicitud.desde,
          hasta: solicitud.hasta,
          dias: solicitud.diasHabiles,
          pedidaEl: solicitud.solicitadaEl,
          estado,
          estadoTexto: ESTADOS_SOLICITUD[estado].texto,
          ordenEstado: orden.indexOf(estado),
          comprobante: !aprobada ? '—' : solicitud.comprobanteFirmadoEl ? 'Firmado' : 'Por firmar',
        },
      ];
    })
    .sort((a, b) => a.ordenEstado - b.ordenEstado || a.desde.localeCompare(b.desde));
}

const SEMANAS = 10;

export function calendario(filas: readonly FilaSolicitud[], hoy: string): Calendario {
  const diaSemana = new Date(`${hoy}T00:00:00Z`).getUTCDay();
  const lunes = sumarDias(hoy, -((diaSemana + 6) % 7));
  const dias = SEMANAS * 7;
  const fin = sumarDias(lunes, dias - 1);
  const posicion = (fecha: string): number =>
    Math.max(0, Math.min(dias, (Date.parse(fecha) - Date.parse(lunes)) / 86_400_000));
  return {
    semanas: Array.from({ length: SEMANAS }, (_, i) => ({
      texto: diaMes(sumarDias(lunes, i * 7)),
      columna: i * 7 + 2,
    })),
    tiras: filas
      .filter((f) => ['sol', 'cur', 'apr', 'tom'].includes(f.estado))
      .filter((f) => f.hasta >= lunes && f.desde <= fin)
      .sort((a, b) => a.desde.localeCompare(b.desde))
      .map((f) => ({
        id: f.id,
        nombre: f.nombre,
        dias: enDias(f.dias),
        inicio: posicion(f.desde) + 2,
        fin: posicion(sumarDias(f.hasta, 1)) + 2,
        porResponder: f.estado === 'sol',
      })),
  };
}

export function detallePersona(
  persona: PersonaVacaciones,
  solicitudes: readonly SolicitudVacaciones[],
  hoy: string,
): DetallePersona {
  const saldo = saldoDe(persona, solicitudes, hoy);
  const base = contratoParaSaldo(persona).saldoInicial;
  const porMes = String(Math.round((saldo.diasAnuales / 12) * 100) / 100).replace('.', ',');
  const meses = `${saldo.meses} ${saldo.meses === 1 ? 'mes' : 'meses'}`;
  // Igual que el cálculo: aquí cuentan los contratos anteriores; de otros, hasta 10 acreditados.
  const anios = Math.floor((saldo.meses + persona.datos.mesesMismaEmpresa) / 12);
  const { acreditadoEl, mesesOtrosEmpleadores } = persona.datos;
  const otros =
    acreditadoEl !== null && acreditadoEl <= hoy
      ? Math.floor(Math.min(120, mesesOtrosEmpleadores) / 12)
      : 0;
  const enAnios = (n: number): string => `${n} ${n === 1 ? 'año' : 'años'}`;
  const usados = saldo.tomados + saldo.comprometidos;
  const lineas: LineaSaldo[] = [
    ...(base
      ? [
          {
            nombre: `Saldo de partida al ${formatearFecha(base.fecha)}`,
            valor: diasTexto(saldo.inicial),
            detalle: '',
          },
        ]
      : []),
    {
      nombre: base ? 'Ganados desde esa fecha' : 'Ganados desde su ingreso',
      valor: diasTexto(ganadosBase(saldo)),
      detalle: `${porMes} días hábiles por mes, ${meses} de antigüedad`,
    },
    ...(saldo.progresivos > 0
      ? [
          {
            nombre: 'Feriado progresivo',
            valor: `+${diasTexto(saldo.progresivos)}`,
            detalle:
              `Por ${enAnios(anios)} en esta empresa, incluidos los contratos anteriores` +
              (otros ? ` y ${enAnios(otros)} con otros empleadores (valen hasta 10)` : ''),
          },
        ]
      : []),
    {
      nombre: 'Tomados o aprobados',
      valor: redondearDias(usados) ? `−${diasTexto(usados)}` : '0',
      detalle: '',
    },
    {
      nombre: 'Saldo',
      valor: `${diasTexto(saldo.saldo)} días hábiles`,
      detalle: '',
      total: true,
    },
    {
      nombre: 'Puede tomar ahora',
      valor: diasTexto(saldo.disponible),
      detalle:
        saldo.meses >= 12
          ? 'De años ya cumplidos'
          : `Desde el ${formatearFecha(saldo.proximoAniversario)}`,
    },
  ];
  const { cuentaDesde } = persona.datos;
  const situacion = situacionDe(persona, saldo);
  return {
    titulo: persona.nombre,
    subtitulo: `${persona.area}, ingresó el ${formatearFecha(persona.fechaInicio)}`,
    sobreMaximo: situacion === 'sobre-maximo',
    faltaSaldo: situacion === 'sin-saldo',
    avisoIngreso: cuentaDesde && persona.fechaInicio > cuentaDesde ? AVISO_INGRESO_POSTERIOR : '',
    lineas,
    solicitudes: solicitudes
      .filter((s) => s.idContrato === persona.idContrato)
      .sort((a, b) => b.desde.localeCompare(a.desde))
      .map((s) => ({
        id: s.id,
        fechas: `${diaMes(s.desde)} al ${formatearFecha(s.hasta)}`,
        estado: ESTADOS_SOLICITUD[estadoSolicitud(s, hoy)].texto,
        dias: enDias(s.diasHabiles),
      })),
  };
}

export function feriadosDePersona(
  feriados: readonly FeriadoEmpresa[],
  persona: PersonaVacaciones,
): string[] {
  return feriados
    .filter((f) => f.idSucursal === null || f.idSucursal === persona.idSucursal)
    .map((f) => f.fecha);
}

export interface ContextoRevision {
  personas: readonly PersonaVacaciones[];
  solicitudes: readonly SolicitudVacaciones[];
  feriados: readonly FeriadoEmpresa[];
}

export interface TramoPedido {
  desde: string;
  hasta: string;
  /** Contratos con otra ausencia en esas fechas, según el servidor. */
  conAusencia: ReadonlySet<number>;
  /** Solicitud que se está respondiendo. */
  idSolicitud?: number;
}

export function revisarPara(
  persona: PersonaVacaciones,
  pedido: TramoPedido,
  contexto: ContextoRevision,
): Revision {
  const { desde, hasta, idSolicitud } = pedido;
  const inicio = inicioDeCuenta(persona);
  const porContrato = new Map(contexto.personas.map((p) => [p.idContrato, p]));
  return revisarSolicitud({
    solicitud: { id: String(idSolicitud ?? 'nueva'), desde, hasta },
    contrato: contratoParaSaldo(persona),
    otras: contexto.solicitudes
      .filter((s) => s.idContrato === persona.idContrato)
      .filter((s) => s.estado !== 'aprobada' || s.desde >= inicio)
      .map((s) => ({
        id: String(s.id),
        desde: s.desde,
        hasta: s.hasta,
        estado: s.estado,
        dias: s.diasEfectivos,
      })),
    ausencias: pedido.conAusencia.has(persona.idContrato) ? [{ desde, hasta }] : [],
    companeros: contexto.solicitudes.flatMap((s) => {
      const otra = porContrato.get(s.idContrato);
      return s.estado === 'aprobada' &&
        otra &&
        otra.idContrato !== persona.idContrato &&
        persona.area !== SIN_DEPARTAMENTO &&
        otra.area === persona.area
        ? [{ desde: s.desde, hasta: s.hasta, nombre: otra.nombre }]
        : [];
    }),
    feriados: feriadosDePersona(contexto.feriados, persona),
  });
}

/** «Sin sábados, domingos ni feriados», y cuáles se descontaron. */
export function notaFeriados(
  desde: string,
  hasta: string,
  persona: PersonaVacaciones | null,
  feriados: readonly FeriadoEmpresa[],
): string {
  const legales = feriadosEntre(desde, hasta);
  const propios = feriados.filter((f) => {
    const semana = new Date(`${f.fecha}T00:00:00Z`).getUTCDay();
    return (
      f.fecha >= desde &&
      f.fecha <= hasta &&
      semana !== 0 &&
      semana !== 6 &&
      !feriadosDe(Number(f.fecha.slice(0, 4))).has(f.fecha) &&
      (f.idSucursal === null || f.idSucursal === persona?.idSucursal)
    );
  });
  const descontados = [
    ...legales.map(diaMes),
    ...propios.map((f) => `${diaMes(f.fecha)} (${f.nombre})`),
  ];
  const base = 'Sin sábados, domingos ni feriados';
  return descontados.length ? `${base}: descuenta ${descontados.join(' y ')}` : base;
}

export function regresoDe(
  hasta: string,
  persona: PersonaVacaciones | null,
  feriados: readonly FeriadoEmpresa[],
): string {
  const propios = persona
    ? feriadosDePersona(feriados, persona)
    : feriados.filter((f) => f.idSucursal === null).map((f) => f.fecha);
  return formatearFecha(diaDeRegreso(hasta, propios));
}

export function avisoVacaciones(
  saldos: readonly FilaSaldo[],
  solicitudes: readonly FilaSolicitud[],
): Omit<ShellAviso, 'accion'> {
  const excedidos = saldos.filter((f) => f.situacion === 'sobre-maximo').length;
  const pendientes = solicitudes.filter((f) => f.estado === 'sol').length;
  return {
    contexto: 'Vacaciones',
    titulo:
      pendientes === 0
        ? 'No hay solicitudes por responder'
        : pendientes === 1
          ? '1 solicitud por responder'
          : `${pendientes} solicitudes por responder`,
    detalle: excedidos
      ? `${enPersonas(excedidos)} sobre el máximo legal`
      : 'Nadie supera el máximo legal',
    cantidad: pendientes || undefined,
  };
}

export interface ComprobanteVacaciones {
  empresa: string;
  rutEmpresa: string;
  trabajador: string;
  texto: string;
  saldo: string;
  firmadoEl: string | null;
  firmaEmpleador: string;
}

export function comprobanteVacaciones(
  persona: PersonaVacaciones,
  solicitud: SolicitudVacaciones,
  solicitudes: readonly SolicitudVacaciones[],
  empresa: { razonSocial: string; rut?: string | null; firma?: string | null },
): ComprobanteVacaciones {
  const dias = solicitud.diasHabiles;
  // Al primer día de estas vacaciones, sin lo posterior: así no cambia al reimprimirlo.
  const saldo = redondearDias(
    saldoDe(
      persona,
      solicitudes.filter((s) => s.desde <= solicitud.desde),
      solicitud.desde,
    ).saldo,
  );
  const enHabiles = (n: number): string =>
    `${diasTexto(n)} ${n === 1 ? 'día hábil' : 'días hábiles'}`;
  return {
    empresa: empresa.razonSocial,
    rutEmpresa: empresa.rut ?? '',
    trabajador: persona.nombre,
    texto:
      `${persona.nombre}, RUT ${persona.rut}, hará uso de ${dias} ` +
      `${dias === 1 ? 'día hábil' : 'días hábiles'} de feriado legal, desde el ` +
      `${formatearFecha(solicitud.desde)} hasta el ${formatearFecha(solicitud.hasta)}, ` +
      'ambos incluidos, con remuneración íntegra.',
    saldo: saldo < 0 ? `Anticipa ${enHabiles(-saldo)}` : enHabiles(saldo),
    firmadoEl: solicitud.comprobanteFirmadoEl
      ? formatearFecha(solicitud.comprobanteFirmadoEl)
      : null,
    firmaEmpleador: empresa.firma || '—',
  };
}
