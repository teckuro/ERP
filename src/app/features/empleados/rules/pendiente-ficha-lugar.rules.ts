import type { ArregloFicha } from './arreglo-rapido-ficha.rules';
import type { FaltanteFichaEmpleado } from './ficha-empleado-presentacion.rules';

/** Lo que falta, listo para mostrarse una sola vez: en el lugar del dato o en «También falta…». */
export interface PendienteVisible {
  /** Id del ítem de la regla o, si reúne varios, el del arreglo que los resuelve. */
  id: string;
  titulo: string;
  motivo: string;
  /** Cómo se nombra en «También falta …». */
  corto: string;
  accion: 'Registrar' | 'Ajustar';
  obligatorio: boolean;
  /** Controles que lo resuelven (`grupo.control`). */
  campos: readonly string[];
  /** Se resuelve con uno o dos campos en el mismo lugar. */
  arreglo?: ArregloFicha;
  origen: FaltanteFichaEmpleado;
}

interface TextoPendiente {
  titulo: string;
  corto: string;
  motivo?: string;
  accion?: 'Ajustar';
  arreglo?: ArregloFicha;
}

const MOTIVO_OBLIGATORIO = 'Sin este dato la ficha no se puede validar para la nómina.';
const MOTIVO_AVISO = 'No impide entrar a la nómina.';
const MOTIVO_JORNADA = 'La nómina usa la jornada para calcular el sueldo.';
const MOTIVO_CUENTA = 'Hace falta para pagarle por transferencia.';
const APVI: TextoPendiente = {
  titulo: 'Faltan datos del APVI',
  corto: 'los datos del APVI',
  motivo: 'Complételos o desactive «Tiene APVI».',
};

const falta = (corto: string, resto: Partial<TextoPendiente> = {}): TextoPendiente => ({
  titulo: `Falta ${corto}`,
  corto,
  ...resto,
});
const faltan = (corto: string, resto: Partial<TextoPendiente> = {}): TextoPendiente => ({
  titulo: `Faltan ${corto}`,
  corto,
  ...resto,
});

const TEXTOS: Readonly<Record<string, TextoPendiente>> = {
  'personal.identity': falta('un RUT o pasaporte válido'),
  'personal.birthdate': falta('la fecha de nacimiento'),
  'personal.names': faltan('los nombres'),
  'personal.lastname': falta('el apellido paterno'),
  'personal.sex': falta('el sexo registral'),
  'personal.country': falta('la nacionalidad'),
  'personal.marital-status': falta('el estado civil'),
  'personal.email-empty': falta('el correo', {
    motivo: 'Ahí recibe sus liquidaciones y documentos.',
  }),
  'personal.phone-empty': falta('el teléfono'),
  'contact.commune': falta('la comuna del domicilio'),
  'contact.commune-honorarios': falta('la comuna del prestador'),
  'honorarios.service': falta('el servicio que presta'),
  'contract.position': falta('el cargo'),
  'contract.branch': falta('la sucursal'),
  'honorarios.cost-center': falta('la sucursal o el centro de costo'),
  'contract.worker-type': falta('el tipo de trabajador'),
  'contract.schedule-type': falta('el tipo de jornada'),
  'contract.contract-type': falta('el tipo de contrato'),
  'contract.start-date': falta('la fecha de ingreso'),
  'contract.document-date': falta('la fecha del contrato'),
  'contract.household.modality': falta('la modalidad de casa particular', {
    motivo: 'Indique si es puertas afuera o puertas adentro.',
  }),
  'contract.household.duties': faltan('las labores de casa particular'),
  'contract.household.work-address': falta('el domicilio donde trabaja'),
  'contract.household.dt-status': falta('el estado del registro en la DT'),
  'contract.household.dt-date': falta('la fecha del registro en la DT'),
  'contract.household.dt-folio': falta('el folio del registro en la DT'),
  'contract.end-date': falta('la fecha de término', {
    motivo: 'Es obligatoria en los contratos que no son indefinidos.',
  }),
  'contract.end-date-after-start': {
    titulo: 'El término es anterior al ingreso',
    corto: 'corregir la fecha de término',
    accion: 'Ajustar',
  },
  'contract.fixed-term-max-two-years': {
    titulo: 'El plazo fijo supera dos años',
    corto: 'corregir la fecha de término',
    motivo: 'Dos años es el máximo para un contrato a plazo fijo.',
    accion: 'Ajustar',
  },
  'contract.fixed-term-over-one-year-review': {
    titulo: 'El plazo fijo supera un año',
    corto: 'revisar el plazo del contrato',
    motivo: 'Solo se permite en casos excepcionales. Tenga el respaldo a mano.',
    accion: 'Ajustar',
  },
  'contract.salary': falta('el sueldo base', { motivo: 'Sin sueldo no hay nómina que calcular.' }),
  'honorarios.amount': falta('el monto bruto'),
  'contract.currency': falta('la moneda del sueldo'),
  'honorarios.currency': falta('la moneda del monto bruto'),
  'contract.weekly-hours': faltan('las horas a la semana', {
    motivo: MOTIVO_JORNADA,
    arreglo: 'jornada',
  }),
  'contract.weekly-hours-current-limit': {
    titulo: 'La jornada supera el máximo',
    corto: 'ajustar la jornada',
    motivo: 'El máximo es 42 horas a la semana desde el 26-04-2026.',
    accion: 'Ajustar',
    arreglo: 'jornada',
  },
  'contract.weekly-hours-exclusion-warning': {
    titulo: 'Trabaja más de 42 horas por excepción',
    corto: 'revisar el respaldo de la jornada',
    motivo: 'Mantenga el respaldo de que está excluido del límite de jornada.',
    accion: 'Ajustar',
  },
  'contract.schedule-exclusion-causal': falta('la causal de exclusión de jornada'),
  'contract.schedule-exclusion-justification': falta('la justificación de la exclusión de jornada'),
  'contract.household.live-in-distribution': falta('la distribución de la jornada y los descansos'),
  'contract.weekly-days': faltan('los días a la semana', {
    motivo: MOTIVO_JORNADA,
    arreglo: 'jornada',
  }),
  'contract.weekly-days-limit': {
    titulo: 'La jornada supera 6 días',
    corto: 'ajustar los días de trabajo',
    motivo: 'El máximo es 6 días a la semana.',
    accion: 'Ajustar',
    arreglo: 'jornada',
  },
  'contract.week-run': faltan('los días de la semana corrida'),
  'contract.extreme-zone-area': falta('el territorio de la zona extrema'),
  'contract.extreme-zone-rate': falta('el porcentaje de zona extrema'),
  'contract.family-allowance': falta('confirmar el tramo de cargas familiares'),
  'profile-laboral.minor-review': {
    titulo: 'Tiene menos de 18 años',
    corto: 'registrar la protección del menor de edad',
    motivo: 'Registre la condición de adolescente protegido o la autorización.',
  },
  'profile-laboral.support': falta('el respaldo de las condiciones especiales'),
  'profile-laboral.valid-from': falta('el inicio de las condiciones especiales'),
  'profile-laboral.observation-length': {
    titulo: 'La observación es muy larga',
    corto: 'acortar la observación',
    motivo: 'Reduzca la observación de las condiciones especiales.',
    accion: 'Ajustar',
  },
  'prevision.regime': falta('el régimen previsional', {
    motivo: 'Elija su AFP o IPS o, si no cotiza pensión, el motivo legal.',
  }),
  'prevision.afp': falta('la AFP', {
    motivo: 'Sin AFP no se pueden calcular sus cotizaciones.',
    arreglo: 'afp',
  }),
  'prevision.ips-data': faltan('los datos de IPS o ex caja'),
  'prevision.health': falta('la institución de salud', {
    motivo: 'Sin ella no se puede calcular su cotización de salud.',
    arreglo: 'salud',
  }),
  'prevision.health-currency': falta('la moneda del plan de salud', { arreglo: 'salud' }),
  'prevision.health-plan': falta('el valor del plan de salud', { arreglo: 'salud' }),
  'prevision.health-ges': falta('el adicional GES', { arreglo: 'salud' }),
  'prevision.account2-currency': falta('la moneda de la Cuenta 2'),
  'prevision.account2-value': falta('el valor de la Cuenta 2'),
  'prevision.apv-institution': APVI,
  'prevision.apv-currency': APVI,
  'prevision.apv-amount': APVI,
  'prevision.apv-payment': APVI,
  'prevision.apv-agreement': APVI,
  'bank.bank': falta('el banco', { motivo: MOTIVO_CUENTA, arreglo: 'cuenta' }),
  'bank.account-type': falta('el tipo de cuenta', { motivo: MOTIVO_CUENTA, arreglo: 'cuenta' }),
  'bank.account-number': falta('el número de cuenta', {
    motivo: 'Una cuenta temporal o vacía no sirve para pagarle.',
    arreglo: 'cuenta',
  }),
  'honorarios.bank-data': faltan('los datos de pago', {
    motivo: 'Agréguelos si le pagará por transferencia.',
  }),
};

/** Cuando varios faltantes se resuelven con el mismo arreglo, se piden juntos. */
export const TEXTOS_ARREGLO: Readonly<Record<ArregloFicha, TextoPendiente>> = {
  afp: falta('la AFP'),
  salud: faltan('datos de salud'),
  cuenta: falta('la cuenta bancaria'),
  jornada: { titulo: 'Falta completar la jornada', corto: 'completar la jornada' },
};

/** Título de un pendiente por su id, aunque ya nadie lo tenga. */
export function tituloPendiente(id: string): string {
  return (TEXTOS_ARREGLO[id as ArregloFicha] ?? TEXTOS[id])?.titulo ?? 'Otro dato pendiente';
}

/** El estado se ve en la cabecera y el alta se retoma desde el pie: no son datos de una pestaña. */
const FUERA_DE_LAS_PESTANAS: ReadonlySet<string> = new Set([
  'alta.basica',
  'alta.avanzada',
  'employee.status',
]);

export function pendientesVisibles(
  faltantes: readonly FaltanteFichaEmpleado[],
): PendienteVisible[] {
  const reunidos = new Map<string, FaltanteFichaEmpleado[]>();
  for (const faltante of faltantes) {
    if (FUERA_DE_LAS_PESTANAS.has(faltante.id)) continue;
    const clave = TEXTOS[faltante.id]?.arreglo ?? faltante.id;
    reunidos.set(clave, [...(reunidos.get(clave) ?? []), faltante]);
  }
  return [...reunidos].map(([clave, grupo]) => reunir(clave, grupo));
}

function reunir(clave: string, faltantes: FaltanteFichaEmpleado[]): PendienteVisible {
  const [origen] = faltantes;
  const textos = faltantes.map(textoDe);
  const arreglo = textos[0].arreglo;
  const varios = faltantes.length > 1 && arreglo;
  const texto = varios ? TEXTOS_ARREGLO[arreglo] : textos[0];
  const obligatorio = faltantes.some((faltante) => faltante.obligatorio);
  return {
    id: varios ? clave : origen.id,
    titulo: texto.titulo,
    motivo: varios
      ? `${verboFalta(textos[0].corto)} ${enumerar(textos.map(({ corto }) => corto))}.`
      : (texto.motivo ?? (obligatorio ? MOTIVO_OBLIGATORIO : MOTIVO_AVISO)),
    corto: texto.corto,
    accion: texto.accion ?? 'Registrar',
    obligatorio,
    campos: faltantes.map(({ campo }) => campo),
    ...(arreglo ? { arreglo } : {}),
    origen,
  };
}

/** Un ítem sin texto propio igual se muestra, con el mensaje de la regla. */
function textoDe({ id, mensaje }: FaltanteFichaEmpleado): TextoPendiente {
  return TEXTOS[id] ?? { titulo: mensaje, corto: 'completar otro dato' };
}

/** «el banco, el tipo de cuenta y el número de cuenta». */
export function enumerar(partes: readonly string[]): string {
  return partes.length < 2
    ? (partes[0] ?? '')
    : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

/** «Falta la AFP», «Faltan los nombres». */
export function verboFalta(corto: string): 'Falta' | 'Faltan' {
  return /^(los|las) /.test(corto) ? 'Faltan' : 'Falta';
}
