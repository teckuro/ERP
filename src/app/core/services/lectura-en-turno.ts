import { Injectable, type OnDestroy } from '@angular/core';

/**
 * Una lectura a la vez, y en espera solo la última que se pidió. Es para los menús que consultan
 * la base al cambiar de opción: la base sigue trabajando en lo que la pantalla ya descartó, y
 * varios cambios seguidos la saturaban hasta cortar las consultas por tiempo.
 *
 * Va en `providers` de la pantalla que tiene el menú, no en la raíz: así una no espera a otra.
 */
@Injectable()
export class LecturaEnTurno implements OnDestroy {
  private enCurso: Promise<void> | null = null;
  private siguiente: (() => Promise<void>) | null = null;

  /** `leer` maneja sus propios errores. La promesa termina cuando no queda nada por leer. */
  pedir(leer: () => Promise<void>): Promise<void> {
    this.siguiente = leer;
    this.enCurso ??= this.leerPendientes();
    return this.enCurso;
  }

  ngOnDestroy(): void {
    this.siguiente = null;
  }

  private async leerPendientes(): Promise<void> {
    try {
      while (this.siguiente) {
        const leer = this.siguiente;
        this.siguiente = null;
        await leer();
      }
    } finally {
      this.enCurso = null;
    }
  }
}
