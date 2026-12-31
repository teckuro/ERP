import { inject, Injectable } from '@angular/core';

import { limpiarAlCambiarUsuario } from '../../../core/auth/limpiar-al-cambiar-usuario';
import type { RespuestasUso } from '../../../core/empresa-uso/uso-empresa.rules';
import { UsoEmpresaStore } from '../../../core/empresa-uso/uso-empresa.store';
import { UsoEmpresaRepository } from '../data-access/uso-empresa.repository';

@Injectable({ providedIn: 'root' })
export class UsoEmpresaService {
  private readonly repository = inject(UsoEmpresaRepository);
  private readonly store = inject(UsoEmpresaStore);

  // Las respuestas son de la empresa: no se heredan entre sesiones.
  private readonly generacion = limpiarAlCambiarUsuario(() => {
    this.store.respuestas.set(undefined);
    this.store.pedido.set(false);
  });

  /** Si falla, queda sin cargar: la pantalla muestra todo y no pregunta. */
  async cargar(): Promise<void> {
    const generacion = this.generacion();
    try {
      const respuestas = await this.repository.leer();
      if (generacion === this.generacion()) this.store.respuestas.set(respuestas);
    } catch {
      // Es una comodidad: no se interrumpe el trabajo por no poder ocultar opciones.
    }
  }

  async guardar(respuestas: RespuestasUso): Promise<void> {
    const generacion = this.generacion();
    await this.repository.guardar(respuestas);
    if (generacion === this.generacion()) this.store.respuestas.set(respuestas);
  }
}
