import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../core/auth/auth.service';
import { irAlIngreso } from '../core/auth/salida-demo';
import { EmpresaActivaService } from '../core/services/empresa-activa.service';

/** Cierre de sesión a propósito, desde el menú del usuario o desde «Su sesión venció». */
@Injectable({ providedIn: 'root' })
export class CerrarSesionService {
  private readonly auth = inject(AuthService);
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly router = inject(Router);
  private readonly cerrandoState = signal(false);

  readonly cerrando = this.cerrandoState.asReadonly();

  async cerrar(): Promise<void> {
    if (this.cerrandoState()) return;
    this.cerrandoState.set(true);
    try {
      await this.auth.logout();
      this.empresaActiva.limpiar();
      await irAlIngreso(this.router);
    } finally {
      this.cerrandoState.set(false);
    }
  }
}
