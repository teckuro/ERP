import type { NominaLiquidacionResumen } from '../../nomina-mensual/models/nomina-consolidacion.models';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { nominasConLiquidacionesDisponibles } from '../../nomina-mensual/rules/nomina-liquidaciones-internas-ui.rules';
import {
  SIN_CENTRO_DE_COSTO,
  type LiquidacionReporte,
  type RemuneracionPersona,
} from '../models/reportes.model';

/**
 * Nóminas que forman el costo de un mes. El anticipo queda fuera porque se descuenta en la
 * liquidación del mes; el pago extraordinario, porque su cálculo repite sueldo y aportes.
 */
export function nominasDelReporte(
  resumenes: readonly NominaPeriodoResumen[],
): NominaPeriodoResumen[] {
  return nominasConLiquidacionesDisponibles(resumenes).filter(
    (n) => n.naturaleza !== 'anticipo' && n.naturaleza !== 'pago_extraordinario',
  );
}

type FilaDePersona = Pick<LiquidacionReporte, 'idPersona' | 'nombre'>;

export interface LiquidacionesNomina<Fila extends FilaDePersona = LiquidacionReporte> {
  nomina: NominaPeriodoResumen;
  filas: readonly Fila[];
}

/**
 * Una rectificación trae solo diferencias contra la nómina original (no contra la rectificación
 * anterior): por original y persona vale la más reciente, y solo si la original está en el mes.
 */
export function liquidacionesVigentes<Fila extends FilaDePersona = LiquidacionReporte>(
  porNomina: readonly LiquidacionesNomina<Fila>[],
): Fila[] {
  const originales = porNomina.filter((n) => n.nomina.naturaleza !== 'rectificacion');
  const ids = new Set(originales.map((n) => n.nomina.id));
  const rectificaciones = porNomina
    .filter(
      (n) => n.nomina.naturaleza === 'rectificacion' && ids.has(n.nomina.nominaOrigenId ?? ''),
    )
    .sort((a, b) => b.nomina.createdAt.localeCompare(a.nomina.createdAt));
  const vigentes = originales.flatMap((n) => [...n.filas]);
  const aplicadas = new Set<string>();
  for (const { nomina, filas } of rectificaciones) {
    const clave = (f: Fila) => `${nomina.nominaOrigenId}:${f.idPersona ?? f.nombre}`;
    vigentes.push(...filas.filter((f) => !aplicadas.has(clave(f))));
    for (const fila of filas) aplicadas.add(clave(fila));
  }
  return vigentes;
}

/** Solo una versión por nómina: la activa más nueva. */
export function versionVigente(
  versiones: readonly NominaLiquidacionResumen[],
): NominaLiquidacionResumen | null {
  return versiones
    .filter((v) => v.activo && v.estado !== 'anulada')
    .reduce<NominaLiquidacionResumen | null>(
      (mejor, v) => (mejor && mejor.version >= v.version ? mejor : v),
      null,
    );
}

/** `centrosCosto`: id de persona → centro de costo de su ficha, si la liquidación no lo guardó. */
export function sumarPorPersona(
  liquidaciones: readonly LiquidacionReporte[],
  centrosCosto: ReadonlyMap<number, string>,
): RemuneracionPersona[] {
  const personas = new Map<string, RemuneracionPersona>();
  for (const fila of liquidaciones) {
    const clave = String(fila.idPersona ?? `l${fila.idLiquidacionTrabajador}`);
    let persona = personas.get(clave);
    if (!persona) {
      persona = {
        clave,
        idPersona: fila.idPersona,
        nombre: fila.nombre,
        area: SIN_CENTRO_DE_COSTO,
        haberes: 0,
        descuentos: 0,
        aportes: 0,
        liquido: 0,
      };
      personas.set(clave, persona);
    }
    const area =
      fila.centroCosto ?? (fila.idPersona === null ? null : centrosCosto.get(fila.idPersona));
    if (area && persona.area === SIN_CENTRO_DE_COSTO) persona.area = area;
    persona.haberes += fila.haberes;
    persona.descuentos += fila.descuentos;
    persona.aportes += fila.aportes;
    persona.liquido += fila.liquido;
  }
  return [...personas.values()];
}
