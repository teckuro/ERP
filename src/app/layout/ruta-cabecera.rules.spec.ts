import { construirRutaCabecera, indiceNivelParaVolver } from './ruta-cabecera.rules';

const NOMINAS = '/remuneraciones/nominas';
const etiquetas = (ruta: ReturnType<typeof construirRutaCabecera>) => [
  ...ruta.anteriores.map((nivel) => nivel.label),
  ruta.actual,
];

describe('construirRutaCabecera', () => {
  it('usa el grupo del menú y no repite el título', () => {
    const ruta = construirRutaCabecera(
      [
        { label: 'Remuneraciones', path: NOMINAS },
        { label: 'Nóminas', path: NOMINAS },
        { label: 'Nómina Junio 2026' },
        { label: 'Cálculo' },
      ],
      'Cálculo',
    );
    expect(etiquetas(ruta)).toEqual(['Proceso del mes', 'Nóminas', 'Nómina Junio 2026', 'Cálculo']);
    expect(ruta.anteriores[0].path).toBeUndefined();
    expect(ruta.anteriores[1].path).toBe(NOMINAS);
  });

  it('agrega el título como último nivel cuando la ruta no lo incluye', () => {
    const ruta = construirRutaCabecera([{ label: 'Empresas', path: '/empresas' }], 'Ficha empresa');
    expect(etiquetas(ruta)).toEqual(['Configuración', 'Empresas', 'Ficha empresa']);
  });

  it('conserva el primer nivel si lleva de vuelta a una nómina concreta', () => {
    const volver = `${NOMINAS}?mes=2026-06`;
    const ruta = construirRutaCabecera(
      [{ label: 'Remuneraciones', path: volver }, { label: 'Movimientos' }],
      undefined,
    );
    expect(ruta.anteriores).toEqual([{ label: 'Remuneraciones', path: volver }]);
    expect(ruta.actual).toBe('Movimientos');
  });

  it('una pantalla fuera del menú deja su ruta tal como viene', () => {
    const migas = [{ label: 'Remuneraciones', path: NOMINAS }, { label: 'Recurrentes' }];
    expect(etiquetas(construirRutaCabecera(migas, undefined))).toEqual([
      'Remuneraciones',
      'Recurrentes',
    ]);
  });

  it('Resumen va directo, sin repetir el grupo Inicio que ya es el ícono', () => {
    expect(etiquetas(construirRutaCabecera([{ label: 'Resumen' }], 'Resumen'))).toEqual([
      'Resumen',
    ]);
  });

  it('sin migas ni título no hay ruta', () => {
    expect(construirRutaCabecera([], undefined)).toEqual({ anteriores: [], actual: null });
  });
});

describe('indiceNivelParaVolver', () => {
  it('elige el nivel con enlace más cercano, aunque el anterior no lleve a ninguna parte', () => {
    const niveles = [
      { label: 'Proceso del mes' },
      { label: 'Nóminas', path: NOMINAS },
      { label: 'Nómina Junio 2026' },
    ];
    expect(indiceNivelParaVolver(niveles)).toBe(1);
  });

  it('sin enlaces conserva el inmediatamente anterior', () => {
    expect(indiceNivelParaVolver([{ label: 'Configuración' }, { label: 'Empresas' }])).toBe(1);
  });

  it('sin niveles anteriores no elige ninguno', () => {
    expect(indiceNivelParaVolver([])).toBe(-1);
  });
});
