import { describe, expect, it } from 'vitest';

import {
  EMPTY_EMPLEADO_FORM_CATALOGOS,
  type EmpleadoFormCatalogos,
} from '../models/empleado-catalogos.model';
import { fichaDePrueba } from '../testing/ficha-empleado.fixture';
import { bloquesFicha, pestanaDeBloque, type PestanaFicha } from './ficha-empleado-panel.presenter';

const catalogos = {
  ...EMPTY_EMPLEADO_FORM_CATALOGOS,
  monedas: [
    { value: 1, label: 'Peso', codigo: 'CLP' },
    { value: 2, label: 'UF', codigo: 'UF' },
  ],
  bancos: [{ value: 1, label: 'Banco Estado' }],
  tiposCuentaBancaria: [{ value: 1, label: 'Cuenta vista' }],
  comunas: [{ value: 1, label: 'Ñuñoa' }],
  afps: [{ value: 1, label: 'AFP Modelo' }],
  entidadesSalud: [{ value: 1, label: 'Colmena' }],
} as unknown as EmpleadoFormCatalogos;

function datos(
  pestana: PestanaFicha,
  cambiar: (ficha: ReturnType<typeof fichaDePrueba>) => void = () => undefined,
) {
  const ficha = fichaDePrueba();
  cambiar(ficha);
  return Object.fromEntries(
    bloquesFicha(pestana, ficha, catalogos).flatMap((bloque) =>
      bloque.datos.map((d) => [d.etiqueta, d]),
    ),
  );
}

describe('ficha-empleado-panel.presenter', () => {
  it('cada bloque de la completitud tiene su pestaña', () => {
    expect(
      (['general', 'laboral', 'remuneracion', 'prevision', 'pago', 'historial'] as const).map(
        pestanaDeBloque,
      ),
    ).toEqual(['pago-contacto', 'trabajo', 'trabajo', 'prevision', 'pago-contacto', 'historial']);
  });

  it('trabajo: jornada, sueldo y tipo de contrato aunque el catálogo no lo traiga', () => {
    const d = datos('trabajo');
    expect(d['Contrato'].valor).toBe('Indefinido');
    expect(d['Sueldo base'].valor).toBe('$900.000');
    expect(d['Jornada']).toMatchObject({ valor: '42 horas a la semana', detalle: 'En 5 días' });
    expect(d['Término']).toBeUndefined();
  });

  it('un dato esencial que falta dice «Sin dato»', () => {
    const d = datos('trabajo', (f) => {
      f.valoresGuardados.contrato['cargo'] = 'Sin cargo';
      f.valoresGuardados.contrato['horasSemanales'] = null;
      f.valoresGuardados.contrato['sueldoBase'] = 0;
    });
    for (const dato of ['Cargo', 'Jornada', 'Sueldo base']) {
      expect(d[dato]).toMatchObject({ valor: 'Sin dato', vacio: true });
    }
  });

  it('sin departamento muestra el mismo dato que el listado', () => {
    expect(datos('trabajo')['Departamento'].valor).toBe('Administracion');
    expect(
      datos('trabajo', (f) => (f.departamento = 'Sin departamento'))['Departamento'].vacio,
    ).toBe(true);
  });

  it('excluido de la jornada no muestra horas (art. 22 CT)', () => {
    const d = datos(
      'trabajo',
      (f) => (f.valoresGuardados.contrato['excluidoLimiteJornada'] = true),
    );
    expect(d['Jornada'].valor).toBe('Sin límite de horas (art. 22)');
  });

  it('honorarios: monto bruto, sin jornada ni previsión', () => {
    const cambiar = (f: ReturnType<typeof fichaDePrueba>) => {
      f.valoresGuardados.contrato['relacionLaboral'] = 'HONORARIOS';
    };
    const trabajo = datos('trabajo', cambiar);
    expect(trabajo['Contrato'].valor).toBe('Honorarios');
    expect(trabajo['Monto bruto'].valor).toBe('$900.000');
    expect(trabajo['Jornada']).toBeUndefined();
    expect(Object.keys(datos('prevision', cambiar))).toEqual(['Previsión y salud']);
  });

  it('previsión: AFP sin la sigla repetida y el plan de salud en su moneda', () => {
    const d = datos('prevision', (f) => (f.valoresGuardados.previsionSalud['idMonedaPlan'] = 2));
    expect(d['AFP'].valor).toBe('Modelo');
    expect(d['Salud']).toMatchObject({ valor: 'Colmena', detalle: 'Plan de 4,2 UF' });
    expect(d['Institución']).toBeUndefined();
  });

  it('la cuenta muestra solo los últimos cuatro dígitos', () => {
    expect(datos('pago-contacto')['Cuenta'].valor).toBe('Cuenta vista terminada en 3456');
  });

  it('la cuenta temporal del alta no cuenta como cuenta', () => {
    const d = datos(
      'pago-contacto',
      (f) => (f.valoresGuardados.bancario['numeroCuenta'] = 'DRAFT-XYZ'),
    );
    expect(d['Cuenta']).toMatchObject({ valor: 'Sin dato', vacio: true });
  });

  it('dirección en una línea con su comuna', () => {
    expect(datos('pago-contacto')['Dirección'].valor).toBe('Calle Uno 123, Ñuñoa');
  });

  it('sin historial no devuelve bloques', () => {
    expect(bloquesFicha('historial', fichaDePrueba(), catalogos)).toEqual([]);
  });
});
