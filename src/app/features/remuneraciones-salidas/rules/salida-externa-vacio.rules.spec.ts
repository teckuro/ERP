import { describe, expect, it } from 'vitest';

import { construirEmptySalidaExterna } from './salida-externa-vacio.rules';

describe('salida-externa-vacio.rules', () => {
  it('previred incluye copy de exportación', () => {
    const vm = construirEmptySalidaExterna('previred');
    expect(vm.title).toContain('Previred');
    expect(vm.primaryLabel).toBe('Ir a liquidaciones oficiales');
  });

  it('lre incluye copy del libro', () => {
    const vm = construirEmptySalidaExterna('lre');
    expect(vm.title).toContain('libro');
    expect(vm.chipLabel).toBe('Sin exportables');
  });
});
