import type { PendienteFicha } from '../../empleados/rules/empleado-pendientes-ficha.rules';
import type { SeccionCorregibleFicha } from '../../empleados/rules/enlace-completar-ficha.rules';
import type {
  LiquidacionCalculada,
  MotorCalculoIssue,
  TrabajadorPendienteRevisionPeriodo,
} from '../models/proceso-mensual.model';

/** Un dato del trabajador que hay que corregir para calcular su nómina. */
export interface ProblemaTrabajador {
  mensaje: string;
  /** null: la ficha abre su primer dato pendiente. */
  seccion: SeccionCorregibleFicha | null;
}

export interface BloqueoTrabajador {
  idPersona: number;
  nombre: string;
  rut: string;
  problemas: ProblemaTrabajador[];
  /** false: el problema está en los movimientos del período, no en la ficha. */
  seCorrigeEnFicha: boolean;
}

export interface BloqueosCalculo {
  trabajadores: BloqueoTrabajador[];
  /** Parámetros del período que también impiden calcular: no se corrigen en una ficha. */
  parametros: string[];
}

/** Datos que se nombran por trabajador; el resto se ve al abrir la ficha. */
const MAX_DATOS_VISIBLES = 3;

const enFicha = (seccion: SeccionCorregibleFicha, mensaje: string): ProblemaTrabajador => ({
  mensaje,
  seccion,
});

/** Bloqueos del motor que dependen de un dato de la ficha, dichos para RRHH. */
const PROBLEMAS_FICHA: Readonly<Record<string, ProblemaTrabajador>> = {
  FALTA_CONTRATO: enFicha('laboral', 'Falta el contrato vigente o su tipo.'),
  JORNADA_SUPERA_MAXIMO_LEGAL: enFicha('laboral', 'La jornada semanal supera el máximo legal.'),
  HORAS_EXTRA_SIN_JORNADA: enFicha(
    'laboral',
    'Falta la jornada semanal para calcular las horas extra.',
  ),
  FALTA_SUELDO_BASE: enFicha('remuneracion', 'Falta el sueldo base.'),
  SUELDO_BASE_BAJO_IMM: enFicha(
    'remuneracion',
    'El sueldo base es menor que el ingreso mínimo mensual.',
  ),
  SUELDO_BASE_BAJO_IMM_PROPORCIONAL: enFicha(
    'remuneracion',
    'El sueldo base es menor que el ingreso mínimo proporcional a su jornada.',
  ),
  FALTA_AFP_VIGENTE: enFicha('prevision', 'Falta la AFP vigente.'),
  TECNICO_EXTRANJERO_SIN_RESPALDO: enFicha(
    'laboral',
    'Es técnico extranjero exento y falta marcar el respaldo o la fecha en que se comunicó a la AFP.',
  ),
  FALTA_SALUD: enFicha('prevision', 'Falta la institución de salud.'),
  SALUD_PLAN_INSUFICIENTE: enFicha('prevision', 'Falta el valor del plan de isapre.'),
  SALUD_PLAN_SIN_MONEDA: enFicha('prevision', 'Falta la moneda del plan de isapre.'),
  APV_SIN_MONEDA: enFicha('prevision', 'Falta la moneda del APV.'),
};

/**
 * Trabajadores que impiden calcular, con lo que hay que corregir en cada uno. Junta los
 * que no llegan al cálculo (ficha no apta o movimientos bloqueantes) y los que el motor
 * rechaza. Los bloqueos de parámetros del período no son de un trabajador: no aparecen.
 */
export function bloqueosPorTrabajador(
  pendientes: readonly TrabajadorPendienteRevisionPeriodo[],
  liquidaciones: readonly Pick<
    LiquidacionCalculada,
    'idPersona' | 'nombreCompleto' | 'rut' | 'issues'
  >[],
  datosFaltantes: ReadonlyMap<number, readonly PendienteFicha[]> = new Map(),
): BloqueoTrabajador[] {
  const porPersona = new Map<number, BloqueoTrabajador>();

  for (const pendiente of pendientes) {
    if (pendiente.bloqueanteParaNomina === false) continue;
    porPersona.set(pendiente.idPersona, {
      idPersona: pendiente.idPersona,
      nombre: pendiente.nombre,
      rut: pendiente.rut,
      problemas: problemasDePendiente(pendiente, datosFaltantes.get(pendiente.idPersona) ?? []),
      seCorrigeEnFicha: pendiente.aptoFicha !== true,
    });
  }

  for (const liquidacion of liquidaciones) {
    const problemas = problemasDeFicha(liquidacion.issues);
    if (problemas.length === 0 || porPersona.has(liquidacion.idPersona)) continue;
    porPersona.set(liquidacion.idPersona, {
      idPersona: liquidacion.idPersona,
      nombre: liquidacion.nombreCompleto || liquidacion.rut,
      rut: liquidacion.rut,
      problemas,
      seCorrigeEnFicha: true,
    });
  }

  return [...porPersona.values()].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
  );
}

/** Los datos concretos que faltan; si no se conocen, el motivo general. */
function problemasDePendiente(
  pendiente: TrabajadorPendienteRevisionPeriodo,
  datos: readonly PendienteFicha[],
): ProblemaTrabajador[] {
  if (datos.length === 0) {
    return [{ mensaje: pendiente.detalleCorreccion || pendiente.motivo, seccion: null }];
  }
  const problemas = datos
    .slice(0, MAX_DATOS_VISIBLES)
    .map(({ mensaje, bloque }) => ({ mensaje, seccion: bloque }));
  const restantes = datos.length - problemas.length;
  if (restantes === 0) return problemas;
  const mensaje = restantes === 1 ? 'Falta 1 dato más.' : `Faltan ${restantes} datos más.`;
  return [...problemas, { mensaje, seccion: null }];
}

function problemasDeFicha(issues: readonly MotorCalculoIssue[]): ProblemaTrabajador[] {
  const codigos = new Set(
    issues.filter((issue) => issue.severidad === 'BLOQUEO').map((issue) => issue.codigo),
  );
  return [...codigos].flatMap((codigo) => PROBLEMAS_FICHA[codigo] ?? []);
}

/** «1 trabajador impide calcular la nómina.» */
export function textoBloqueosTrabajador(cantidad: number): string {
  return cantidad === 1
    ? '1 trabajador impide calcular la nómina.'
    : `${cantidad} trabajadores impiden calcular la nómina.`;
}
