import { computed, DestroyRef, inject, signal } from '@angular/core';

import { minutosYSegundos } from './acceso.rules';

/** Espera visible en segundos. Se detiene sola al destruir el componente que la crea. */
export function crearCuentaRegresiva() {
  const restante = signal(0);
  let reloj: ReturnType<typeof setInterval> | undefined;
  const detener = (): void => clearInterval(reloj);
  inject(DestroyRef).onDestroy(detener);

  return {
    restante: restante.asReadonly(),
    activa: computed(() => restante() > 0),
    texto: computed(() => minutosYSegundos(restante())),
    /** `leer` da los segundos que faltan: así la cuenta no se atrasa si el equipo se suspende. */
    iniciar(leer: () => number, alTerminar?: () => void): void {
      detener();
      restante.set(leer());
      if (restante() <= 0) return;
      reloj = setInterval(() => {
        restante.set(leer());
        if (restante() > 0) return;
        detener();
        alTerminar?.();
      }, 250);
    },
  };
}
