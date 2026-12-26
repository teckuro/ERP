import type { EmpleadoListado } from '../../empleados/models/empleado-listado.model';
import type { LicenciaMedica } from '../../licencias-medicas/models/licencia-medica.model';
import type { DatosVacaciones } from '../../vacaciones/models/vacaciones.model';
import {
  feriadosDePersona,
  filasSaldo,
  saldoDe,
} from '../../vacaciones/presenters/vacaciones-vista.presenter';
import { redondearDias, sumarMeses } from '../../vacaciones/rules/saldo-vacaciones.rules';
import {
  SIN_CENTRO_DE_COSTO,
  type FilaReporte,
  type RemuneracionPersona,
} from '../models/reportes.model';
import { diasCorridosPorPagar, valorFeriado } from '../rules/vacaciones-por-pagar.rules';

const porNombre = (a: FilaReporte, b: FilaReporte): number =>
  a.nombre.localeCompare(b.nombre, 'es');

/**
 * id de persona → centro de costo de la ficha; sin dato, no se incluye. En el listado de
 * empleados ese nombre viene en `departamento`.
 */
export function centrosCostoPorPersona(empleados: readonly EmpleadoListado[]): Map<number, string> {
  // Con varios contratos manda el que partió más tarde.
  const enOrden = [...empleados].sort(
    (a, b) =>
      (a.fechaIngreso ?? '').localeCompare(b.fechaIngreso ?? '') ||
      (a.idContrato ?? 0) - (b.idContrato ?? 0),
  );
  const vigentes = new Map(enOrden.map((e) => [e.id, e.departamento]));
  return new Map(
    [...vigentes].filter(([, centroCosto]) => centroCosto && centroCosto !== SIN_CENTRO_DE_COSTO),
  );
}

export function filasRemuneraciones(personas: readonly RemuneracionPersona[]): FilaReporte[] {
  return personas
    .map((p) => ({
      id: p.clave,
      nombre: p.nombre,
      area: p.area,
      idPersona: p.idPersona,
      haberes: p.haberes,
      descuentos: p.descuentos,
      aportes: p.aportes,
      costo: p.haberes + p.aportes,
      liquido: p.liquido,
    }))
    .sort(porNombre);
}

export function filasCostoCentro(personas: readonly RemuneracionPersona[]): FilaReporte[] {
  const areas = new Map<
    string,
    Required<Pick<FilaReporte, 'trabajadores' | 'haberes' | 'aportes'>>
  >();
  for (const p of personas) {
    const area = areas.get(p.area) ?? { trabajadores: 0, haberes: 0, aportes: 0 };
    area.trabajadores++;
    area.haberes += p.haberes;
    area.aportes += p.aportes;
    areas.set(p.area, area);
  }
  return [...areas]
    .map(([nombre, area]) => {
      const costo = area.haberes + area.aportes;
      const promedio = area.trabajadores ? Math.round(costo / area.trabajadores) : 0;
      return { id: nombre, nombre, ...area, costo, promedio };
    })
    .sort((a, b) => b.costo - a.costo || porNombre(a, b));
}

/** Compara el líquido. Sin liquidaciones en alguno de los meses no hay comparación. */
export function filasCambios(
  actuales: readonly RemuneracionPersona[],
  anteriores: readonly RemuneracionPersona[],
): FilaReporte[] {
  if (!actuales.length || !anteriores.length) return [];
  const antes = new Map(anteriores.map((p) => [p.clave, p]));
  const ahora = new Set(actuales.map((p) => p.clave));
  const fila = (p: RemuneracionPersona, anterior: number | null, actual: number | null) => {
    const diferencia = (actual ?? 0) - (anterior ?? 0);
    return {
      id: p.clave,
      nombre: p.nombre,
      area: p.area,
      idPersona: p.idPersona,
      anterior,
      actual,
      diferencia,
      variacion: anterior && actual !== null ? (diferencia / Math.abs(anterior)) * 100 : null,
    };
  };
  return [
    ...actuales.map((p) => fila(p, antes.get(p.clave)?.liquido ?? null, p.liquido)),
    ...anteriores.filter((p) => !ahora.has(p.clave)).map((p) => fila(p, p.liquido, null)),
  ].sort((a, b) => b.diferencia - a.diferencia || porNombre(a, b));
}

export interface VacacionesPorPagar {
  filas: FilaReporte[];
  sinSueldo: number;
  sinSaldo: number;
}

export function vacacionesPorPagar(
  datos: DatosVacaciones,
  empleados: readonly EmpleadoListado[],
  hoy: string,
): VacacionesPorPagar {
  const contratos = new Map(empleados.map((e) => [e.idContrato, e]));
  const personas = new Map(datos.personas.map((p) => [p.idContrato, p]));
  const filas = filasSaldo(datos.personas, datos.solicitudes, hoy)
    .map((saldo): FilaReporte => {
      const persona = personas.get(saldo.id)!;
      const empleado = contratos.get(saldo.id);
      // Lo aprobado a futuro ya se restó del saldo, pero todavía se debe.
      const { saldo: libres, comprometidos } = saldoDe(persona, datos.solicitudes, hoy);
      const dias = Math.max(0, redondearDias(libres + comprometidos));
      const corridos = diasCorridosPorPagar(
        dias,
        hoy,
        new Set(feriadosDePersona(datos.feriados, persona)),
      );
      const sinSaldo = saldo.situacion === 'sin-saldo';
      const sueldo =
        (empleado?.monedaContrato ?? 'CLP') === 'CLP' ? (empleado?.sueldoBase ?? 0) : 0;
      return {
        id: String(saldo.id),
        nombre: saldo.nombre,
        area: empleado?.departamento ?? SIN_CENTRO_DE_COSTO,
        idPersona: empleado?.id ?? null,
        dias,
        corridos,
        // Sin saldo de partida los días cuentan desde el ingreso: su valor no sirve.
        valor: sueldo && !sinSaldo ? valorFeriado(sueldo, corridos) : null,
        sinSaldo,
      };
    })
    .sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1) || porNombre(a, b));
  return {
    filas,
    sinSueldo: filas.filter((f) => f.valor === null && !f.sinSaldo).length,
    sinSaldo: filas.filter((f) => f.sinSaldo).length,
  };
}

const diasEntre = (desde: string, hasta: string): number =>
  Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000) + 1;

/**
 * Vacaciones aprobadas y licencias registradas de los últimos 12 meses en adelante. De la licencia
 * solo salen las fechas: nunca el tipo ni el diagnóstico (dato de salud).
 */
export function filasAusencias(
  vacaciones: DatosVacaciones | null,
  licencias: readonly LicenciaMedica[] | null,
  empleados: readonly EmpleadoListado[],
  hoy: string,
): FilaReporte[] {
  const limite = sumarMeses(hoy, -12);
  const personas = new Map(vacaciones?.personas.map((p) => [p.idContrato, p]));
  const centrosCosto = centrosCostoPorPersona(empleados);
  const centroPorContrato = new Map(empleados.map((e) => [e.idContrato, e.departamento]));
  const filas: FilaReporte[] = [];
  for (const solicitud of vacaciones?.solicitudes ?? []) {
    const persona = personas.get(solicitud.idContrato);
    if (!persona || solicitud.estado !== 'aprobada') continue;
    filas.push({
      id: `v${solicitud.id}`,
      nombre: persona.nombre,
      area: centroPorContrato.get(solicitud.idContrato),
      motivo: 'Vacaciones',
      desde: solicitud.desde,
      hasta: solicitud.hasta,
    });
  }
  for (const licencia of licencias ?? []) {
    const { estado, fechaInicio, fechaTermino, idPersona } = licencia;
    if (estado !== 'registrada' && estado !== 'vinculada_nomina') continue;
    if (!fechaInicio || !fechaTermino) continue;
    filas.push({
      id: `l${licencia.idLicencia}`,
      nombre: licencia.nombreTrabajador ?? 'Sin nombre',
      area: idPersona === null ? undefined : centrosCosto.get(idPersona),
      idPersona,
      motivo: 'Licencia médica',
      desde: fechaInicio,
      hasta: fechaTermino,
    });
  }
  return filas
    .filter((f) => f.hasta! >= limite)
    .map((f) => ({ ...f, corridos: diasEntre(f.desde!, f.hasta!) }))
    .sort((a, b) => b.desde!.localeCompare(a.desde!) || porNombre(a, b));
}
