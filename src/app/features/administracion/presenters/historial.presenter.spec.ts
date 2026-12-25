import { describe, expect, it } from 'vitest';

import {
  cambioFicticio,
  perfilFicticio,
  registroFicticio,
  usuarioFicticio,
} from '../testing/administracion.fixtures';
import { presentarHistorial, presentarRegistro } from './historial.presenter';

describe('presentarRegistro', () => {
  const usuarios = [usuarioFicticio()];
  const presentar = (cambio: Parameters<typeof registroFicticio>[0] = {}) =>
    presentarRegistro(registroFicticio(cambio), usuarios);

  it('dice qué cambió, sobre quién, en qué pantalla y quién lo hizo', () => {
    expect(presentar()).toMatchObject({
      titulo: 'Cuenta bancaria modificada',
      sobre: 'Persona Ficticia',
      pantalla: 'Empleados',
      quien: 'Persona Uno',
      datos: [
        { nombre: 'Banco', valor: 'De BANCOESTADO a BANCO DE CHILE' },
        { nombre: 'Número de cuenta', valor: 'De Terminada en 0785 a Terminada en 3391' },
      ],
    });
  });

  it('avisa que la cuenta cambió aunque termine igual', () => {
    const igual = { numero_cuenta: 'Terminada en 1234' };
    expect(presentar({ antes: igual, despues: igual }).datos).toEqual([
      { nombre: 'Número de cuenta', valor: 'Terminada en 1234 (cambió)' },
    ]);
  });

  it('escribe legibles los montos, fechas, códigos y vacíos', () => {
    const antes = { sueldo_base: 900000, activa: true, estado: 'ACTIVO' };
    const despues = {
      sueldo_base: 1000000,
      activa: false,
      estado: 'EN_PROCESO',
      vigencia_fin: '2026-12-31',
    };
    const datos = presentar({ tabla: 'remuneracion', antes, despues }).datos;
    expect(Object.fromEntries(datos.map(({ nombre, valor }) => [nombre, valor]))).toEqual({
      Activa: 'De Sí a No',
      Estado: 'De Activo a En proceso',
      'Sueldo base': 'De 900.000 a 1.000.000',
      'Vigente hasta': 'De sin dato a 31-12-2026',
    });
  });

  it('muestra el mes en palabras y lo que hizo el sistema', () => {
    expect(
      presentar({ tabla: 'nomina_periodo', accion: 'reabierta', sobre: '2026-11', idActor: null }),
    ).toMatchObject({ titulo: 'Nómina reabierta', sobre: 'Noviembre 2026', quien: 'Sistema' });
  });

  it('distingue un cambio de estado del resto de la ficha', () => {
    const persona = {
      tabla: 'persona',
      antes: { estado: 'ACTIVO' },
      despues: { estado: 'INACTIVO' },
    };
    expect(presentar(persona).titulo).toBe('Estado modificado');
    expect(presentar({ ...persona, despues: { email: 'a@ejemplo.test' } }).titulo).toBe(
      'Datos personales modificados',
    );
  });

  it('resiste usuarios y personas que ya no están y cambios nuevos', () => {
    expect(presentar({ idActor: 'x', sobre: null, tabla: 'otra' })).toMatchObject({
      titulo: 'Otro cambio',
      quien: 'Usuario que ya no está',
      sobre: 'Persona que ya no está',
    });
  });
});

describe('presentarHistorial', () => {
  it('junta todo del más nuevo al más antiguo, con tope', () => {
    const historial = {
      administracion: [cambioFicticio({ fecha: '2026-12-10T15:00:00+00:00' })],
      registro: [
        registroFicticio({ id: 'cambio-2', fecha: '2026-12-11T15:00:00Z' }),
        registroFicticio({ id: 'cambio-1', fecha: '2026-12-09T15:00:00Z' }),
      ],
    };
    const ids = (maximo: number) =>
      presentarHistorial(historial, [], [perfilFicticio()], maximo).map(({ id }) => id);
    expect(ids(10)).toEqual(['cambio-2', 'administracion-1', 'cambio-1']);
    expect(ids(2)).toEqual(['cambio-2', 'administracion-1']);
    expect(presentarHistorial(null, [], [], 10)).toEqual([]);
  });
});
