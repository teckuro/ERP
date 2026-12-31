import { Injectable, signal } from '@angular/core';

import { planIncluye, type FuncionPlan, type PlanEmpresa } from './plan-empresa.rules';

/**
 * Plan contratado por la empresa de la sesión (PLAN-01). Lo llena
 * `ErpPermisosRemuneracionesService` junto con los permisos: aquí no se consulta la base.
 */
@Injectable({ providedIn: 'root' })
export class PlanEmpresaStore {
  /** `null`: sin plan, sin cargar o no se pudo leer. */
  readonly plan = signal<PlanEmpresa | null>(null);

  incluye(funcion: FuncionPlan): boolean {
    return planIncluye(this.plan(), funcion);
  }
}
