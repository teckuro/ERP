import { describe, expect, it } from 'vitest';

import { crearVista } from '../../parametros-generales/testing/parametros.fixtures';
import { parametrosDelMes } from './parametros-del-mes.rules';

describe('parametrosDelMes', () => {
  it('sin confirmar, dice lo mismo que la pantalla de Parámetros', () => {
    const vista = crearVista();
    vista.actual.config = null;
    expect(parametrosDelMes(vista)).toMatchObject({
      listos: false,
      nota: 'Falta confirmar',
      titulo: 'Confirme los datos de la empresa',
    });
  });

  it('sin datos oficiales no está listo', () => {
    const vista = crearVista();
    vista.actual.oficial = null;
    expect(parametrosDelMes(vista)).toMatchObject({ listos: false, nota: 'Sin datos oficiales' });
  });

  it('un mes cerrado ya no pide nada', () => {
    const vista = crearVista();
    vista.periodoRemuneracion = { ...vista.periodoRemuneracion!, estado: 'cerrado' };
    expect(parametrosDelMes(vista)).toMatchObject({ listos: true, nota: 'Listos' });
  });
});
