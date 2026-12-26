import type { ValoresFichaEmpleado } from '../models/empleado-listado.model';

/** Pendientes que se resuelven en el mismo lugar, sin abrir toda la edición. */
export type ArregloFicha = 'afp' | 'salud' | 'cuenta' | 'jornada';

type GrupoFicha = keyof ValoresFichaEmpleado;

/** Controles que muestra cada arreglo (`grupo.control`). */
export const CAMPOS_ARREGLO: Readonly<Record<ArregloFicha, readonly string[]>> = {
  afp: ['previsionSalud.idAfp'],
  salud: [
    'previsionSalud.idSalud',
    'previsionSalud.idMonedaPlan',
    'previsionSalud.valorPlan',
    'previsionSalud.adicionalAugeGes',
  ],
  cuenta: ['bancario.idBanco', 'bancario.idTipoCuentaBancaria', 'bancario.numeroCuenta'],
  jornada: ['contrato.horasSemanales', 'contrato.diasSemanales'],
};

/** Vacíos, el guardado los completa con un valor por defecto. */
const CON_VALOR_POR_DEFECTO: Readonly<Partial<Record<GrupoFicha, readonly string[]>>> = {
  contrato: [
    'tipoContrato',
    'tipoGratificacion',
    'fechaContrato',
    'fechaIngreso',
    'idTipoTrabajador',
    'idTipoJornada',
    'sueldoBase',
    'idMoneda',
  ],
};

const CONDICIONES = [
  'pensionado',
  'pensionadoInvalidezParcial',
  'pensionadoInvalidezTotal',
  'exentoCotizacionPension',
  'trabajadorAdolescenteProtegido',
  'autorizacionMenorRegistrada',
  'tecnicoExtranjeroExento',
  'discapacidad',
] as const;

/**
 * Guardar escribe la sección completa, también lo que el arreglo no muestra. Solo se ofrece si lo
 * demás quedaría igual a lo guardado: un valor por defecto que nadie vio se corrige en la edición.
 */
export function sePuedeArreglarEnElLugar(
  arreglo: ArregloFicha,
  formulario: ValoresFichaEmpleado,
  guardado: ValoresFichaEmpleado,
): boolean {
  // El contrato se guarda junto con las condiciones especiales, que quedarían todas con la vigencia
  // y el respaldo de la primera.
  if (arreglo === 'jornada' && CONDICIONES.filter((c) => guardado.perfilLaboral[c]).length > 1) {
    return false;
  }
  const campos = CAMPOS_ARREGLO[arreglo];
  const grupo = campos[0].split('.')[0] as GrupoFicha;
  const ajenos = Object.keys(formulario[grupo]).filter(
    (control) => !campos.includes(`${grupo}.${control}`),
  );
  return (
    ajenos.every((control) => igual(formulario[grupo][control], guardado[grupo][control])) &&
    (CON_VALOR_POR_DEFECTO[grupo] ?? []).every((control) => !vacio(guardado[grupo][control]))
  );
}

function vacio(valor: unknown): boolean {
  return valor === null || valor === undefined || valor === '';
}

function igual(uno: unknown, otro: unknown): boolean {
  return (vacio(uno) && vacio(otro)) || JSON.stringify(uno) === JSON.stringify(otro);
}
