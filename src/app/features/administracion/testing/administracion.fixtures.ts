import type {
  CambioAdministracion,
  PerfilAcceso,
  UsuarioErp,
} from '../models/administracion.model';

/** Datos inventados: ninguna persona ni correo real. */
export function usuarioFicticio(cambios: Partial<UsuarioErp> = {}): UsuarioErp {
  return {
    id: 'u1',
    email: 'persona.uno@empresa.test',
    nombre: 'Persona Uno',
    rol: null,
    idPerfil: 1,
    desactivado: false,
    debeCambiarPassword: false,
    ultimoAcceso: '2026-12-01T15:00:00Z',
    creadoEn: '2026-01-02T12:00:00Z',
    ...cambios,
  };
}

export function perfilFicticio(cambios: Partial<PerfilAcceso> = {}): PerfilAcceso {
  return {
    idPerfil: 1,
    nombre: 'Operador',
    descripcion: 'Operación diaria.',
    rolBase: 'operador_remuneraciones',
    permisos: {},
    activo: true,
    ...cambios,
  } as PerfilAcceso;
}

export function cambioFicticio(cambios: Partial<CambioAdministracion> = {}): CambioAdministracion {
  return {
    id: 1,
    fecha: '2026-12-10T15:00:00Z',
    accion: 'usuario_crear',
    idActor: 'u1',
    idUsuario: 'u2',
    idPerfil: null,
    detalle: { id_perfil: 1 },
    resultado: 'ok',
    ...cambios,
  };
}
