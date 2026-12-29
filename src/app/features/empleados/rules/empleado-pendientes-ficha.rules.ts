import { ITEMS_DE_PROCESO } from './empleado-completitud-ficha.rules';
import type {
  EmpleadoFichaDiagnostico,
  EmpleadoFichaValidacionItem,
  EmpleadoFichaValidacionTab,
} from './empleado-ficha-validacion.rules';

/** Un dato que falta o un aviso, con el bloque al que pertenece (REQ-020). */
export interface PendienteFicha {
  id: string;
  bloque: EmpleadoFichaValidacionTab;
  mensaje: string;
  /** `false`: aviso que no impide completar la ficha. */
  obligatorio: boolean;
  /** Control del formulario que lo resuelve (`grupo.control`). */
  campo?: string;
  defaultCode?: string;
}

/** Obligatorios primero; entre ellos, los datos antes que los pasos del alta o el estado. */
export function pendientesDesdeDiagnostico(
  diagnostico: Pick<EmpleadoFichaDiagnostico, 'bloqueos' | 'advertencias'>,
): PendienteFicha[] {
  const datos = diagnostico.bloqueos.filter((item) => !ITEMS_DE_PROCESO.has(item.id));
  const proceso = diagnostico.bloqueos.filter((item) => ITEMS_DE_PROCESO.has(item.id));

  return [
    ...[...datos, ...proceso].map((item) => aPendiente(item, true)),
    ...diagnostico.advertencias.map((item) => aPendiente(item, false)),
  ];
}

function aPendiente(item: EmpleadoFichaValidacionItem, obligatorio: boolean): PendienteFicha {
  return {
    id: item.id,
    bloque: item.tabFicha,
    mensaje: item.detalle || item.label,
    obligatorio,
    campo: item.controlPath,
    defaultCode: item.defaultCode,
  };
}

const TEXTO_APVI = 'Complete el APVI o desactive «Tiene APVI».';

/** Textos por ítem, no por palabras del mensaje: «bruto» contiene «rut» y clasificaba mal. */
const TEXTOS: Readonly<Record<string, string>> = {
  'alta.basica': 'Complete la ficha por secciones.',
  'alta.avanzada': 'Continúe el alta avanzada.',
  'employee.status': 'La ficha debe quedar en estado Activo.',
  'personal.identity': 'Ingrese un RUT o pasaporte válido.',
  'personal.birthdate': 'Ingrese la fecha de nacimiento.',
  'personal.names': 'Ingrese los nombres.',
  'personal.lastname': 'Ingrese el apellido paterno.',
  'personal.sex': 'Seleccione el sexo registral.',
  'personal.country': 'Seleccione el país o la nacionalidad.',
  'personal.marital-status': 'Seleccione el estado civil.',
  'personal.email-empty': 'Ingrese el correo de contacto.',
  'personal.phone-empty': 'Agregue un teléfono de contacto.',
  'contact.commune': 'Seleccione la comuna del domicilio.',
  'contact.commune-honorarios': 'Agregue la comuna del prestador si la usará como contacto.',
  'honorarios.service': 'Ingrese el servicio del prestador.',
  'contract.position': 'Defina un cargo real.',
  'contract.branch': 'Seleccione la sucursal.',
  'contract.worker-type': 'Seleccione el tipo de trabajador.',
  'contract.schedule-type': 'Seleccione el tipo de jornada.',
  'contract.contract-type': 'Seleccione el tipo de contrato.',
  'contract.start-date': 'Ingrese la fecha de ingreso.',
  'contract.document-date': 'Ingrese la fecha del contrato.',
  'contract.end-date': 'Ingrese la fecha de término del contrato.',
  'contract.salary': 'Ingrese un sueldo base válido.',
  'honorarios.amount': 'Ingrese el monto bruto de honorarios.',
  'contract.currency': 'Seleccione la moneda de la remuneración.',
  'honorarios.currency': 'Seleccione la moneda del monto bruto.',
  'contract.weekly-hours': 'Ingrese las horas semanales pactadas.',
  'contract.weekly-hours-current-limit':
    'La jornada supera 42 horas semanales, el máximo desde el 26-04-2026.',
  'contract.weekly-days': 'Ingrese los días semanales de trabajo.',
  'contract.weekly-days-limit': 'La jornada no puede superar 6 días por semana.',
  'prevision.regime': 'Seleccione el régimen o el motivo de «Sin previsión».',
  'prevision.afp': 'Seleccione la AFP.',
  'prevision.ips-data': 'Complete los datos de IPS o ex-caja.',
  'prevision.health': 'Seleccione la institución de salud.',
  'prevision.health-currency': 'Seleccione la moneda del plan de salud.',
  'prevision.health-plan': 'Ingrese el valor del plan de salud.',
  'prevision.health-ges': 'Ingrese el adicional AUGE/GES.',
  'prevision.account2-currency': 'Seleccione la moneda de la Cuenta 2.',
  'prevision.account2-value': 'Ingrese el valor de la Cuenta 2.',
  'prevision.apv-institution': TEXTO_APVI,
  'prevision.apv-currency': TEXTO_APVI,
  'prevision.apv-amount': TEXTO_APVI,
  'prevision.apv-payment': TEXTO_APVI,
  'prevision.apv-agreement': TEXTO_APVI,
  'bank.bank': 'Seleccione el banco.',
  'bank.account-type': 'Seleccione el tipo de cuenta.',
  'bank.account-number': 'Ingrese una cuenta bancaria real.',
};

/** Texto corto para la ficha; si el ítem no tiene uno propio, el de la regla. */
export function textoPendienteFicha(pendiente: PendienteFicha): string {
  if (pendiente.defaultCode === 'cuenta-bancaria:draft') {
    return 'Reemplace la cuenta bancaria temporal.';
  }
  return TEXTOS[pendiente.id] ?? pendiente.mensaje;
}
