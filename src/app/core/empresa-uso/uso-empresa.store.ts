import { computed, Injectable, signal } from '@angular/core';

import type { RespuestasUso, TemaUso } from './uso-empresa.rules';

/**
 * Lo que respondió la empresa sobre lo que usa (USO-01). Mientras no se sepa, no oculta nada.
 * Lo llena `UsoEmpresaService`: aquí no se consulta la base.
 */
@Injectable({ providedIn: 'root' })
export class UsoEmpresaStore {
  /** `undefined`: sin cargar. `null`: la empresa todavía no responde. */
  readonly respuestas = signal<RespuestasUso | null | undefined>(undefined);
  /** La persona pidió ver o cambiar las respuestas. */
  readonly pedido = signal(false);

  readonly respondio = computed(() => !!this.respuestas());

  /** Solo un «No» oculta, y nunca un dato que ya está en uso. */
  oculta(tema: TemaUso, enUso = false): boolean {
    return !enUso && this.respuestas()?.[tema] === false;
  }
}
