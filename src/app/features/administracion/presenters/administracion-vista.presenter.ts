import {
  ETIQUETAS_MODULO_PERMISO,
  MODULOS_PERMISO,
  normalizarPermisosFinos,
} from '../../../core/auth/erp-permisos-modulos.rules';
import type { ShellAviso } from '../../../layout/shell-page-context.service';
import { textoBusqueda } from '../../../shared/dominio/busqueda';
import { fechaLocalIso, formatearFecha, formatearFechaHora } from '../../../shared/dominio/fecha';
import type {
  AccesoModulo,
  CambioVista,
  DatoVista,
  EstadoCambio,
  EstadoUsuario,
  PerfilVista,
  UsuarioVista,
} from '../models/administracion-vista.model';
import type {
  CambioAdministracion,
  PerfilAcceso,
  RolBasePerfil,
  UsuarioErp,
} from '../models/administracion.model';
import { etiquetaRolBase, nombrePerfil } from '../rules/administracion.rules';
import { accesosPerfil, NIVELES_ACCESO } from '../rules/perfil-acceso.rules';

export const TEXTOS_ACCESO: Readonly<Record<AccesoModulo, string>> = {
  sin: 'Sin acceso',
  ver: 'Ver',
  editar: 'Editar',
};

export const TEXTOS_ESTADO_USUARIO: Readonly<Record<EstadoUsuario, string>> = {
  pendiente: 'Primer ingreso pendiente',
  activo: 'Activo',
  sinAcceso: 'Sin acceso',
};
const ORDEN_ESTADO: Readonly<Record<EstadoUsuario, number>> = {
  pendiente: 0,
  activo: 1,
  sinAcceso: 2,
};

/** Lo que agrega cada nivel, además de los permisos por pantalla. */
export const AYUDA_NIVEL: Readonly<Record<RolBasePerfil, string>> = {
  admin_sistema: 'Es el único que administra usuarios, perfiles y el formato de la liquidación.',
  admin_remuneraciones: 'También puede cerrar, reabrir y eliminar nóminas.',
  operador_remuneraciones: 'Prepara el mes, pero no cierra, reabre ni elimina nóminas.',
  consulta_remuneraciones: 'Revisa la información sin cambiarla.',
};

export function textoPersonas(cantidad: number): string {
  return cantidad === 1 ? '1 persona' : `${cantidad} personas`;
}

export function textoPantallas(cantidad: number): string {
  if (!cantidad) return '—';
  return cantidad === 1 ? '1 pantalla' : `${cantidad} pantallas`;
}

/** «Hoy, 09:05», «Ayer, 17:40» o la fecha. */
export function textoIngreso(instante: string | null, hoy: Date): string {
  if (!instante) return 'Nunca';
  const [fecha, hora] = formatearFechaHora(instante).split(' ');
  if (fecha === formatearFecha(hoy)) return `Hoy, ${hora}`;
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  return fecha === formatearFecha(ayer) ? `Ayer, ${hora}` : fecha;
}

function estadoUsuario(usuario: UsuarioErp): EstadoUsuario {
  if (usuario.desactivado) return 'sinAcceso';
  return usuario.debeCambiarPassword || !usuario.ultimoAcceso ? 'pendiente' : 'activo';
}

export function presentarUsuarios(
  usuarios: readonly UsuarioErp[],
  perfiles: readonly PerfilAcceso[],
  idPropio: string | null,
  hoy: Date,
): UsuarioVista[] {
  return usuarios
    .map((usuario): UsuarioVista => {
      const correo = usuario.email ?? '';
      const nombre = nombreUsuario(usuario);
      const estado = estadoUsuario(usuario);
      return {
        id: usuario.id,
        usuario,
        nombre,
        correo,
        perfil: nombrePerfil(perfiles, usuario.idPerfil),
        estado,
        estadoTexto: TEXTOS_ESTADO_USUARIO[estado],
        ordenEstado: ORDEN_ESTADO[estado],
        ultimoIngreso: usuario.ultimoAcceso ?? '',
        ultimoIngresoTexto: textoIngreso(usuario.ultimoAcceso, hoy),
        propio: usuario.id === idPropio,
        busqueda: textoBusqueda([nombre, correo]),
      };
    })
    .sort((a, b) => a.ordenEstado - b.ordenEstado || a.nombre.localeCompare(b.nombre, 'es'));
}

export function nombreUsuario(usuario: UsuarioErp): string {
  return usuario.nombre?.trim() || usuario.email || 'Sin nombre';
}

/** `usuarios` en `null`: no se pudieron cargar, así que no se dice que nadie lo usa. */
export function presentarPerfiles(
  perfiles: readonly PerfilAcceso[],
  usuarios: readonly UsuarioErp[] | null,
): PerfilVista[] {
  return perfiles.map((perfil) => {
    const accesos = Object.values(accesosPerfil(perfil.rolBase, perfil.permisos));
    const cuenta = (acceso: AccesoModulo) => accesos.filter((valor) => valor === acceso).length;
    const usan =
      usuarios?.filter((u) => !u.desactivado && u.idPerfil === perfil.idPerfil).length ?? null;
    return {
      id: perfil.idPerfil,
      perfil,
      nombre: perfil.nombre,
      descripcion: perfil.descripcion ?? '',
      usan,
      usanTexto: usan === null ? '—' : textoPersonas(usan),
      editar: cuenta('editar'),
      ver: cuenta('ver'),
      sin: cuenta('sin'),
    };
  });
}

const TITULOS_CAMBIO: Readonly<Record<string, string>> = {
  usuario_crear: 'Usuario creado',
  usuario_editar: 'Usuario modificado',
  usuario_desactivar: 'Acceso quitado',
  usuario_reactivar: 'Acceso devuelto',
  usuario_enviar_recuperacion: 'Enlace de contraseña enviado',
  usuario_cambiar_password_inicial: 'Contraseña temporal reemplazada',
  perfil_crear: 'Perfil creado',
  perfil_editar: 'Perfil modificado',
};
const ESTADOS_CAMBIO: Readonly<Record<string, [EstadoCambio, string]>> = {
  ok: ['listo', 'Hecho'],
  error: ['fallido', 'No se completó'],
};

function registro(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};
}

function numero(valor: unknown): number | null {
  return valor === null || valor === undefined || valor === '' ? null : Number(valor);
}

function nivelDe(valor: unknown): RolBasePerfil {
  return NIVELES_ACCESO.find((nivel) => nivel === valor) ?? 'consulta_remuneraciones';
}

/** Qué cambió del perfil: de «Ver» a «Editar», por ejemplo. */
function diferenciasPerfil(detalle: Record<string, unknown>): DatoVista[] {
  const antes = registro(detalle['antes']);
  const despues = registro(detalle['despues']);
  if (!Object.keys(antes).length) {
    return [{ nombre: 'Nivel de acceso', valor: etiquetaRolBase(nivelDe(despues['rol_base'])) }];
  }
  const accesos = (datos: Record<string, unknown>) =>
    accesosPerfil(nivelDe(datos['rol_base']), normalizarPermisosFinos(datos['permisos']));
  const [a, d] = [accesos(antes), accesos(despues)];
  const pares: [string, string, string][] = [
    ['Nombre', String(antes['nombre'] ?? ''), String(despues['nombre'] ?? '')],
    [
      'Nivel de acceso',
      etiquetaRolBase(nivelDe(antes['rol_base'])),
      etiquetaRolBase(nivelDe(despues['rol_base'])),
    ],
    ['Se puede asignar', antes['activo'] ? 'Sí' : 'No', despues['activo'] ? 'Sí' : 'No'],
    ...MODULOS_PERMISO.map((modulo): [string, string, string] => [
      ETIQUETAS_MODULO_PERMISO[modulo],
      TEXTOS_ACCESO[a[modulo]],
      TEXTOS_ACCESO[d[modulo]],
    ]),
  ];
  const cambios = pares.filter(([, previo, nuevo]) => previo !== nuevo);
  return cambios.length
    ? cambios.map(([nombre, previo, nuevo]) => ({ nombre, valor: `De ${previo} a ${nuevo}` }))
    : [{ nombre: 'Cambio', valor: 'Descripción' }];
}

function tituloCambio(accion: string, detalle: Record<string, unknown>): string {
  if (accion === 'perfil_editar') {
    const antes = registro(detalle['antes'])['activo'];
    const despues = registro(detalle['despues'])['activo'];
    if (antes !== despues) return despues ? 'Perfil activado' : 'Perfil desactivado';
  }
  return TITULOS_CAMBIO[accion] ?? 'Otro cambio';
}

/** El registro guarda solo ids: los nombres salen de los usuarios y perfiles de hoy. */
export function presentarCambios(
  cambios: readonly CambioAdministracion[],
  usuarios: readonly UsuarioErp[],
  perfiles: readonly PerfilAcceso[],
): CambioVista[] {
  const persona = (id: string | null, sinId: string) => {
    if (!id) return sinId;
    const usuario = usuarios.find((u) => u.id === id);
    return usuario ? nombreUsuario(usuario) : 'Usuario que ya no está';
  };
  return cambios.map((cambio) => {
    const { accion, detalle } = cambio;
    const dePerfil = accion.startsWith('perfil_');
    const titulo = tituloCambio(accion, detalle);
    const sobre = dePerfil
      ? nombrePerfil(perfiles, cambio.idPerfil)
      : persona(cambio.idUsuario, 'Sin identificar');
    const quien = persona(cambio.idActor, 'Administrador técnico');
    const [estado, estadoTexto] = ESTADOS_CAMBIO[cambio.resultado] ?? ['incierto', 'Sin confirmar'];
    const datos = dePerfil ? diferenciasPerfil(detalle) : datosUsuario(accion, detalle, perfiles);
    return {
      id: `administracion-${cambio.id}`,
      dia: fechaLocalIso(new Date(cambio.fecha)),
      fecha: cambio.fecha,
      fechaTexto: formatearFechaHora(cambio.fecha),
      titulo,
      sobre,
      pantalla: 'Administrador',
      quien,
      estado,
      estadoTexto,
      datos,
      busqueda: textoBusqueda([titulo, sobre]),
    };
  });
}

function datosUsuario(
  accion: string,
  detalle: Record<string, unknown>,
  perfiles: readonly PerfilAcceso[],
): DatoVista[] {
  const perfil = (campo: string) => nombrePerfil(perfiles, numero(detalle[campo]));
  if (accion === 'usuario_crear') return [{ nombre: 'Perfil', valor: perfil('id_perfil') }];
  if (accion !== 'usuario_editar') return [];
  return [
    ...(detalle['cambia_nombre'] ? [{ nombre: 'Nombre', valor: 'Corregido' }] : []),
    ...('id_perfil_despues' in detalle
      ? [
          {
            nombre: 'Perfil',
            valor: `De ${perfil('id_perfil_antes')} a ${perfil('id_perfil_despues')}`,
          },
        ]
      : []),
  ];
}

export function avisoUsuarios(usuarios: readonly UsuarioVista[]): ShellAviso {
  const pendientes = usuarios.filter(({ estado }) => estado === 'pendiente').length;
  return {
    contexto: 'Usuarios',
    titulo: `${textoPersonas(usuarios.filter(({ estado }) => estado !== 'sinAcceso').length)} con acceso`,
    detalle: pendientes
      ? `${textoPersonas(pendientes)} sin hacer su primer ingreso`
      : 'Todas han entrado',
    cantidad: pendientes,
  };
}
