import { DestroyRef, Injectable, inject, signal } from '@angular/core';

interface PreguntaCambios {
  continuar: () => void;
  alSeguir?: () => void;
}

/**
 * Lo escrito que aún no se guarda, en cualquier pantalla (F-13).
 *
 * Cada formulario se anota con `registrar` y la pregunta es una sola para todo el sistema:
 * la muestra `AvisoCambiosSinGuardarComponent`, en el marco de la aplicación.
 */
@Injectable({ providedIn: 'root' })
export class CambiosSinGuardarService {
  private readonly fuentes = new Set<() => boolean>();
  private readonly _pregunta = signal<PreguntaCambios | null>(null);
  /** Con valor, la pregunta está a la vista. */
  readonly pregunta = this._pregunta.asReadonly();

  /** Se llama al construir el componente: se olvida solo cuando este se destruye. */
  registrar(hayCambios: () => boolean): void {
    this.fuentes.add(hayCambios);
    inject(DestroyRef).onDestroy(() => this.fuentes.delete(hayCambios));
  }

  hayCambios(): boolean {
    return [...this.fuentes].some((hayCambios) => hayCambios());
  }

  /** Sin cambios continúa de inmediato; con cambios pregunta, y continúa si acepta perderlos. */
  antesDePerder(hayCambios: boolean, continuar: () => void, alSeguir?: () => void): void {
    if (!hayCambios) {
      continuar();
      return;
    }
    // Nunca dos preguntas: la nueva reemplaza a la que estaba abierta.
    this._pregunta()?.alSeguir?.();
    this._pregunta.set({ continuar, alSeguir });
  }

  /** Para dejar la pantalla: revisa todos los formularios abiertos. */
  puedeSalir(): boolean | Promise<boolean> {
    if (!this.hayCambios()) return true;
    return new Promise((resolver) =>
      this.antesDePerder(
        true,
        () => resolver(true),
        () => resolver(false),
      ),
    );
  }

  descartar(): void {
    const pregunta = this._pregunta();
    this._pregunta.set(null);
    pregunta?.continuar();
  }

  seguirEditando(): void {
    const pregunta = this._pregunta();
    this._pregunta.set(null);
    pregunta?.alSeguir?.();
  }
}
