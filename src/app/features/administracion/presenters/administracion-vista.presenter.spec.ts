import { describe, expect, it } from 'vitest';

import {
  cambioFicticio,
  perfilFicticio,
  usuarioFicticio,
} from '../testing/administracion.fixtures';
import {
  avisoUsuarios,
  presentarCambios,
  presentarPerfiles,
  presentarUsuarios,
  textoIngreso,
  textoPantallas,
} from './administracion-vista.presenter';

const HOY = new Date(2026, 11, 24, 10, 0);
const local = (dia: number, hora: number) => new Date(2026, 11, dia, hora, 5).toISOString();

describe('administracion-vista.presenter', () => {
  it('el último ingreso se lee como hoy, ayer, fecha o nunca', () => {
    expect(textoIngreso(local(24, 9), HOY)).toBe('Hoy, 09:05');
    expect(textoIngreso(local(23, 17), HOY)).toBe('Ayer, 17:05');
    expect(textoIngreso(local(3, 9), HOY)).toBe('03-12-2026');
    expect(textoIngreso(null, HOY)).toBe('Nunca');
  });

  it('pone primero a quien no ha hecho su primer ingreso y al final a quien no tiene acceso', () => {
    const vistas = presentarUsuarios(
      [
        usuarioFicticio({ id: 'a', nombre: 'Ana', desactivado: true, debeCambiarPassword: true }),
        usuarioFicticio({ id: 'b', nombre: 'Berta' }),
        usuarioFicticio({ id: 'c', nombre: 'Carla', debeCambiarPassword: true }),
        usuarioFicticio({ id: 'd', nombre: 'Dora', ultimoAcceso: null }),
      ],
      [perfilFicticio()],
      'b',
      HOY,
    );
    expect(vistas.map(({ id, estado }) => [id, estado])).toEqual([
      ['c', 'pendiente'],
      ['d', 'pendiente'],
      ['b', 'activo'],
      ['a', 'sinAcceso'],
    ]);
    expect(vistas.filter(({ propio }) => propio).map(({ id }) => id)).toEqual(['b']);
    expect(avisoUsuarios(vistas)).toMatchObject({ titulo: '3 personas con acceso', cantidad: 2 });
  });

  it('usa el correo si la cuenta no tiene nombre', () => {
    const [vista] = presentarUsuarios([usuarioFicticio({ nombre: null })], [], null, HOY);
    expect(vista.nombre).toBe('persona.uno@empresa.test');
    expect(vista.perfil).toBe('Perfil no vigente');
  });

  it('cuenta quién usa cada perfil sin contar a quien no tiene acceso', () => {
    const usuarios = [usuarioFicticio(), usuarioFicticio({ id: 'u2', desactivado: true })];
    expect(presentarPerfiles([perfilFicticio()], usuarios)[0].usanTexto).toBe('1 persona');
    // Sin la lista de usuarios no se afirma que nadie lo usa.
    expect(presentarPerfiles([perfilFicticio()], null)[0]).toMatchObject({
      usan: null,
      usanTexto: '—',
    });
    expect([textoPantallas(0), textoPantallas(1), textoPantallas(2)]).toEqual([
      '—',
      '1 pantalla',
      '2 pantallas',
    ]);
  });

  describe('historial', () => {
    const usuarios = [usuarioFicticio(), usuarioFicticio({ id: 'u2', nombre: 'Persona Dos' })];
    const perfiles = [perfilFicticio(), perfilFicticio({ idPerfil: 2, nombre: 'Consulta' })];
    const presentar = (cambio: Parameters<typeof cambioFicticio>[0]) =>
      presentarCambios([cambioFicticio(cambio)], usuarios, perfiles)[0];

    it('dice qué se hizo, sobre quién y quién lo hizo', () => {
      expect(presentar({})).toMatchObject({
        titulo: 'Usuario creado',
        sobre: 'Persona Dos',
        quien: 'Persona Uno',
        estadoTexto: 'Hecho',
        datos: [{ nombre: 'Perfil', valor: 'Operador' }],
      });
    });

    it('muestra el cambio de perfil de un usuario', () => {
      const detalle = { cambia_nombre: true, id_perfil_antes: 1, id_perfil_despues: 2 };
      expect(presentar({ accion: 'usuario_editar', detalle }).datos).toEqual([
        { nombre: 'Nombre', valor: 'Corregido' },
        { nombre: 'Perfil', valor: 'De Operador a Consulta' },
      ]);
    });

    it('compara los permisos antes y después de cambiar un perfil', () => {
      const antes = { nombre: 'Operador', rol_base: 'operador_remuneraciones', activo: true };
      const despues = { ...antes, permisos: { nominas: { ver: true, editar: false } } };
      const cambio = presentar({
        accion: 'perfil_editar',
        idUsuario: null,
        idPerfil: 1,
        detalle: { antes, despues },
      });
      expect(cambio).toMatchObject({ titulo: 'Perfil modificado', sobre: 'Operador' });
      expect(cambio.datos).toEqual([{ nombre: 'Nóminas', valor: 'De Editar a Ver' }]);
    });

    it('distingue desactivar y activar un perfil', () => {
      const accion = 'perfil_editar';
      const [si, no] = [{ activo: true }, { activo: false }];
      expect(presentar({ accion, detalle: { antes: si, despues: no } }).titulo).toBe(
        'Perfil desactivado',
      );
      expect(presentar({ accion, detalle: { antes: no, despues: si } }).titulo).toBe(
        'Perfil activado',
      );
    });

    it('resiste personas que ya no están, acciones nuevas y resultados sin confirmar', () => {
      expect(
        presentar({ accion: 'otra', idActor: null, idUsuario: 'x', resultado: 'pendiente' }),
      ).toMatchObject({
        titulo: 'Otro cambio',
        quien: 'Administrador técnico',
        sobre: 'Usuario que ya no está',
        estado: 'incierto',
      });
      expect(presentar({ resultado: 'error' }).estadoTexto).toBe('No se completó');
    });
  });
});
