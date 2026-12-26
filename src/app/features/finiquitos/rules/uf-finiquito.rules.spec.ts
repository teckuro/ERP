import { describe, expect, it } from 'vitest';

import { avisoUfProvisional, periodoUf, usaUf } from './uf-finiquito.rules';

describe('UF del finiquito', () => {
  it('es la del mes anterior al pago, también al cambiar de año', () => {
    expect(periodoUf('2027-01-05')).toBe('2026-12');
  });

  it('avisa solo si se usó una anterior', () => {
    expect(avisoUfProvisional('2026-12', '2027-01-05')).toBe('');
    expect(avisoUfProvisional(null, '2027-01-05')).toBe('');
    expect(avisoUfProvisional('2026-11', '2027-01-05')).toBe(
      'Se usa la UF de 11-2026 mientras se publica la definitiva.',
    );
  });

  it('solo importa con indemnizaciones', () => {
    expect(usaUf([{ clave: 'vacaciones' }])).toBe(false);
    expect(usaUf([{ clave: 'aviso-previo' }])).toBe(true);
  });
});
