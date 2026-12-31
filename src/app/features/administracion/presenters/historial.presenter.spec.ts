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
        { nombre: 'Número de cuenta', valor: 'De ···0785 a ···3391' },
      ],
    });
  });

  it('avisa que la cuenta cambió aunque termine igual', () => {
    const igual = { numero_cuenta: '···1234' };
    expect(presentar({ antes: igual, despues: igual }).datos).toEqual([
      { nombre: 'Número de cuenta', valor: '···1234 (cambió)' },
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

  it('nombra los parámetros oficiales, el mes y la carga automática', () => {
    const oficial = { pantalla: 'Parámetros', idActor: null };
    expect(
      presentar({
        ...oficial,
        tabla: 'afp_vigencia',
        sobre: 'Cuprum · 2026-12',
        antes: { comision: 1.44 },
        despues: { comision: 1.5 },
      }),
    ).toMatchObject({
      titulo: 'Tasa de AFP modificada',
      sobre: 'Cuprum · Diciembre 2026',
      quien: 'Sistema',
      datos: [{ nombre: 'Comisión', valor: 'De 1,44 a 1,5' }],
    });
    expect(
      presentar({
        tabla: 'parametros_generales',
        accion: 'crear',
        sobre: '2027-01',
        antes: {},
        despues: {},
      }),
    ).toMatchObject({
      titulo: 'Valores oficiales del mes cargados',
      sobre: 'Enero 2027',
      quien: 'Persona Uno',
      datos: [],
    });
    expect(
      presentar({ ...oficial, tabla: 'afc_parametro', sobre: 'CASA_PARTICULAR · 2026-12' }).sobre,
    ).toBe('Casa particular · Diciembre 2026');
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

  it('nombra las plantillas de contrato y su ajuste', () => {
    expect(
      presentar({ tabla: 'contrato_plantilla', accion: 'editar', sobre: 'OBRA_SERVICIO' }),
    ).toMatchObject({ titulo: 'Plantilla de contrato modificada', sobre: 'Obra o faena' });
    expect(presentar({ tabla: 'contrato_ajuste', accion: 'crear', sobre: null }).sobre).toBe(
      'Contratos de trabajo',
    );
  });

  it('dice qué cambió en cada cláusula de una plantilla', () => {
    const una = { clave: 'a', titulo: 'Jornada', cuando: 'siempre' };
    const otra = { clave: 'b', titulo: 'Zona', texto: 'En [Zona].', cuando: 'dato' };
    const vista = presentar({
      tabla: 'contrato_plantilla',
      sobre: 'INDEFINIDO',
      antes: { version: 1, clausulas: [{ ...una, texto: 'Son 42 horas.' }, otra] },
      despues: { version: 2, clausulas: [{ ...una, texto: 'Son 40 horas.' }] },
    });
    expect(vista.titulo).toBe('Plantilla de contrato modificada');
    expect(vista.datos).toEqual([
      { nombre: 'Versión', valor: 'De 1 a 2' },
      { nombre: 'Cláusulas', valor: 'Quitada: Zona. Cambiada: Jornada' },
    ]);
    expect(vista.clausulas?.[0].detalles[0]).toMatchObject({
      campo: 'Texto',
      antes: ['Son ', '42', ' horas.'],
      ahora: ['Son ', '40', ' horas.'],
    });
    expect(vista.clausulas?.[1].detalles[0]).toMatchObject({ sinAhora: 'Se quitó' });
    expect(vista.busqueda).toContain('zona');
  });

  it('una revisión no dice que cambió el texto, y lo anterior a CON-05 se sigue leyendo', () => {
    const plantilla = { tabla: 'contrato_plantilla', sobre: 'INDEFINIDO', antes: {} };
    expect(presentar({ ...plantilla, despues: { revisada_por: 'Persona Dos' } }).titulo).toBe(
      'Plantilla de contrato revisada',
    );
    const viejo = { clausulas: 'Con detalle' };
    const vista = presentar({ ...plantilla, antes: viejo, despues: viejo });
    expect(vista.clausulas).toBeUndefined();
    expect(vista.datos).toEqual([{ nombre: 'Cláusulas', valor: 'Con detalle (cambió)' }]);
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
    expect(ids(10)).toEqual(['cambio-2', 'admin-1', 'cambio-1']);
    expect(ids(2)).toEqual(['cambio-2', 'admin-1']);
    expect(presentarHistorial(null, [], [], 10)).toEqual([]);
  });
});
