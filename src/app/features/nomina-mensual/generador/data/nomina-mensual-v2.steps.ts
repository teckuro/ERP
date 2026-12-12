/** Metadatos del stepper del Generador (labels de pasos). No es fallback de datos de negocio. */

import { ETIQUETA_PASO_NOMINA, type PayrollStep } from '../../models/nomina-generador.models';

export const payrollSteps: PayrollStep[] = [
  { id: 'parameters', number: 1, title: ETIQUETA_PASO_NOMINA.parameters, subtitle: 'Configurar' },
  { id: 'dotacion', number: 2, title: ETIQUETA_PASO_NOMINA.dotacion, subtitle: 'Revisar' },
  { id: 'movements', number: 3, title: ETIQUETA_PASO_NOMINA.movements, subtitle: 'Registrar' },
  { id: 'calculation', number: 4, title: ETIQUETA_PASO_NOMINA.calculation, subtitle: 'Procesar' },
  { id: 'closure', number: 5, title: ETIQUETA_PASO_NOMINA.closure, subtitle: 'Autorizar' },
];
