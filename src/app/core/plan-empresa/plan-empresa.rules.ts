/** PLAN-01: qué trae cada plan. La base repite este reparto en `plan_empresa_incluye()`. */
export const PLANES_EMPRESA = ['esencial', 'completo', 'avanzado'] as const;
export type PlanEmpresa = (typeof PLANES_EMPRESA)[number];

export const NOMBRES_PLAN: Readonly<Record<PlanEmpresa, string>> = {
  esencial: 'Esencial',
  completo: 'Completo',
  avanzado: 'Avanzado',
};

export type FuncionPlan =
  | 'pagos'
  | 'reportes'
  | 'documentos'
  | 'plantillas'
  | 'asistente'
  | 'perfiles'
  | 'historial'
  | 'licencias_correo';

/**
 * Plan más bajo que trae cada función. Las nóminas quincenales, semanales y extraordinarias
 * también son del Avanzado: esas las resuelve la base en `obtener_feature_gates_nomina()`.
 */
const DESDE: Readonly<Record<FuncionPlan, PlanEmpresa>> = {
  pagos: 'completo',
  reportes: 'completo',
  documentos: 'completo',
  plantillas: 'completo',
  asistente: 'avanzado',
  perfiles: 'avanzado',
  historial: 'avanzado',
  licencias_correo: 'avanzado',
};

/** Lo que gana la empresa con cada plan, para elegirlo en Empresas. */
export const DETALLE_PLAN: Readonly<Record<PlanEmpresa, string>> = {
  esencial:
    'Todo lo que pide la ley: nómina, liquidaciones, declaraciones, vacaciones y finiquitos.',
  completo:
    'Suma pagos con archivo para el banco, reportes, certificados, documentos y plantillas de contrato propias.',
  avanzado:
    'Suma asistente, licencias por correo, nóminas quincenales, semanales y extraordinarias, perfiles a medida e historial.',
};

/** Sin plan, o con uno que la app no conoce, no se oculta nada: la base igual lo exige. */
export function planIncluye(plan: PlanEmpresa | null, funcion: FuncionPlan): boolean {
  return !plan || PLANES_EMPRESA.indexOf(plan) >= PLANES_EMPRESA.indexOf(DESDE[funcion]);
}

export function normalizarPlan(valor: unknown): PlanEmpresa | null {
  return PLANES_EMPRESA.find((plan) => plan === valor) ?? null;
}
