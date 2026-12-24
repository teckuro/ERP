import { describe, expect, it } from 'vitest';

import { pestanaParametrosDesdeQuery } from './parametros.page';

describe('pestanaParametrosDesdeQuery', () => {
  it('abre la pestaña pedida y, si no existe, la de la empresa', () => {
    expect(pestanaParametrosDesdeQuery('impuesto')).toBe('impuesto');
    for (const valor of [null, 'configCliente', 'toString']) {
      expect(pestanaParametrosDesdeQuery(valor)).toBe('empresa');
    }
  });
});
