import { describe, expect, it } from 'vitest';

import { aplicarFichasCongeladas, type FichaCongelada } from './ficha-congelada.rules';

interface Fila {
  id_persona: number | null;
  id_contrato: number | null;
  nombres: string | null;
  afp_nombre: string | null;
  fretiro: string | null;
}

const COLUMNAS = ['id_persona', 'id_contrato', 'nombres', 'afp_nombre', 'fretiro'] as const;

const viva = (cambios: Partial<Fila> = {}): Fila => ({
  id_persona: 1,
  id_contrato: 10,
  nombres: 'Ana María',
  afp_nombre: 'Modelo',
  fretiro: null,
  ...cambios,
});

const copia = (resumen: Record<string, unknown>, idContrato = 10): FichaCongelada => ({
  idPersona: 1,
  idContrato,
  resumen,
  tramoAsignacionFamiliar: null,
  condiciones: new Set(),
});

const aplicar = (vivas: Fila[], ...copias: FichaCongelada[]) =>
  aplicarFichasCongeladas(vivas, new Map(copias.map((c) => [c.idPersona, c])), COLUMNAS);

describe('aplicarFichasCongeladas (M22)', () => {
  it('informa la AFP con que se calculó aunque la ficha haya cambiado después', () => {
    const [fila] = aplicar([viva()], copia({ nombres: 'Ana María', afp_nombre: 'Habitat' }));
    expect(fila.afp_nombre).toBe('Habitat');
  });

  it('toma la corrección del nombre hecha en la ficha', () => {
    const [fila] = aplicar([viva()], copia({ nombres: 'Ana Mria', afp_nombre: 'Habitat' }));
    expect(fila.nombres).toBe('Ana María');
  });

  it('no inventa la previsión si la copia no la tenía', () => {
    expect(aplicar([viva()], copia({ afp_nombre: null }))[0].afp_nombre).toBeNull();
  });

  it('completa la fecha de retiro solo desde el mismo contrato', () => {
    const conRetiro = viva({ fretiro: '2026-11-15' });
    expect(aplicar([conRetiro], copia({}))[0].fretiro).toBe('2026-11-15');
    expect(aplicar([conRetiro], copia({}, 99))[0]).toMatchObject({
      id_contrato: 99,
      nombres: 'Ana María',
      fretiro: null,
    });
  });

  it('con varios contratos usa el de la nómina y deja una sola fila', () => {
    const filas = aplicar(
      [viva({ id_contrato: 11, afp_nombre: 'Uno' }), viva()],
      copia({ afp_nombre: 'Habitat' }),
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ id_contrato: 10, afp_nombre: 'Habitat' });
  });

  it('sin copia usa la ficha, y con copia no depende de que la ficha se pueda leer', () => {
    expect(aplicar([viva({ id_persona: 2 })])).toEqual([viva({ id_persona: 2 })]);
    expect(aplicar([], copia({ nombres: 'Ana', afp_nombre: 'Habitat' }))[0]).toMatchObject({
      id_persona: 1,
      nombres: 'Ana',
      afp_nombre: 'Habitat',
    });
  });
});
