export type SalidaExternaModulo = 'previred' | 'lre';

export interface SalidaExternaEmptyVm {
  chipLabel: string;
  title: string;
  description: string;
  primaryLabel: string;
}

export function construirEmptySalidaExterna(modulo: SalidaExternaModulo): SalidaExternaEmptyVm {
  if (modulo === 'previred') {
    return {
      chipLabel: 'Sin exportables',
      title: 'Sin nóminas exportables para Previred',
      description:
        'Genere liquidaciones oficiales desde una nómina cerrada o liquidada. Aquí podrá revisar advertencias y descargar el borrador.',
      primaryLabel: 'Ir a liquidaciones oficiales',
    };
  }

  return {
    chipLabel: 'Sin exportables',
    title: 'Sin nóminas exportables para el libro',
    description:
      'Genere liquidaciones oficiales desde una nómina cerrada o liquidada. Aquí podrá preparar el borrador CSV del libro de remuneraciones.',
    primaryLabel: 'Ir a liquidaciones oficiales',
  };
}
