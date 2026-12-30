import { describe, expect, it } from 'vitest';

import type { PlantillaContrato } from '../models/plantilla-contrato.model';
import { estadoRevision, notaRevision } from './plantillas-contrato.presenter';

const plantilla = (datos: Partial<PlantillaContrato> = {}): PlantillaContrato => ({
  tipo: 'INDEFINIDO',
  version: 0,
  revisadaEl: null,
  revisadaPor: null,
  clausulas: [],
  marcas: [],
  exigidas: [],
  ...datos,
});

describe('revisión de una plantilla', () => {
  it('sin revisar pide un abogado', () => {
    expect(estadoRevision(plantilla())).toBe('Sin revisar');
    expect(notaRevision(plantilla())).toContain('abogado');
  });

  it('revisada dice cuándo y quién', () => {
    const revisada = plantilla({ revisadaEl: '2026-12-22', revisadaPor: 'Laura Pinto' });
    expect(estadoRevision(revisada)).toBe('Revisada el 22-12-2026');
    expect(notaRevision(revisada)).toContain('La revisó Laura Pinto.');
  });
});
