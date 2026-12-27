import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';

import { etiquetaPeriodoDesdeYm } from '../core/services/periodo-activo.service';
import { mesDeTrabajo } from './shell-mes.util';

function periodoFalso(inicial: string) {
  const periodoYm = signal(inicial);
  return {
    periodoYm,
    etiqueta: (() => etiquetaPeriodoDesdeYm(periodoYm())) as never,
    setPeriodoYm: (ym: string) => periodoYm.set(ym),
  };
}

describe('mesDeTrabajo', () => {
  it('muestra el mes de trabajo y lo cambia, también al cruzar de año', () => {
    const periodo = periodoFalso('2026-12');
    expect(mesDeTrabajo(periodo).etiqueta).toBe('Diciembre 2026');

    mesDeTrabajo(periodo).siguiente?.();
    expect(periodo.periodoYm()).toBe('2027-01');
    mesDeTrabajo(periodo).anterior?.();
    expect(periodo.periodoYm()).toBe('2026-12');
  });

  it('mientras la pantalla guarda no deja cambiar el mes', () => {
    const mes = mesDeTrabajo(periodoFalso('2026-12'), true);
    expect(mes.anterior).toBeNull();
    expect(mes.siguiente).toBeNull();
  });
});
