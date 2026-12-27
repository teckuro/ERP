import { Injectable, signal } from '@angular/core';

/**
 * Aviso de que se guardó algo del proceso del mes (un pago, una nómina, un envío). Quien
 * muestra el avance lo vuelve a consultar sin que las pantallas tengan que conocerlo.
 */
@Injectable({ providedIn: 'root' })
export class CambiosMesService {
  private readonly contador = signal(0);
  readonly version = this.contador.asReadonly();

  avisar(): void {
    this.contador.update((n) => n + 1);
  }
}
