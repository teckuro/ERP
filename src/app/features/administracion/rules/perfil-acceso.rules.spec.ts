import { describe, expect, it } from 'vitest';

import { perfilFicticio } from '../testing/administracion.fixtures';
import {
  accesosPerfil,
  ajustesDesdeAccesos,
  datosDePerfil,
  esAccesoCompleto,
  formularioPerfil,
  validarPerfil,
} from './perfil-acceso.rules';

describe('perfil-acceso.rules', () => {
  it('aplica los ajustes del perfil sobre los permisos de su nivel', () => {
    const accesos = accesosPerfil('consulta_remuneraciones', {
      empleados: { ver: true, editar: true },
      nominas: { ver: false, editar: false },
    });
    expect(accesos.empleados).toBe('editar');
    expect(accesos.nominas).toBe('sin');
    expect(accesos.movimientos).toBe('ver');
  });

  it('reportes nunca se muestra como editable', () => {
    expect(accesosPerfil('admin_remuneraciones').reportes).toBe('ver');
  });

  it('guarda solo lo que se aparta del nivel', () => {
    const accesos = accesosPerfil('consulta_remuneraciones');
    expect(ajustesDesdeAccesos('consulta_remuneraciones', accesos)).toEqual({});
    expect(
      ajustesDesdeAccesos('consulta_remuneraciones', { ...accesos, conceptos: 'editar' }),
    ).toEqual({ conceptos: { ver: true, editar: true } });
  });

  it('nunca guarda un ajuste sobre Administrador: eso lo da el nivel', () => {
    const accesos = accesosPerfil('consulta_remuneraciones');
    expect(
      ajustesDesdeAccesos('consulta_remuneraciones', { ...accesos, administracion: 'editar' }),
    ).toEqual({});
  });

  it('el acceso completo es del administrador del sistema sin límites', () => {
    const completo = perfilFicticio({ rolBase: 'admin_sistema' });
    expect(esAccesoCompleto(formularioPerfil(completo))).toBe(true);
    const limitado = { ...completo, permisos: { nominas: { ver: true, editar: false } } };
    expect(esAccesoCompleto(formularioPerfil(limitado))).toBe(false);
    expect(esAccesoCompleto(formularioPerfil(perfilFicticio()))).toBe(false);
  });

  it('un perfil nuevo parte con el menor nivel de acceso', () => {
    expect(formularioPerfil(null).rolBase).toBe('consulta_remuneraciones');
  });

  it('prepara lo que se guarda sin espacios sobrantes', () => {
    const formulario = { ...formularioPerfil(null), nombre: ' Auditoría ', descripcion: ' ' };
    expect(datosDePerfil(formulario, null)).toEqual({
      idPerfil: null,
      nombre: 'Auditoría',
      descripcion: null,
      rolBase: 'consulta_remuneraciones',
      permisos: {},
    });
  });

  it('avisa nombre repetido, descripción larga y perfil sin ninguna pantalla', () => {
    const formulario = formularioPerfil(null);
    const nada = Object.fromEntries(
      Object.keys(formulario.accesos).map((modulo) => [modulo, 'sin']),
    ) as typeof formulario.accesos;
    const errores = validarPerfil(
      { ...formulario, nombre: 'operador', descripcion: 'a'.repeat(201), accesos: nada },
      [perfilFicticio()],
      null,
    );
    expect(Object.keys(errores).sort()).toEqual(['accesos', 'descripcion', 'nombre']);
    // El mismo perfil puede conservar su nombre.
    expect(validarPerfil({ ...formulario, nombre: 'Operador' }, [perfilFicticio()], 1)).toEqual({});
  });
});
