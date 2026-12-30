import { describe, expect, it } from 'vitest';

import { fichaDePrueba } from '../../empleados/testing/ficha-empleado.fixture';
import { trabajadorSnapshotDesdeFicha } from './proceso-mensual.model';

const MONEDAS = [
  { value: 1, label: 'Pesos', codigo: 'CLP' },
  { value: 2, label: 'UF', codigo: 'UF' },
];

function ficha(contrato: object, previsionSalud: object) {
  const base = fichaDePrueba();
  return fichaDePrueba({
    formValue: {
      ...base.formValue,
      contrato: { ...base.formValue.contrato, ...contrato },
      previsionSalud: { ...base.formValue.previsionSalud, ...previsionSalud },
    },
  });
}

describe('trabajadorSnapshotDesdeFicha: trabajo pesado y APV (M7)', () => {
  it('lleva la calificación del puesto y el APV pactado al cálculo', () => {
    const snapshot = trabajadorSnapshotDesdeFicha(
      ficha(
        { tipoTrabajoPesado: 'PESADO' },
        { tieneApv: true, idInstitucionApv: 2, idMonedaApv: 2, montoApv: 1.5, regimenApv: 'B' },
      ),
      MONEDAS,
    );

    expect(snapshot.tipoTrabajoPesado).toBe('PESADO');
    expect(snapshot.apv).toEqual({ idInstitucion: 2, valor: 1.5, moneda: 'UF', regimen: 'B' });
  });

  it('una ficha sin esos datos, o congelada antes de que existieran, no los inventa', () => {
    const snapshot = trabajadorSnapshotDesdeFicha(
      ficha({ tipoTrabajoPesado: undefined }, { tieneApv: false, montoApv: 1.5 }),
      MONEDAS,
    );

    expect(snapshot.tipoTrabajoPesado).toBeNull();
    expect(snapshot.apv).toBeNull();
  });
});

it('la ficha lleva al cálculo el tope de gratificación proporcional y las horas', () => {
  const snapshot = trabajadorSnapshotDesdeFicha(
    ficha({ gratificacionProporcional: true, horasSemanales: 20 }, {}),
    MONEDAS,
  );

  expect(snapshot.gratificacionProporcional).toBe(true);
  expect(snapshot.horasSemanales).toBe(20);
});
