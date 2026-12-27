import { normalizarPermisosFinos } from '../../../core/auth/erp-permisos-modulos.rules';
import type { Database, Tables } from '../../../core/models/database.types';
import type {
  CambioAdministracion,
  CambioRegistro,
  ConfigDocumentoLiquidacion,
  GuardarPerfilAccesoInput,
  PerfilAcceso,
  RolBasePerfil,
} from '../models/administracion.model';
import type { ParametrosLiquidacionEjemplo } from '../../../shared/components/documento-liquidacion-sheet/liquidacion-ejemplo.rules';

export type PerfilAccesoRow = Tables<'perfil_acceso'>;
export type ConfigDocumentoRow = Tables<'empresa_config_documento'>;

const ROLES_BASE: readonly RolBasePerfil[] = [
  'admin_sistema',
  'admin_remuneraciones',
  'operador_remuneraciones',
  'consulta_remuneraciones',
];

export function mapRowToPerfilAcceso(row: PerfilAccesoRow): PerfilAcceso {
  const rolBase = ROLES_BASE.includes(row.rol_base as RolBasePerfil)
    ? (row.rol_base as RolBasePerfil)
    : 'consulta_remuneraciones';
  return {
    idPerfil: row.id_perfil,
    idEmpresa: row.id_empresa,
    nombre: row.nombre,
    descripcion: row.descripcion ?? null,
    rolBase,
    permisos: normalizarPermisosFinos(row.permisos),
    activo: row.activo,
    fechaCreacion: row.fecha_creacion,
  };
}

export function mapGuardarPerfilToRpc(input: GuardarPerfilAccesoInput): Record<string, unknown> {
  return {
    p_id_perfil: input.idPerfil ?? null,
    p_nombre: input.nombre ?? null,
    // `undefined` conserva la descripción; vacía, la borra.
    p_descripcion: input.descripcion === undefined ? null : (input.descripcion ?? ''),
    p_rol_base: input.rolBase ?? null,
    p_permisos: input.permisos ?? null,
    p_activo: input.activo ?? null,
  };
}

export function mapRowToConfigDocumento(row: ConfigDocumentoRow): ConfigDocumentoLiquidacion {
  return {
    logoUrl: row.logo_url ?? null,
    mostrarRut: row.mostrar_rut,
    mostrarDireccion: row.mostrar_direccion,
    mostrarRepresentante: row.mostrar_representante,
    textoPie: row.texto_pie ?? null,
    nombreFirmaEmpleador: row.nombre_firma_empleador ?? null,
  };
}

export type CambioAdministracionRow = Omit<Tables<'auditoria_administracion'>, 'id_empresa'>;

export function mapRowToCambio(row: CambioAdministracionRow): CambioAdministracion {
  return {
    id: row.id_auditoria,
    fecha: row.fecha,
    accion: row.accion,
    idActor: row.id_actor,
    idUsuario: row.id_usuario_objetivo,
    idPerfil: row.id_perfil,
    detalle: registroJson(row.detalle) ?? {},
    resultado: row.resultado,
  };
}

type RegistroRow = Database['public']['Functions']['historial_cambios']['Returns'][number];

export function mapRowToRegistro(row: RegistroRow): CambioRegistro {
  return {
    id: row.id,
    fecha: row.fecha,
    idActor: row.id_actor,
    pantalla: row.pantalla,
    tabla: row.tabla,
    accion: row.accion,
    sobre: row.sobre,
    antes: registroJson(row.antes) ?? {},
    despues: registroJson(row.despues) ?? {},
  };
}

type RegistroJson = Record<string, unknown>;

function registroJson(valor: unknown): RegistroJson | null {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as RegistroJson)
    : null;
}

/**
 * Respuesta de `portafolio_parametros_publicos` → indicadores del ejemplo. Devuelve null si falta
 * algún dato: un ejemplo a medias mostraría montos equivocados.
 */
export function mapParametrosEjemplo(respuesta: unknown): ParametrosLiquidacionEjemplo | null {
  const raiz = registroJson(respuesta);
  const periodos = raiz?.['periodos'];
  const ultimo = registroJson(Array.isArray(periodos) ? periodos[0] : null);
  const afp = registroJson(raiz?.['afp']);
  if (!ultimo || !afp) return null;

  const periodo = ultimo['periodo'];
  const afpNombre = afp['nombre'];
  if (typeof periodo !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return null;
  if (typeof afpNombre !== 'string' || !afpNombre.trim()) return null;

  const numeros = {
    uf: ultimo['uf'],
    utm: ultimo['utm'],
    sueldoMinimo: ultimo['sueldo_minimo'],
    topeAfpUf: ultimo['tope_afp_uf'],
    topeCesantiaUf: ultimo['tope_cesantia_uf'],
    saludPorcentaje: ultimo['salud_obligatoria'],
    afcTrabajadorPorcentaje: ultimo['afc_trabajador_indefinido'],
    tasa: afp['tasa_obligatoria'],
    comision: afp['comision'],
  };
  const validos = Object.values(numeros).every((n) => typeof n === 'number' && n > 0);
  if (!validos) return null;

  const { tasa, comision, ...resto } = numeros as Record<keyof typeof numeros, number>;
  return {
    periodo,
    ...resto,
    afpNombre: afpNombre.trim(),
    afpPorcentaje: Number((tasa + comision).toFixed(2)),
  };
}
