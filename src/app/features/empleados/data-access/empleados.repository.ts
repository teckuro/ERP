import { Injectable, inject } from '@angular/core';

import { Tables, TablesUpdate } from '../../../core/models/database.types';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { injectSupabase } from '../../../core/services/supabase.service';
import { FILAS_POR_PAGINA, leerPorBloques, leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import { ESTADO_CIVIL_OPTIONS } from '../catalogs/estado-civil.options';
import { TIPO_GRATIFICACION_OPTIONS } from '../catalogs/tipo-gratificacion.options';
import { TIPO_REGIMEN_OPTIONS } from '../catalogs/prevision.options';
import { SEXO_OPTIONS } from '../catalogs/sexo.options';
import { EmpleadoFormCatalogos } from '../models/empleado-catalogos.model';
import {
  EmpleadoEstado,
  EstadoFueraDeNomina,
  EmpleadoFichaDetalle,
  EmpleadoHistorialCambio,
  EmpleadoListado,
  NominaDePersona,
} from '../models/empleado-listado.model';
import type { RelacionLaboral } from '../models/empleado.model';
import { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import type { PerfilLaboralPersona } from '../models/empleado-perfil-laboral-rpc.model';
import { snapshotValidacionDesdePayload } from '../rules/empleado-diagnostico.rules';
import {
  mapPerfilLaboralRpcRow,
  type PerfilLaboralRpcRow,
} from '../rules/empleado-perfil-laboral.rules';
import {
  EntidadPrevisionalIpsCatalogRow,
  ExCajaPrevisionalCatalogRow,
  FormaPagoApvCatalogRow,
  InstitucionApvCatalogRow,
  mapCatalog,
  mapDepartamentosCatalog,
  mapMonedaCatalog,
  mapRegimenExCajaCatalog,
  mapSaludCatalog,
  mapTipoContratoCatalog,
  pickLatestTramosCarga,
  RegimenExCajaCatalogRow,
  RegimenPrevisionalCatalogRow,
  TipoContratoCatalogRow,
  TipoJornadaCatalogRow,
  TipoTrabajadorCatalogRow,
} from '../mappers/empleado-catalogos.mapper';
import {
  formatDate,
  mapEmpleadoEstadoToEstadoFicha,
  mapEmpleadoEstadoToPersonaEstado,
  mapPersonaEstadoToEmpleadoEstado,
  mapPersonaFactorToEmpleado,
} from '../mappers/empleado-listado.mapper';
import type { CatalogosFichaPayload } from '../mappers/empleado-ficha-payload.mapper';
import {
  buildApvInsert,
  buildContratoCentroCostoInsert,
  buildContratoInsert,
  buildCuenta2AfpInsert,
  buildCuentaBancariaInsert,
  buildPersonaActivacionUpdate,
  buildPersonaBasicaInsert,
  buildPersonaBorradorAvanzadoInsert,
  buildPersonaInsert,
  buildPrevisionInsert,
  buildRemuneracionInsert,
  buildSaludTrabajadorInsert,
  buildSemanaCorridaInsert,
  buildZonaExtremaInsert,
} from '../mappers/empleado-write.mapper';
import { detalleHistorialAnexo } from '../utils/contrato-anexo.presenter';
import { detalleHistorialContrato } from '../utils/contrato-documento.presenter';
import { detalleHistorialDocumento } from '../utils/documentos-ficha.presenter';
import { formatRutParts, parseRut, RutParts } from '../utils/empleado-rut';
import {
  buildForeignKeyError,
  buildRepositoryError,
  EmpleadoReferenciaInvalidaError,
  EmpleadoRutDuplicadoError,
  isUniqueConstraintError,
} from '../utils/empleados-repository-errors';
import {
  buildPersonaMetaBorradorUpdate,
  puedePersistirPrevisionBorrador,
} from '../utils/empleado-borrador.rules';
import { assertPayloadIdentificacionValida } from '../utils/empleado-payload-guard.rules';
import {
  EmpleadoAptitudInvalidaError,
  evaluarCompletitudYAptitudEmpleado,
} from '../utils/empleado-completitud.rules';
import { formatearFechaHora } from '../../../shared/dominio/fecha';

/** Palabras de nombres de columna que se muestran con tilde en el historial de la ficha. */
const TILDES_CAMPO_HISTORIAL: Readonly<Record<string, string>> = {
  codigo: 'código',
  dias: 'días',
  distribucion: 'distribución',
  gratificacion: 'gratificación',
  regimen: 'régimen',
  prevision: 'previsión',
  remuneracion: 'remuneración',
  colacion: 'colación',
  numero: 'número',
  telefono: 'teléfono',
  direccion: 'dirección',
  institucion: 'institución',
  deposito: 'depósito',
  pais: 'país',
  termino: 'término',
  exclusion: 'exclusión',
  observacion: 'observación',
  razon: 'razón',
  comuna: 'comuna',
  periodo: 'período',
  asignacion: 'asignación',
  cesantia: 'cesantía',
  categoria: 'categoría',
  justificacion: 'justificación',
  ubicacion: 'ubicación',
  region: 'región',
  limite: 'límite',
  maximo: 'máximo',
  minimo: 'mínimo',
};

type PersonaFactorRow = Tables<'vw_persona_factores'>;
type PersonaRow = Tables<'persona'>;
type ContratoRow = Tables<'contrato'>;
type RemuneracionRow = Tables<'remuneracion'>;
type PrevisionRow = Tables<'prevision'>;
type SaludTrabajadorRow = Tables<'salud_trabajador'>;
type CuentaBancariaRow = Tables<'cuenta_bancaria'>;
type CuentaFicha = Pick<
  CuentaBancariaRow,
  'id_banco' | 'id_tipo_cuenta_bancaria' | 'numero_cuenta'
>;
type SemanaCorridaRow = Tables<'semana_corrida'>;
type ZonaExtremaRow = Tables<'zona_extrema'>;
type ApvRow = Tables<'apv'>;
type Cuenta2AfpRow = Tables<'cuenta2_afp'>;
type CentroCostoRow = Tables<'centro_costo'>;
type EmpleadoHistorialRow = Tables<'empleado_historial'>;

interface CondicionTrabajadorPersistida {
  codigo: string;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
  respaldoRegistrado: boolean;
  observacion: string | null;
}

interface CentroCostoLookupRow {
  id_contrato: number;
  centro_costo: Pick<CentroCostoRow, 'nombre'> | null;
}

interface DepartamentoEmpresaLookupRow {
  id_contrato: number;
  departamento_empresa: { nombre: string | null } | null;
}

interface CondicionTrabajadorRow {
  codigo: string | null;
  vigencia_inicio: string | null;
  vigencia_fin: string | null;
  respaldo_registrado: boolean | null;
  observacion: string | null;
}

/** Filas con que se arma una ficha (último registro de cada bloque del contrato). */
/** Equivalentes de `estado_numero` para la regla de completitud. No son números de cuenta. */
const NUMERO_SEGUN_ESTADO: Readonly<Record<string, string>> = {
  registrado: '0',
  borrador: 'DRAFT-',
};

type TablaPorPersona = 'persona' | 'contrato';
type TablaPorContrato =
  | 'remuneracion'
  | 'prevision'
  | 'salud_trabajador'
  | 'contrato_centro_costo'
  | 'semana_corrida'
  | 'zona_extrema'
  | 'apv'
  | 'cuenta2_afp';

const TAMANO_BLOQUE_IDS = 150;

function enBloques<T>(valores: readonly T[], tamano: number): T[][] {
  const bloques: T[][] = [];
  for (let i = 0; i < valores.length; i += tamano) {
    bloques.push(valores.slice(i, i + tamano));
  }
  return bloques;
}

interface OpcionesLecturaFicha {
  sinDefaultsLecturaBorrador?: boolean;
  /** Tampoco copia la fecha de ingreso como fecha de contrato. */
  soloGuardado?: boolean;
}

type FilaCentroCosto = { id_centro_costo: number | null; porcentaje?: number | null };

interface FilasFichaEmpleado {
  persona: PersonaRow;
  contrato: ContratoRow | null;
  cuentaBancaria: CuentaFicha | null;
  remuneracion: RemuneracionRow | null;
  prevision: PrevisionRow | null;
  salud: SaludTrabajadorRow | null;
  centroCosto: FilaCentroCosto | null;
  semanaCorrida: SemanaCorridaRow | null;
  zonaExtrema: ZonaExtremaRow | null;
  apv: ApvRow | null;
  cuenta2: Cuenta2AfpRow | null;
  condiciones: CondicionTrabajadorPersistida[];
}

/** `nomina_insumo_trabajador.datos` (ver migración NOM-INSUMOS-01). */
interface InsumoFichaCongelado {
  resumen: PersonaFactorRow | null;
  departamento: string | null;
  persona: PersonaRow | null;
  contrato: ContratoRow | null;
  /** Solo en insumos congelados antes de SEC-12; el cálculo no la usa. */
  cuenta_bancaria?: CuentaBancariaRow | null;
  remuneracion: RemuneracionRow | null;
  prevision: PrevisionRow | null;
  salud_trabajador: SaludTrabajadorRow | null;
  contrato_centro_costo: FilaCentroCosto | null;
  semana_corrida: SemanaCorridaRow | null;
  zona_extrema: ZonaExtremaRow | null;
  apv: ApvRow | null;
  cuenta2_afp: Cuenta2AfpRow | null;
  condiciones: CondicionTrabajadorRow[] | null;
}

function mapCondicionesPersistidas(rows: CondicionTrabajadorRow[]): CondicionTrabajadorPersistida[] {
  return rows
    .map((row) => ({
      codigo: row.codigo ?? '',
      vigenciaInicio: row.vigencia_inicio,
      vigenciaFin: row.vigencia_fin,
      respaldoRegistrado: row.respaldo_registrado === true,
      observacion: row.observacion,
    }))
    .filter((row) => row.codigo.length > 0);
}

export { EmpleadoReferenciaInvalidaError, EmpleadoRutDuplicadoError };

@Injectable({
  providedIn: 'root',
})
export class EmpleadosRepository {
  private readonly supabase = injectSupabase();
  private readonly empresaActiva = inject(EmpresaActivaService);

  async obtenerCatalogosFormulario(): Promise<EmpleadoFormCatalogos> {
    const [
      comunasResult,
      paisesResult,
      centrosCostoResult,
      sucursalesResult,
      departamentosResult,
      tiposTrabajadorResult,
      tiposJornadaResult,
      tiposContratoResult,
      regimenesResult,
      entidadesIpsResult,
      exCajasResult,
      regimenesExCajaResult,
      afpsResult,
      saludResult,
      monedasResult,
      tramosCargaResult,
      institucionesApvResult,
      formasPagoApvResult,
      bancosResult,
      tiposCuentaResult,
    ] = await Promise.all([
      this.supabase
        .from('comuna')
        .select('id_comuna,nombre')
        .eq('activo', true)
        .order('nombre', { ascending: true }),
      this.supabase
        .from('pais')
        .select('id_pais,nombre')
        .eq('activo', true)
        .order('nombre', { ascending: true }),
      this.supabase
        .from('centro_costo')
        .select('id_centro_costo,nombre')
        .order('nombre', { ascending: true }),
      this.supabase
        .from('sucursal')
        .select('id_sucursal,nombre')
        .order('nombre', { ascending: true }),
      this.supabase
        .from('departamento_empresa')
        .select('id_departamento_empresa,nombre,id_sucursal')
        .order('nombre', { ascending: true }),
      this.supabase
        .from('tipo_trabajador')
        .select('id_tipo_trabajador,nombre')
        .order('nombre', { ascending: true }),
      this.supabase
        .from('tipo_jornada')
        .select('id_tipo_jornada,nombre')
        .order('nombre', { ascending: true }),
      this.supabase
        .from('afc_parametro')
        .select('codigo_tipo_contrato')
        .order('codigo_tipo_contrato', { ascending: true }),
      this.supabase
        .from('regimen_previsional')
        .select('id_regimen,nombre')
        .order('id_regimen', { ascending: true }),
      this.supabase
        .from('entidad_previsional_ips')
        .select('id_entidad_previsional_ips,nombre')
        .eq('vigente', true)
        .order('nombre', { ascending: true }),
      this.supabase
        .from('ex_caja_previsional')
        .select('id_ex_caja_previsional,nombre')
        .eq('vigente', true)
        .order('nombre', { ascending: true }),
      this.supabase
        .from('regimen_ex_caja')
        .select('id_regimen_ex_caja,nombre,id_ex_caja_previsional,tasa_cotizacion_referencia')
        .eq('vigente', true)
        .order('nombre', { ascending: true }),
      this.supabase.from('afp').select('id_afp,nombre').order('nombre', { ascending: true }),
      this.supabase
        .from('salud')
        .select('id_salud,nombre,tipo')
        .order('nombre', { ascending: true }),
      this.supabase.from('moneda').select('id_moneda,nombre,codigo').order('nombre', { ascending: true }),
      this.supabase
        .from('tramo_carga')
        .select('id_tramo,periodo,desde,hasta,valor,tramo')
        .order('periodo', { ascending: false })
        .order('desde', { ascending: true, nullsFirst: true }),
      this.supabase
        .from('institucion_apv')
        .select('id_institucion_apv,nombre')
        .eq('vigente', true)
        .neq('codigo', '000')
        .order('nombre', { ascending: true }),
      this.supabase
        .from('forma_pago_apv')
        .select('id_forma_pago_apv,nombre')
        .eq('vigente', true)
        .order('nombre', { ascending: true }),
      this.supabase.from('banco').select('id_banco,nombre').order('nombre', { ascending: true }),
      this.supabase
        .from('tipo_cuenta_bancaria')
        .select('id_tipo_cuenta_bancaria,nombre')
        .order('nombre', { ascending: true }),
    ]);

    if (comunasResult.error) {
      throw buildRepositoryError('No fue posible cargar las comunas.', comunasResult.error.message);
    }
    if (paisesResult.error) {
      throw buildRepositoryError('No fue posible cargar los países.', paisesResult.error.message);
    }

    if (centrosCostoResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los centros de costo.',
        centrosCostoResult.error.message,
      );
    }
    if (sucursalesResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar las sucursales.',
        sucursalesResult.error.message,
      );
    }
    if (departamentosResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los departamentos.',
        departamentosResult.error.message,
      );
    }

    if (tiposTrabajadorResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los tipos de trabajador.',
        tiposTrabajadorResult.error.message,
      );
    }

    if (tiposJornadaResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los tipos de jornada.',
        tiposJornadaResult.error.message,
      );
    }

    if (tiposContratoResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los tipos de contrato.',
        tiposContratoResult.error.message,
      );
    }

    if (regimenesResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los regímenes previsionales.',
        regimenesResult.error.message,
      );
    }

    if (entidadesIpsResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar las entidades previsionales IPS.',
        entidadesIpsResult.error.message,
      );
    }

    if (exCajasResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar las ex cajas previsionales.',
        exCajasResult.error.message,
      );
    }

    if (regimenesExCajaResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los regímenes Ex-Caja.',
        regimenesExCajaResult.error.message,
      );
    }

    if (afpsResult.error) {
      throw buildRepositoryError('No fue posible cargar las AFP.', afpsResult.error.message);
    }

    if (saludResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar las instituciones de salud.',
        saludResult.error.message,
      );
    }

    if (monedasResult.error) {
      throw buildRepositoryError('No fue posible cargar las monedas.', monedasResult.error.message);
    }
    if (tramosCargaResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los tramos de carga.',
        tramosCargaResult.error.message,
      );
    }

    if (institucionesApvResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar las instituciones APVI.',
        institucionesApvResult.error.message,
      );
    }

    if (formasPagoApvResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar las formas de pago APVI.',
        formasPagoApvResult.error.message,
      );
    }

    if (bancosResult.error) {
      throw buildRepositoryError('No fue posible cargar los bancos.', bancosResult.error.message);
    }

    if (tiposCuentaResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los tipos de cuenta bancaria.',
        tiposCuentaResult.error.message,
      );
    }

    return {
      sexos: [...SEXO_OPTIONS],
      estadosCivil: [...ESTADO_CIVIL_OPTIONS],
      comunas: mapCatalog(comunasResult.data ?? [], 'id_comuna'),
      paises: mapCatalog(paisesResult.data ?? [], 'id_pais'),
      centrosCosto: mapCatalog(centrosCostoResult.data ?? [], 'id_centro_costo'),
      sucursales: mapCatalog(sucursalesResult.data ?? [], 'id_sucursal'),
      departamentos: mapDepartamentosCatalog(departamentosResult.data ?? []),
      tiposTrabajador: mapCatalog(
        (tiposTrabajadorResult.data ?? []) as TipoTrabajadorCatalogRow[],
        'id_tipo_trabajador',
      ),
      tiposJornada: mapCatalog(
        (tiposJornadaResult.data ?? []) as TipoJornadaCatalogRow[],
        'id_tipo_jornada',
      ),
      tiposContrato: mapTipoContratoCatalog(
        (tiposContratoResult.data ?? []) as TipoContratoCatalogRow[],
        tipoContratoLabel,
      ),
      tiposGratificacion: [...TIPO_GRATIFICACION_OPTIONS],
      tiposRegimenPrevisional: [...TIPO_REGIMEN_OPTIONS],
      regimenesPrevisionales: mapCatalog(
        (regimenesResult.data ?? []) as RegimenPrevisionalCatalogRow[],
        'id_regimen',
      ),
      entidadesPrevisionalesIps: mapCatalog(
        (entidadesIpsResult.data ?? []) as EntidadPrevisionalIpsCatalogRow[],
        'id_entidad_previsional_ips',
      ),
      exCajasPrevisionales: mapCatalog(
        (exCajasResult.data ?? []) as ExCajaPrevisionalCatalogRow[],
        'id_ex_caja_previsional',
      ),
      regimenesExCaja: mapRegimenExCajaCatalog(
        (regimenesExCajaResult.data ?? []) as RegimenExCajaCatalogRow[],
      ),
      afps: mapCatalog(afpsResult.data ?? [], 'id_afp'),
      entidadesSalud: mapSaludCatalog(saludResult.data ?? []),
      monedas: mapMonedaCatalog(monedasResult.data ?? []),
      tramosCarga: pickLatestTramosCarga(tramosCargaResult.data ?? []),
      institucionesApv: mapCatalog(
        (institucionesApvResult.data ?? []) as InstitucionApvCatalogRow[],
        'id_institucion_apv',
      ),
      formasPagoApv: mapCatalog(
        (formasPagoApvResult.data ?? []) as FormaPagoApvCatalogRow[],
        'id_forma_pago_apv',
      ),
      bancos: mapCatalog(bancosResult.data ?? [], 'id_banco'),
      tiposCuentaBancaria: mapCatalog(tiposCuentaResult.data ?? [], 'id_tipo_cuenta_bancaria'),
    };
  }

  async listar(): Promise<EmpleadoListado[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('vw_persona_factores')
        .select(
          'id_persona,id_contrato,rut,dv,nombres,apellido_paterno,apellido_materno,cargo,fingreso,base,estado,estado_contrato,estado_ficha,apto_para_remuneraciones',
        )
        .order('id_persona', { ascending: false })
        .order('id_contrato', { ascending: false })
        .range(desde, hasta),
    );

    if (error) {
      throw buildRepositoryError('No fue posible cargar el listado de empleados.', error.message);
    }

    const rows = data.filter(
      (row): row is PersonaFactorRow & { id_persona: number } => typeof row.id_persona === 'number',
    );

    const contractIds = rows.map((row) => row.id_contrato);
    const [departamentos, departamentosEmpresa, monedasContrato, pasos] = await Promise.all([
      this.fetchDepartamentos(contractIds),
      this.fetchDepartamentosEmpresa(contractIds),
      this.fetchMonedaContratoPorContrato(contractIds),
      this.fetchPasosAltaAvanzada(rows.map((row) => row.id_persona)),
    ]);

    return rows.map((row) =>
      mapPersonaFactorToEmpleado(
        { ...row, paso_alta_avanzada: pasos.get(row.id_persona) ?? null },
        departamentos,
        row.id_contrato == null ? null : (monedasContrato.get(row.id_contrato) ?? null),
        departamentosEmpresa,
      ),
    );
  }

  async obtenerPorId(id: number): Promise<EmpleadoFichaDetalle | null> {
    const { data, error } = await this.supabase
      .from('vw_persona_factores')
      .select(
        'id_persona,id_contrato,rut,dv,nombres,apellido_paterno,apellido_materno,cargo,fingreso,base,estado,estado_contrato,estado_ficha,apto_para_remuneraciones',
      )
      .eq('id_persona', id)
      .maybeSingle();

    if (error) {
      throw buildRepositoryError('No fue posible cargar el empleado.', error.message);
    }

    if (!data?.id_persona) {
      return null;
    }

    const [departamentos, departamentosEmpresa] = await Promise.all([
      this.fetchDepartamentos([data.id_contrato]),
      this.fetchDepartamentosEmpresa([data.id_contrato]),
    ]);
    const pasos = await this.fetchPasosAltaAvanzada([data.id_persona]);
    const resumen = mapPersonaFactorToEmpleado(
      {
        ...(data as PersonaFactorRow & { id_persona: number }),
        paso_alta_avanzada: pasos.get(data.id_persona) ?? null,
      },
      departamentos,
      null,
      departamentosEmpresa,
    );

    return this.obtenerFichaDetalle(resumen);
  }

  async obtenerPerfilLaboralPersona(
    idPersona: number,
    periodoYm: string,
  ): Promise<PerfilLaboralPersona | null> {
    const { data, error } = await this.supabase.rpc('fn_obtener_perfil_laboral_persona', {
      p_id_persona: idPersona,
      p_periodo: periodoYm,
    });

    if (error) {
      throw buildRepositoryError(
        'No fue posible cargar el perfil laboral del trabajador.',
        error.message,
      );
    }

    const row = (data as PerfilLaboralRpcRow[] | null)?.[0];
    return row ? mapPerfilLaboralRpcRow(row) : null;
  }

  async guardarSeccionFicha(
    personaId: number,
    seccion: 'general' | 'laboral' | 'remuneracion' | 'prevision' | 'pago',
    payload: CrearEmpleadoPayload,
    periodoYm: string | null = null,
  ): Promise<EmpleadoFichaDetalle | null> {
    const contratoId =
      seccion === 'laboral' || seccion === 'remuneracion' || seccion === 'prevision'
        ? await this.ensureContratoId(personaId, payload)
        : null;

    if (seccion === 'general') {
      await this.actualizarPersonaDesdePayload(personaId, payload);
    }

    if (seccion === 'laboral') {
      await this.actualizarCargasDesdePayload(personaId, payload);
    }

    if (seccion === 'laboral' || seccion === 'remuneracion') {
      await this.actualizarContratoDesdePayload(contratoId!, payload);
      await this.upsertContratoCentroCostoDesdePayload(contratoId!, payload);
    }

    if (seccion === 'laboral' || seccion === 'remuneracion') {
      await this.upsertRemuneracionDesdePayload(contratoId!, payload);
      if (payload.relacionLaboral === 'HONORARIOS') {
        await this.limpiarBloquesDependientesHonorarios(personaId, contratoId!);
      } else {
        await this.upsertSemanaCorridaDesdePayload(contratoId!, payload);
        await this.upsertZonaExtremaDesdePayload(contratoId!, payload);
        await this.reemplazarCondicionesTrabajador(personaId, contratoId!, payload);
      }
    }

    if (seccion === 'prevision' && payload.relacionLaboral !== 'HONORARIOS') {
      await this.upsertPrevisionDesdePayload(contratoId!, payload);
      await this.upsertSaludDesdePayload(contratoId!, payload);
      await this.upsertCuenta2DesdePayload(contratoId!, payload);
      await this.upsertApvDesdePayload(contratoId!, payload);
    }

    if (seccion === 'pago') {
      await this.upsertCuentaBancariaDesdePayload(personaId, payload);
    }

    await this.recalcularEstadoFicha(personaId, payload, periodoYm);
    return this.obtenerPorId(personaId);
  }

  async validarFichaParaRemuneraciones(
    personaId: number,
    payload: CrearEmpleadoPayload,
    periodoYm: string | null = null,
  ): Promise<EmpleadoFichaDetalle | null> {
    if (payload.relacionLaboral === 'HONORARIOS') {
      throw buildRepositoryError(
        'Honorarios no participa en nómina dependiente.',
        'La modalidad HONORARIOS no puede habilitar aptitud para remuneraciones dependientes.',
      );
    }

    const persona = await this.fetchPersonaEstadoValidacion(personaId);

    if (!persona) {
      return null;
    }

    const estadoActual = mapPersonaEstadoToEmpleadoEstado(persona.estado);

    if (estadoActual !== 'en_proceso' && estadoActual !== 'activo') {
      throw buildRepositoryError(
        'No se puede validar la ficha en el estado operativo actual.',
        'Estado incompatible para validar remuneraciones.',
      );
    }

    const estadoEvaluacion =
      estadoActual === 'en_proceso' || estadoActual === 'activo' ? 'activo' : estadoActual;
    const evaluacion = evaluarCompletitudYAptitudEmpleado({
      payload: {
        ...payload,
        estado: estadoEvaluacion ?? payload.estado,
      },
      pasoAltaAvanzada:
        typeof persona.paso_alta_avanzada === 'number' ? persona.paso_alta_avanzada : null,
      perfilLaboralRpc: await this.perfilSiIngresoMenor(personaId, payload, periodoYm),
    });

    if (!evaluacion.aptoParaRemuneraciones) {
      throw new EmpleadoAptitudInvalidaError(evaluacion);
    }

    await this.activarContratoPendiente(personaId);

    const nextEstado = estadoActual === 'en_proceso' ? 'ACTIVO' : persona.estado;
    const { error } = await this.supabase
      .from('persona')
      .update({
        estado: nextEstado,
        estado_ficha: 'VALIDO',
        apto_para_remuneraciones: true,
        paso_alta_avanzada: null,
        fecha_activacion: persona.fecha_activacion ?? new Date().toISOString(),
      })
      .eq('id_persona', personaId);

    if (error) {
      throw buildRepositoryError(
        'No fue posible validar la ficha para remuneraciones.',
        error.message,
      );
    }

    return this.obtenerPorId(personaId);
  }

  /**
   * Saca de la nómina a las personas: el estado deja de ser activo y se baja el registro de
   * aptitud, que vuelve a revisarse con la regla al activarlas otra vez.
   */
  async actualizarEstadoPersonas(ids: number[], estado: EstadoFueraDeNomina): Promise<number[]> {
    const normalizedIds = [...new Set(ids)].filter((id) => Number.isInteger(id));

    if (normalizedIds.length === 0) {
      return [];
    }

    const { data, error } = await this.supabase
      .from('persona')
      .update({
        estado: mapEmpleadoEstadoToPersonaEstado(estado),
        estado_ficha: mapEmpleadoEstadoToEstadoFicha(estado),
        apto_para_remuneraciones: false,
        fecha_activacion: null,
      })
      .in('id_persona', normalizedIds)
      .select('id_persona');

    if (error) {
      throw buildRepositoryError(
        'No fue posible actualizar el estado de los empleados.',
        error.message,
      );
    }

    return (data ?? []).map((row) => row.id_persona);
  }

  /**
   * Activa personas ya evaluadas con la regla única. Las aptas quedan registradas como aptas
   * (igual que al validar la ficha); las que no participan en la nómina (honorarios) quedan
   * activas sin aptitud. Conserva la fecha de activación si ya tenían una.
   */
  async activarPersonas(
    aptas: readonly number[],
    sinNomina: readonly number[],
  ): Promise<{ aptas: number[]; sinNomina: number[] }> {
    const normalizar = (ids: readonly number[]) =>
      [...new Set(ids)].filter((id) => Number.isInteger(id));
    const idsAptas = normalizar(aptas);
    const idsSinNomina = normalizar(sinNomina);

    const activar = async (
      ids: number[],
      cambios: { estado_ficha?: 'VALIDO'; apto_para_remuneraciones: boolean },
    ): Promise<number[]> => {
      if (ids.length === 0) {
        return [];
      }
      const { data, error } = await this.supabase
        .from('persona')
        .update({ estado: mapEmpleadoEstadoToPersonaEstado('activo'), ...cambios })
        .in('id_persona', ids)
        .select('id_persona');
      if (error) {
        throw buildRepositoryError('No fue posible activar a los empleados.', error.message);
      }
      return (data ?? []).map((row) => row.id_persona);
    };

    const activadasAptas = await activar(idsAptas, {
      estado_ficha: 'VALIDO',
      apto_para_remuneraciones: true,
    });
    const activadasSinNomina = await activar(idsSinNomina, { apto_para_remuneraciones: false });
    const activadas = [...activadasAptas, ...activadasSinNomina];

    if (activadas.length > 0) {
      const { error } = await this.supabase
        .from('persona')
        .update({ fecha_activacion: new Date().toISOString() })
        .in('id_persona', activadas)
        .is('fecha_activacion', null);
      if (error) {
        throw buildRepositoryError(
          'No fue posible registrar la fecha de activación de los empleados.',
          error.message,
        );
      }
    }

    return { aptas: activadasAptas, sinNomina: activadasSinNomina };
  }

  /**
   * Baja el registro de aptitud de fichas que ya no cumplen la regla (E1). Igual que al guardar
   * una sección: la ficha queda incompleta y vuelve a validarse desde la ficha.
   */
  async marcarFichasNoAptas(ids: readonly number[]): Promise<number[]> {
    const normalizedIds = [...new Set(ids)].filter((id) => Number.isInteger(id));

    if (normalizedIds.length === 0) {
      return [];
    }

    const { data, error } = await this.supabase
      .from('persona')
      .update({ estado_ficha: 'INCOMPLETO', apto_para_remuneraciones: false })
      .in('id_persona', normalizedIds)
      .eq('apto_para_remuneraciones', true)
      .select('id_persona');

    if (error) {
      throw buildRepositoryError(
        'No fue posible actualizar la aptitud de las fichas.',
        error.message,
      );
    }

    return (data ?? []).map((row) => row.id_persona);
  }

  /**
   * Nóminas sin cerrar que incluyen a cada persona. Responde la base y no la tabla de nóminas: un
   * perfil que no ve Nóminas recibiría cero filas y podría desactivar a alguien que está en una (EMP-03).
   */
  async listarNominasDePersonas(ids: readonly number[]): Promise<Map<number, NominaDePersona[]>> {
    const porPersona = new Map<number, NominaDePersona[]>(ids.map((id) => [id, []]));
    if (porPersona.size === 0) {
      return porPersona;
    }

    const { data, error } = await this.supabase.rpc('nominas_abiertas_de_personas', {
      p_ids: [...porPersona.keys()],
    });

    if (error) {
      throw buildRepositoryError(
        'No fue posible revisar las nóminas de los empleados.',
        error.message,
      );
    }

    for (const { id_persona, periodo, estado } of data ?? []) {
      porPersona.get(id_persona)?.push({ periodo, estado });
    }
    return porPersona;
  }

  /**
   * Empresa a la que se asocia un contrato nuevo: la empresa activa de la sesión.
   * Antes tomaba la primera empresa visible (`order + limit(1)`), correcto solo
   * mientras la RLS limite a una empresa por usuario.
   */
  async obtenerEmpresaIdParaContrato(): Promise<number> {
    const empresa = await this.empresaActiva.asegurarCargada();
    if (!empresa) {
      throw buildRepositoryError(
        'No se encontró una empresa configurada para crear contratos.',
        this.empresaActiva.motivoSinEmpresa() ?? undefined,
      );
    }

    return empresa.idEmpresa;
  }

  async insertarPersona(payload: CrearEmpleadoPayload, rut: RutParts): Promise<number> {
    assertPayloadIdentificacionValida(payload);
    const { data, error } = await this.supabase
      .from('persona')
      .insert(buildPersonaInsert(payload, rut))
      .select('id_persona')
      .single();

    if (error) {
      if (isUniqueConstraintError(error, 'persona_rut_key')) {
        throw new EmpleadoRutDuplicadoError(formatRutParts(rut));
      }

      const foreignKeyError = buildForeignKeyError(
        error,
        {
          persona_id_comuna_fkey:
            'La comuna seleccionada no está disponible para registrar la ficha.',
          persona_id_tramo_carga_fkey:
            'El tramo de carga seleccionado no está disponible para registrar la ficha.',
        },
        'No fue posible validar los datos personales seleccionados para la ficha.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError('No fue posible crear la persona en Supabase.', error.message);
    }

    return data.id_persona;
  }

  async insertarPersonaBasica(payload: CrearEmpleadoPayload, rut: RutParts): Promise<number> {
    const { data, error } = await this.supabase
      .from('persona')
      .insert(buildPersonaBasicaInsert(payload, rut))
      .select('id_persona')
      .single();

    if (error) {
      if (isUniqueConstraintError(error, 'persona_rut_key')) {
        throw new EmpleadoRutDuplicadoError(formatRutParts(rut));
      }

      const foreignKeyError = buildForeignKeyError(
        error,
        {
          persona_id_comuna_fkey:
            'La comuna seleccionada no está disponible para registrar la ficha.',
          persona_id_tramo_carga_fkey:
            'El tramo de carga seleccionado no está disponible para registrar la ficha.',
        },
        'No fue posible validar los datos personales seleccionados para la ficha.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError('No fue posible crear la persona en Supabase.', error.message);
    }

    return data.id_persona;
  }

  async insertarPersonaBorradorAvanzado(
    payload: CrearEmpleadoPayload,
    rut: RutParts,
    pasoWizard: number,
  ): Promise<number> {
    assertPayloadIdentificacionValida(payload);
    const { data, error } = await this.supabase
      .from('persona')
      .insert(buildPersonaBorradorAvanzadoInsert(payload, rut, pasoWizard))
      .select('id_persona')
      .single();

    if (error) {
      if (isUniqueConstraintError(error, 'persona_rut_key')) {
        throw new EmpleadoRutDuplicadoError(formatRutParts(rut));
      }

      const foreignKeyError = buildForeignKeyError(
        error,
        {
          persona_id_comuna_fkey:
            'La comuna seleccionada no está disponible para registrar la ficha.',
          persona_id_tramo_carga_fkey:
            'El tramo de carga seleccionado no está disponible para registrar la ficha.',
        },
        'No fue posible validar los datos personales seleccionados para la ficha.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError('No fue posible crear el borrador en Supabase.', error.message);
    }

    return data.id_persona;
  }

  /**
   * Guarda avance parcial del wizard avanzado. Crea persona/contrato en el primer guardado o actualiza el mismo id.
   */
  async guardarBorradorAvanzado(
    personaIdExistente: number | null,
    payload: CrearEmpleadoPayload,
    pasoWizard: number,
  ): Promise<EmpleadoListado> {
    let personaId = personaIdExistente;

    if (personaId === null) {
      personaId = await this.insertarPersonaBorradorAvanzado(payload, parseRut(payload.rut), pasoWizard);
    }

    await this.persistirBorradorAvanzado(personaId, payload, pasoWizard);
    return this.obtenerListadoEmpleadoPorId(personaId);
  }

  /**
   * Finaliza alta avanzada sobre ficha existente (borrador): mismas tablas que creación completa + activación.
   */
  async finalizarAltaAvanzadaExistente(
    personaId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const esHonorarios = payload.relacionLaboral === 'HONORARIOS';

    await this.actualizarPersonaDesdePayload(personaId, payload);
    const contratoId = await this.ensureContratoId(personaId, payload);
    await this.actualizarContratoDesdePayload(contratoId, payload);
    await this.upsertContratoCentroCostoDesdePayload(contratoId, payload);
    await this.upsertRemuneracionDesdePayload(contratoId, payload);
    if (esHonorarios) {
      await this.limpiarBloquesDependientesHonorarios(personaId, contratoId);
    } else {
      await this.upsertSemanaCorridaDesdePayload(contratoId, payload);
      await this.upsertZonaExtremaDesdePayload(contratoId, payload);
      await this.reemplazarCondicionesTrabajador(personaId, contratoId, payload);
      await this.upsertPrevisionDesdePayload(contratoId, payload);
      await this.upsertSaludDesdePayload(contratoId, payload);
      await this.upsertCuenta2DesdePayload(contratoId, payload);
      await this.upsertApvDesdePayload(contratoId, payload);
    }
    await this.upsertCuentaBancariaDesdePayload(personaId, payload);
    await this.activarContratoPendiente(personaId);
    await this.activarPersonaCreada(payload, personaId);

    const { error } = await this.supabase
      .from('persona')
      .update({ paso_alta_avanzada: null })
      .eq('id_persona', personaId);

    if (error) {
      throw buildRepositoryError(
        'No fue posible limpiar el estado de borrador de la ficha.',
        error.message,
      );
    }
  }

  async obtenerListadoEmpleadoPorId(personaId: number): Promise<EmpleadoListado> {
    const { data, error } = await this.supabase
      .from('vw_persona_factores')
      .select(
        'id_persona,id_contrato,rut,dv,nombres,apellido_paterno,apellido_materno,cargo,fingreso,base,estado,estado_contrato,estado_ficha,apto_para_remuneraciones',
      )
      .eq('id_persona', personaId)
      .maybeSingle();

    if (error) {
      throw buildRepositoryError('No fue posible cargar el empleado.', error.message);
    }

    if (!data?.id_persona) {
      throw buildRepositoryError('No se encontró el empleado solicitado.', '');
    }

    const [departamentos, departamentosEmpresa] = await Promise.all([
      this.fetchDepartamentos([data.id_contrato]),
      this.fetchDepartamentosEmpresa([data.id_contrato]),
    ]);
    const pasos = await this.fetchPasosAltaAvanzada([data.id_persona]);
    return mapPersonaFactorToEmpleado(
      {
        ...(data as PersonaFactorRow & { id_persona: number }),
        paso_alta_avanzada: pasos.get(data.id_persona) ?? null,
      },
      departamentos,
      null,
      departamentosEmpresa,
    );
  }

  private async persistirBorradorAvanzado(
    personaId: number,
    payload: CrearEmpleadoPayload,
    pasoWizard: number,
  ): Promise<void> {
    await this.actualizarPersonaDesdePayload(personaId, payload);
    const contratoId = await this.ensureContratoId(personaId, payload);
    await this.actualizarContratoDesdePayload(contratoId, payload);
    await this.upsertContratoCentroCostoDesdePayload(contratoId, payload);
    await this.upsertRemuneracionDesdePayload(contratoId, payload);
    if (payload.relacionLaboral === 'HONORARIOS') {
      await this.limpiarBloquesDependientesHonorarios(personaId, contratoId);
    } else {
      await this.upsertSemanaCorridaDesdePayload(contratoId, payload);
      await this.upsertZonaExtremaDesdePayload(contratoId, payload);
      await this.reemplazarCondicionesTrabajador(personaId, contratoId, payload);
    }
    if (payload.relacionLaboral !== 'HONORARIOS' && puedePersistirPrevisionBorrador(payload)) {
      await this.upsertPrevisionDesdePayload(contratoId, payload);
      await this.upsertSaludDesdePayload(contratoId, payload);
      await this.upsertCuenta2DesdePayload(contratoId, payload);
      await this.upsertApvDesdePayload(contratoId, payload);
    }
    await this.upsertCuentaBancariaDesdePayload(personaId, payload);
    await this.aplicarMetaBorrador(personaId, pasoWizard);
  }

  private async aplicarMetaBorrador(personaId: number, pasoWizard: number): Promise<void> {
    const { error } = await this.supabase
      .from('persona')
      .update(buildPersonaMetaBorradorUpdate(pasoWizard))
      .eq('id_persona', personaId);

    if (error) {
      throw buildRepositoryError('No fue posible actualizar el borrador.', error.message);
    }
  }

  private async fetchPasosAltaAvanzada(ids: number[]): Promise<Map<number, number | null>> {
    const map = new Map<number, number | null>();
    const normalized = [...new Set(ids)].filter((id) => Number.isInteger(id));
    for (const id of normalized) {
      map.set(id, null);
    }
    if (normalized.length === 0) {
      return map;
    }

    const { data, error } = await leerPorBloques(normalized, (bloque, desde, hasta) =>
      this.supabase
        .from('persona')
        .select('id_persona, paso_alta_avanzada')
        .in('id_persona', bloque)
        .order('id_persona')
        .range(desde, hasta),
    );

    if (error) {
      throw buildRepositoryError('No fue posible leer el paso del wizard.', error.message);
    }

    for (const row of data) {
      if (typeof row.id_persona === 'number') {
        map.set(
          row.id_persona,
          typeof row.paso_alta_avanzada === 'number' ? row.paso_alta_avanzada : null,
        );
      }
    }

    return map;
  }

  /**
   * El borrador nace con el contrato pendiente y la nómina solo toma contratos activos. Va antes de
   * activar a la persona: si falla, la ficha sigue en alta. No toca contratos terminados ni suspendidos.
   */
  private async activarContratoPendiente(personaId: number): Promise<void> {
    const { error } = await this.supabase
      .from('contrato')
      .update({ estado: 'ACTIVO' })
      .eq('id_persona', personaId)
      .eq('estado', 'PENDIENTE');

    if (error) {
      throw buildRepositoryError('No fue posible activar el contrato de la ficha.', error.message);
    }
  }

  async activarPersonaCreada(payload: CrearEmpleadoPayload, personaId: number): Promise<void> {
    const evaluacion = evaluarCompletitudYAptitudEmpleado({
      payload,
      pasoAltaAvanzada: null,
    });

    const { error } = await this.supabase
      .from('persona')
      .update(
        buildPersonaActivacionUpdate(
          payload,
          new Date().toISOString(),
          evaluacion.aptoParaRemuneraciones,
          evaluacion.estadoFicha === 'VALIDO' ? 'VALIDO' : 'INCOMPLETO',
        ),
      )
      .eq('id_persona', personaId);

    if (error) {
      throw buildRepositoryError(
        'No fue posible activar la ficha creada en Supabase.',
        error.message,
      );
    }
  }

  async insertarContrato(
    payload: CrearEmpleadoPayload,
    personaId: number,
    empresaId: number,
  ): Promise<number> {
    const { data, error } = await this.supabase
      .from('contrato')
      .insert(buildContratoInsert(payload, personaId, empresaId))
      .select('id_contrato')
      .single();

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          contrato_id_persona_fkey:
            'No fue posible asociar el contrato a la ficha del colaborador.',
          contrato_id_empresa_fkey: 'La empresa configurada para el contrato no está disponible.',
          contrato_id_sucursal_fkey: 'La sucursal seleccionada no está disponible.',
          contrato_id_departamento_empresa_fkey: 'El departamento seleccionado no está disponible.',
          contrato_id_tipo_trabajador_fkey:
            'El tipo de trabajador seleccionado no está disponible.',
          contrato_id_tipo_jornada_fkey: 'El tipo de jornada seleccionado no está disponible.',
        },
        'No fue posible validar los datos laborales seleccionados para la ficha.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError('No fue posible crear el contrato en Supabase.', error.message);
    }

    return data.id_contrato;
  }

  async insertarRemuneracion(payload: CrearEmpleadoPayload, contratoId: number): Promise<void> {
    const { error } = await this.supabase
      .from('remuneracion')
      .insert(buildRemuneracionInsert(payload, contratoId));

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          remuneracion_id_contrato_fkey:
            'No fue posible asociar la remuneración al contrato del colaborador.',
          remuneracion_id_moneda_fkey:
            'La moneda seleccionada para la remuneración no está disponible.',
        },
        'No fue posible validar los datos de remuneración seleccionados.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError(
        'No fue posible registrar la remuneración del empleado.',
        error.message,
      );
    }
  }

  async insertarPrevision(payload: CrearEmpleadoPayload, contratoId: number): Promise<void> {
    const { error } = await this.supabase
      .from('prevision')
      .insert(buildPrevisionInsert(payload, contratoId));

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          prevision_id_contrato_fkey:
            'No fue posible asociar la previsión al contrato del colaborador.',
          prevision_id_afp_fkey: 'La AFP seleccionada no está disponible.',
          prevision_id_regimen_previsional_fkey:
            'El régimen previsional seleccionado no está disponible.',
        },
        'No fue posible validar los datos previsionales seleccionados.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError(
        'No fue posible registrar la previsión del empleado.',
        error.message,
      );
    }
  }

  async insertarSaludTrabajador(payload: CrearEmpleadoPayload, contratoId: number): Promise<void> {
    const saludTrabajadorInsert = buildSaludTrabajadorInsert(payload, contratoId);

    if (!saludTrabajadorInsert) {
      return;
    }

    const { error } = await this.supabase.from('salud_trabajador').insert(saludTrabajadorInsert);

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          salud_trabajador_id_contrato_fkey:
            'No fue posible asociar la salud al contrato del colaborador.',
          salud_trabajador_id_salud_fkey:
            'La institución de salud seleccionada no está disponible.',
          salud_trabajador_id_moneda_plan_fkey:
            'La moneda seleccionada para el plan de salud no está disponible.',
        },
        'No fue posible validar los datos de salud seleccionados.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError('No fue posible registrar la salud del empleado.', error.message);
    }
  }

  async insertarCuenta2Afp(payload: CrearEmpleadoPayload, contratoId: number): Promise<void> {
    const cuenta2Insert = buildCuenta2AfpInsert(payload, contratoId);

    if (!cuenta2Insert) {
      return;
    }

    const { error } = await this.supabase.from('cuenta2_afp').insert(cuenta2Insert);

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          cuenta2_afp_id_contrato_fkey:
            'No fue posible asociar la Cuenta 2 al contrato del colaborador.',
          cuenta2_afp_id_moneda_fkey: 'La moneda seleccionada para Cuenta 2 no está disponible.',
        },
        'No fue posible validar los datos de Cuenta 2 seleccionados.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError(
        'No fue posible registrar la Cuenta 2 del empleado.',
        error.message,
      );
    }
  }

  async insertarSemanaCorrida(payload: CrearEmpleadoPayload, contratoId: number): Promise<void> {
    const semanaCorridaInsert = buildSemanaCorridaInsert(payload, contratoId);

    if (!semanaCorridaInsert) {
      return;
    }

    const { error } = await this.supabase.from('semana_corrida').insert(semanaCorridaInsert);

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          semana_corrida_id_contrato_fkey:
            'No fue posible asociar la semana corrida al contrato del colaborador.',
        },
        'No fue posible validar la configuración de semana corrida.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError(
        'No fue posible registrar la configuración de semana corrida del empleado.',
        error.message,
      );
    }
  }

  async insertarZonaExtrema(payload: CrearEmpleadoPayload, contratoId: number): Promise<void> {
    const zonaExtremaInsert = buildZonaExtremaInsert(payload, contratoId);

    if (!zonaExtremaInsert) {
      return;
    }

    const { error } = await this.supabase.from('zona_extrema').insert(zonaExtremaInsert);

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          zona_extrema_id_contrato_fkey:
            'No fue posible asociar la zona extrema al contrato del colaborador.',
        },
        'No fue posible validar la configuración de zona extrema.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError(
        'No fue posible registrar la configuración de zona extrema del empleado.',
        error.message,
      );
    }
  }

  async insertarApv(payload: CrearEmpleadoPayload, contratoId: number): Promise<void> {
    const apvInsert = buildApvInsert(payload, contratoId);

    if (!apvInsert) {
      return;
    }

    const { error } = await this.supabase.from('apv').insert(apvInsert);

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          apv_id_contrato_fkey: 'No fue posible asociar el APVI al contrato del colaborador.',
          apv_id_institucion_apv_fkey: 'La institucion APVI seleccionada no está disponible.',
          apv_id_moneda_fkey: 'La moneda seleccionada para APVI no está disponible.',
          apv_id_forma_pago_apv_fkey: 'La forma de pago APVI seleccionada no está disponible.',
        },
        'No fue posible validar los datos APVI seleccionados.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError('No fue posible registrar el APVI del empleado.', error.message);
    }
  }

  async insertarCuentaBancaria(payload: CrearEmpleadoPayload, personaId: number): Promise<void> {
    const { error } = await this.supabase
      .from('cuenta_bancaria')
      .insert(buildCuentaBancariaInsert(payload, personaId));

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          cuenta_bancaria_id_persona_fkey:
            'No fue posible asociar la cuenta bancaria a la ficha del colaborador.',
          cuenta_bancaria_id_banco_fkey: 'El banco seleccionado no está disponible.',
          cuenta_bancaria_id_tipo_cuenta_bancaria_fkey:
            'El tipo de cuenta bancaria seleccionado no está disponible.',
        },
        'No fue posible validar los datos bancarios seleccionados.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError(
        'No fue posible registrar la cuenta bancaria del empleado.',
        error.message,
      );
    }
  }

  async insertarContratoCentroCosto(
    payload: CrearEmpleadoPayload,
    contratoId: number,
  ): Promise<void> {
    const centroCostoInsert = buildContratoCentroCostoInsert(payload, contratoId);

    if (!centroCostoInsert) {
      return;
    }

    const { error } = await this.supabase.from('contrato_centro_costo').insert(centroCostoInsert);

    if (error) {
      const foreignKeyError = buildForeignKeyError(
        error,
        {
          contrato_centro_costo_id_contrato_fkey:
            'No fue posible asociar el centro de costo al contrato del colaborador.',
          contrato_centro_costo_id_centro_costo_fkey:
            'El centro de costo seleccionado no está disponible.',
        },
        'No fue posible validar el centro de costo seleccionado.',
      );

      if (foreignKeyError) {
        throw foreignKeyError;
      }

      throw buildRepositoryError(
        'No fue posible vincular el contrato al centro de costo seleccionado.',
        error.message,
      );
    }
  }

  async obtenerCentroCostoNombre(id: number | null): Promise<string | null> {
    if (id === null) {
      return null;
    }

    const { data, error } = await this.supabase
      .from('centro_costo')
      .select('nombre')
      .eq('id_centro_costo', id)
      .maybeSingle();

    if (error) {
      return null;
    }

    return data?.nombre ?? null;
  }

  /**
   * Borra lo creado por un alta fallida. Devuelve `false` si algo quedó sin borrar: RLS no da error
   * al rechazar un DELETE, solo borra 0 filas, por eso se cuentan las filas devueltas.
   */
  async rollbackCreacion(contratoId: number | null, personaId: number | null): Promise<boolean> {
    if (contratoId !== null) {
      const { data, error } = await this.supabase
        .from('contrato')
        .delete()
        .eq('id_contrato', contratoId)
        .select('id_contrato');
      if (error || data.length === 0) return false;
    }

    if (personaId !== null) {
      const { data, error } = await this.supabase
        .from('persona')
        .delete()
        .eq('id_persona', personaId)
        .select('id_persona');
      if (error || data.length === 0) return false;
    }

    return true;
  }

  private async obtenerFichaDetalle(resumen: EmpleadoListado): Promise<EmpleadoFichaDetalle> {
    const [
      personaResult,
      contratoResult,
      cuentaResult,
    ] = await Promise.all([
      this.supabase.from('persona').select('*').eq('id_persona', resumen.id).maybeSingle(),
      this.supabase
        .from('contrato')
        .select('*')
        .eq('id_persona', resumen.id)
        .order('id_contrato', { ascending: false })
        .limit(1)
        .maybeSingle(),
      this.supabase
        .from('cuenta_bancaria')
        .select('*')
        .eq('id_persona', resumen.id)
        .order('id_cuenta', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (personaResult.error || !personaResult.data) {
      throw buildRepositoryError(
        'No fue posible cargar los datos personales de la ficha.',
        personaResult.error?.message ?? 'La persona no fue encontrada.',
      );
    }

    if (contratoResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los datos laborales de la ficha.',
        contratoResult.error.message,
      );
    }

    if (cuentaResult.error) {
      throw buildRepositoryError(
        'No fue posible cargar los datos bancarios de la ficha.',
        cuentaResult.error.message,
      );
    }

    const contrato = contratoResult.data as ContratoRow | null;
    const contratoId = contrato?.id_contrato ?? null;
    const [
      remuneracion,
      prevision,
      salud,
      centroCosto,
      semanaCorrida,
      zonaExtrema,
      apv,
      cuenta2,
      condicionesTrabajador,
      historial,
    ] = contratoId
      ? await Promise.all([
          this.fetchLatestByContrato('remuneracion', contratoId, 'id_remuneracion'),
          this.fetchLatestByContrato('prevision', contratoId, 'id_prevision'),
          this.fetchLatestByContrato('salud_trabajador', contratoId, 'id_salud_trabajador'),
          this.fetchLatestByContrato('contrato_centro_costo', contratoId, 'id_contrato_centro_costo'),
          this.fetchLatestByContrato('semana_corrida', contratoId, 'id_semana_corrida'),
          this.fetchLatestByContrato('zona_extrema', contratoId, 'id_zona_extrema'),
          this.fetchLatestByContrato('apv', contratoId, 'id_apv'),
          this.fetchLatestByContrato('cuenta2_afp', contratoId, 'id_cuenta2_afp'),
          this.fetchCondicionesTrabajador(resumen.id, contratoId),
          this.obtenerHistorialFicha(resumen.id),
        ])
      : [null, null, null, null, null, null, null, null, [], await this.obtenerHistorialFicha(resumen.id)];

    return this.construirFichaDetalle(
      resumen,
      {
        persona: personaResult.data,
        contrato,
        cuentaBancaria: cuentaResult.data,
        remuneracion: remuneracion as RemuneracionRow | null,
        prevision: prevision as PrevisionRow | null,
        salud: salud as SaludTrabajadorRow | null,
        centroCosto: centroCosto as FilaCentroCosto | null,
        semanaCorrida: semanaCorrida as SemanaCorridaRow | null,
        zonaExtrema: zonaExtrema as ZonaExtremaRow | null,
        apv: apv as ApvRow | null,
        cuenta2: cuenta2 as Cuenta2AfpRow | null,
        condiciones: condicionesTrabajador as CondicionTrabajadorPersistida[],
      },
      historial,
    );
  }

  /**
   * Fichas de varias personas con una consulta por tabla, no por persona (REQ-020).
   * `historial` queda vacío: no forma parte de los datos de la ficha. `bancario` solo dice si
   * hay cuenta registrada (ver `fetchPresenciaCuentas`), no cuál es.
   */
  async obtenerFichasDetalle(resumenes: readonly EmpleadoListado[]): Promise<EmpleadoFichaDetalle[]> {
    const idsPersona = resumenes.map((resumen) => resumen.id);
    const [personas, contratos, cuentas] = await Promise.all([
      this.fetchUltimaPorId<PersonaRow>('persona', 'id_persona', idsPersona, 'id_persona'),
      this.fetchUltimaPorId<ContratoRow>('contrato', 'id_persona', idsPersona, 'id_contrato'),
      this.fetchPresenciaCuentas(idsPersona),
    ]);

    const idsContrato = [...contratos.values()].map((contrato) => contrato.id_contrato);
    const porContrato = <T>(tabla: TablaPorContrato, orden: string): Promise<Map<number, T>> =>
      this.fetchUltimaPorId<T>(tabla, 'id_contrato', idsContrato, orden);
    const [remuneracion, prevision, salud, centroCosto, semana, zona, apv, cuenta2, condiciones] =
      await Promise.all([
        porContrato<RemuneracionRow>('remuneracion', 'id_remuneracion'),
        porContrato<PrevisionRow>('prevision', 'id_prevision'),
        porContrato<SaludTrabajadorRow>('salud_trabajador', 'id_salud_trabajador'),
        porContrato<FilaCentroCosto>(
          'contrato_centro_costo',
          'id_contrato_centro_costo',
        ),
        porContrato<SemanaCorridaRow>('semana_corrida', 'id_semana_corrida'),
        porContrato<ZonaExtremaRow>('zona_extrema', 'id_zona_extrema'),
        porContrato<ApvRow>('apv', 'id_apv'),
        porContrato<Cuenta2AfpRow>('cuenta2_afp', 'id_cuenta2_afp'),
        this.fetchCondicionesPorContrato(idsContrato),
      ]);

    return resumenes.flatMap((resumen) => {
      const persona = personas.get(resumen.id);
      if (!persona) {
        return [];
      }

      const contrato = contratos.get(resumen.id) ?? null;
      const idContrato = contrato?.id_contrato ?? -1;

      return [
        this.construirFichaDetalle(
          resumen,
          {
            persona,
            contrato,
            cuentaBancaria: cuentas.get(resumen.id) ?? null,
            remuneracion: remuneracion.get(idContrato) ?? null,
            prevision: prevision.get(idContrato) ?? null,
            salud: salud.get(idContrato) ?? null,
            centroCosto: centroCosto.get(idContrato) ?? null,
            semanaCorrida: semana.get(idContrato) ?? null,
            zonaExtrema: zona.get(idContrato) ?? null,
            apv: apv.get(idContrato) ?? null,
            cuenta2: cuenta2.get(idContrato) ?? null,
            condiciones: condiciones.get(idContrato) ?? [],
          },
          [],
        ),
      ];
    });
  }

  /** Catálogos que necesita la evaluación de la ficha, sin cargar los del formulario completo. */
  /**
   * SEC-12: evaluar la aptitud exige saber si hay una cuenta registrada, y lo necesita también
   * quien solo ve Nóminas. La base responde la presencia de cada dato; aquí se representa con
   * valores que la regla de completitud reconoce, nunca con la cuenta real.
   */
  private async fetchPresenciaCuentas(ids: readonly number[]): Promise<Map<number, CuentaFicha>> {
    const cuentas = new Map<number, CuentaFicha>();
    if (ids.length === 0) return cuentas;

    const { data, error } = await this.supabase.rpc('estado_cuentas_bancarias', {
      p_ids_persona: [...ids],
    });
    if (error) {
      throw buildRepositoryError(
        'No fue posible revisar las cuentas bancarias registradas.',
        error.message,
      );
    }
    for (const fila of data ?? []) {
      cuentas.set(fila.id_persona, {
        id_banco: fila.tiene_banco ? 1 : 0,
        id_tipo_cuenta_bancaria: fila.tiene_tipo_cuenta ? 1 : 0,
        numero_cuenta: NUMERO_SEGUN_ESTADO[fila.estado_numero] ?? '',
      });
    }
    return cuentas;
  }

  async obtenerCatalogosCompletitud(): Promise<CatalogosFichaPayload> {
    const [salud, monedas] = await Promise.all([
      this.supabase.from('salud').select('id_salud,nombre,tipo'),
      this.supabase.from('moneda').select('id_moneda,nombre,codigo'),
    ]);
    const error = salud.error ?? monedas.error;

    if (error) {
      throw buildRepositoryError(
        'No fue posible cargar los catálogos para revisar las fichas.',
        error.message,
      );
    }

    return {
      entidadesSalud: (salud.data ?? []).map((fila) => ({
        value: fila.id_salud,
        label: fila.nombre,
        tipo: fila.tipo,
      })),
      monedas: (monedas.data ?? []).map((fila) => ({
        value: fila.id_moneda,
        label: fila.nombre,
        codigo: fila.codigo,
      })),
      regimenesPrevisionales: [],
    };
  }

  /** Última fila (por `orden`) de cada id, en bloques para no exceder el largo de la URL. */
  private async fetchUltimaPorId<T>(
    tabla: TablaPorPersona | TablaPorContrato,
    columna: 'id_persona' | 'id_contrato',
    ids: readonly number[],
    orden: string,
  ): Promise<Map<number, T>> {
    const ultimas = new Map<number, T>();
    const bloques = await Promise.all(
      enBloques(ids, TAMANO_BLOQUE_IDS).map((bloque) =>
        this.supabase
          .from(tabla)
          .select('*')
          .in(columna, bloque)
          .order(orden, { ascending: false }),
      ),
    );

    for (const { data, error } of bloques) {
      if (error) {
        throw buildRepositoryError('No fue posible cargar los datos de las fichas.', error.message);
      }
      for (const fila of (data ?? []) as unknown as Array<Record<string, unknown>>) {
        const id = fila[columna] as number;
        if (!ultimas.has(id)) {
          ultimas.set(id, fila as T);
        }
      }
    }

    return ultimas;
  }

  private async fetchCondicionesPorContrato(
    idsContrato: readonly number[],
  ): Promise<Map<number, CondicionTrabajadorPersistida[]>> {
    const [tipos, ...bloques] = await Promise.all([
      this.supabase
        .from('tipo_condicion_trabajador')
        .select('id_tipo_condicion_trabajador,codigo'),
      ...enBloques(idsContrato, TAMANO_BLOQUE_IDS).map((bloque) =>
        this.supabase
          .from('persona_condicion_trabajador')
          .select(
            'id_contrato,id_tipo_condicion_trabajador,vigencia_inicio,vigencia_fin,respaldo_registrado,observacion',
          )
          .in('id_contrato', bloque)
          .eq('activa', true),
      ),
    ]);
    const error = tipos.error ?? bloques.find((bloque) => bloque.error)?.error;

    if (error) {
      throw buildRepositoryError(
        'No fue posible cargar las condiciones laborales de las fichas.',
        error.message,
      );
    }

    const codigos = new Map(
      (tipos.data ?? []).map((tipo) => [tipo.id_tipo_condicion_trabajador, tipo.codigo]),
    );
    const porContrato = new Map<number, CondicionTrabajadorPersistida[]>();

    for (const fila of bloques.flatMap((bloque) => bloque.data ?? [])) {
      if (fila.id_contrato === null) {
        continue;
      }
      const actuales = porContrato.get(fila.id_contrato) ?? [];
      const codigo = codigos.get(fila.id_tipo_condicion_trabajador) ?? null;
      porContrato.set(fila.id_contrato, [
        ...actuales,
        ...mapCondicionesPersistidas([{ ...fila, codigo }]),
      ]);
    }

    return porContrato;
  }

  /** Arma la ficha desde sus filas. Lo comparten la lectura en vivo y los insumos congelados. */
  private construirFichaDetalle(
    resumen: EmpleadoListado,
    filas: FilasFichaEmpleado,
    historial: EmpleadoFichaDetalle['historial'] | null,
  ): EmpleadoFichaDetalle {
    const sinDefaultsLecturaBorrador = resumen.pasoAltaAvanzada !== null;
    const mapear = (opciones: OpcionesLecturaFicha): EmpleadoFichaDetalle['formValue'] =>
      this.mapFichaFormValue(
        filas.persona,
        filas.contrato,
        filas.remuneracion,
        filas.prevision,
        filas.salud,
        filas.cuentaBancaria,
        filas.centroCosto,
        filas.semanaCorrida,
        filas.zonaExtrema,
        filas.apv,
        filas.cuenta2,
        filas.condiciones,
        opciones,
      );

    return {
      ...resumen,
      idContrato: filas.contrato?.id_contrato ?? null,
      historial: historial ?? [],
      ...(historial === null ? { historialConError: true } : {}),
      formValue: mapear({ sinDefaultsLecturaBorrador }),
      valoresGuardados: mapear({ sinDefaultsLecturaBorrador: true, soloGuardado: true }),
      porcentajeCentroCosto: filas.centroCosto?.porcentaje ?? null,
    };
  }

  /**
   * NOM-INSUMOS-01: congela en la base los insumos de ficha de la dotación de la
   * nómina (RPC `congelar_insumos_nomina`) y devuelve las fichas armadas con ellos.
   * Una llamada en lugar de ~16 consultas por trabajador. `historial` queda vacío:
   * no forma parte de los insumos del cálculo.
   */
  async congelarFichasNomina(nominaPeriodoId: string): Promise<EmpleadoFichaDetalle[]> {
    const { data, error } = await this.supabase.rpc('congelar_insumos_nomina', {
      p_nomina_periodo_id: nominaPeriodoId,
    });

    if (error) {
      throw buildRepositoryError(
        'No fue posible congelar los datos de los trabajadores de la nómina.',
        error.message,
      );
    }

    // La respuesta trae hasta una página: con más dotación se leen las filas recién congeladas.
    if ((data?.length ?? 0) >= FILAS_POR_PAGINA) {
      return this.leerFichasCongeladasNomina(nominaPeriodoId);
    }

    return (data ?? []).flatMap((fila) => {
      const ficha = this.fichaDesdeInsumoCongelado(fila.datos as unknown as InsumoFichaCongelado);
      return ficha ? [ficha] : [];
    });
  }

  /**
   * CALC-SRV-01: lee las fichas ya congeladas de la nómina sin volver a congelarlas
   * (no escribe). Las usa la comparación en el servidor para recalcular con los
   * mismos insumos del cálculo guardado.
   */
  async leerFichasCongeladasNomina(nominaPeriodoId: string): Promise<EmpleadoFichaDetalle[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('nomina_insumo_trabajador')
        .select('id_persona, datos')
        .eq('id_nomina_periodo', nominaPeriodoId)
        .order('id_persona', { ascending: true })
        .range(desde, hasta),
    );

    if (error) {
      throw buildRepositoryError(
        'No fue posible leer los datos congelados de los trabajadores de la nómina.',
        error.message,
      );
    }

    return data.flatMap((fila) => {
      const ficha = this.fichaDesdeInsumoCongelado(fila.datos as unknown as InsumoFichaCongelado);
      return ficha ? [ficha] : [];
    });
  }

  private fichaDesdeInsumoCongelado(datos: InsumoFichaCongelado | null): EmpleadoFichaDetalle | null {
    if (!datos?.persona || typeof datos.resumen?.id_persona !== 'number') {
      return null;
    }

    const departamentos = new Map<number, string>();
    if (typeof datos.resumen.id_contrato === 'number' && datos.departamento) {
      departamentos.set(datos.resumen.id_contrato, datos.departamento);
    }

    const pasoAltaAvanzada = datos.persona.paso_alta_avanzada;
    const resumen = mapPersonaFactorToEmpleado(
      {
        ...(datos.resumen as PersonaFactorRow & { id_persona: number }),
        paso_alta_avanzada: typeof pasoAltaAvanzada === 'number' ? pasoAltaAvanzada : null,
      },
      departamentos,
    );

    return this.construirFichaDetalle(
      resumen,
      {
        persona: datos.persona,
        contrato: datos.contrato,
        cuentaBancaria: null,
        remuneracion: datos.remuneracion,
        prevision: datos.prevision,
        salud: datos.salud_trabajador,
        centroCosto: datos.contrato_centro_costo,
        semanaCorrida: datos.semana_corrida,
        zonaExtrema: datos.zona_extrema,
        apv: datos.apv,
        cuenta2: datos.cuenta2_afp,
        condiciones: mapCondicionesPersistidas(datos.condiciones ?? []),
      },
      [],
    );
  }


  async reemplazarCondicionesTrabajador(
    personaId: number,
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const supabase = this.supabase as any;

    const deleteResult = await supabase
      .from('persona_condicion_trabajador')
      .delete()
      .eq('id_persona', personaId)
      .eq('id_contrato', contratoId);

    if (deleteResult.error) {
      throw buildRepositoryError(
        'No fue posible actualizar las condiciones laborales del trabajador.',
        deleteResult.error.message,
      );
    }

    if (payload.condicionesTrabajador.length === 0) {
      return;
    }

    const codigos = payload.condicionesTrabajador.map((condition) => condition.codigo);
    const { data: tipos, error: tiposError } = await supabase
      .from('tipo_condicion_trabajador')
      .select('id_tipo_condicion_trabajador,codigo')
      .in('codigo', codigos);

    if (tiposError) {
      throw buildRepositoryError(
        'No fue posible validar el catálogo de condiciones laborales.',
        tiposError.message,
      );
    }

    const idsByCode = new Map<string, number>(
      ((tipos ?? []) as Array<{ codigo: string; id_tipo_condicion_trabajador: number }>).map(
        (row) => [row.codigo, row.id_tipo_condicion_trabajador],
      ),
    );

    const missing = codigos.filter((codigo) => !idsByCode.has(codigo));
    if (missing.length > 0) {
      throw buildRepositoryError(
        'No fue posible validar las condiciones laborales seleccionadas.',
        `Condiciones no encontradas: ${missing.join(', ')}`,
      );
    }

    const rows = payload.condicionesTrabajador.map((condition) => ({
      id_persona: personaId,
      id_contrato: contratoId,
      id_tipo_condicion_trabajador: idsByCode.get(condition.codigo),
      activa: true,
      vigencia_inicio: condition.vigenciaInicio,
      vigencia_fin: condition.vigenciaFin,
      respaldo_registrado: condition.respaldoRegistrado,
      observacion: condition.observacion,
    }));

    const insertResult = await supabase.from('persona_condicion_trabajador').insert(rows);

    if (insertResult.error) {
      throw buildRepositoryError(
        'No fue posible registrar las condiciones laborales del trabajador.',
        insertResult.error.message,
      );
    }
  }

  private async limpiarBloquesDependientesHonorarios(
    personaId: number,
    contratoId: number,
  ): Promise<void> {
    const supabase = this.supabase as any;
    const operaciones = [
      supabase.from('prevision').delete().eq('id_contrato', contratoId),
      supabase.from('salud_trabajador').delete().eq('id_contrato', contratoId),
      supabase.from('cuenta2_afp').delete().eq('id_contrato', contratoId),
      supabase.from('apv').delete().eq('id_contrato', contratoId),
      supabase.from('semana_corrida').delete().eq('id_contrato', contratoId),
      supabase.from('zona_extrema').delete().eq('id_contrato', contratoId),
      supabase
        .from('persona_condicion_trabajador')
        .delete()
        .eq('id_persona', personaId)
        .eq('id_contrato', contratoId),
    ];
    const resultados = await Promise.all(operaciones);
    const error = resultados.find((result) => result.error)?.error;

    if (error) {
      throw buildRepositoryError(
        'No fue posible limpiar datos dependientes para honorarios.',
        error.message,
      );
    }
  }

  private async fetchCondicionesTrabajador(
    personaId: number,
    contratoId: number,
  ): Promise<CondicionTrabajadorPersistida[]> {
    const supabase = this.supabase as any;
    const { data: rows, error } = await supabase
      .from('persona_condicion_trabajador')
      .select('id_tipo_condicion_trabajador,vigencia_inicio,vigencia_fin,respaldo_registrado,observacion')
      .eq('id_persona', personaId)
      .eq('id_contrato', contratoId)
      .eq('activa', true);

    if (error) {
      throw buildRepositoryError(
        'No fue posible cargar las condiciones laborales del trabajador.',
        error.message,
      );
    }

    const typedRows = (rows ?? []) as Array<{
      id_tipo_condicion_trabajador: number;
      vigencia_inicio: string | null;
      vigencia_fin: string | null;
      respaldo_registrado: boolean | null;
      observacion: string | null;
    }>;

    if (typedRows.length === 0) {
      return [];
    }

    const ids = typedRows.map((row) => row.id_tipo_condicion_trabajador);
    const { data: tipos, error: tiposError } = await supabase
      .from('tipo_condicion_trabajador')
      .select('id_tipo_condicion_trabajador,codigo')
      .in('id_tipo_condicion_trabajador', ids);

    if (tiposError) {
      throw buildRepositoryError(
        'No fue posible cargar el catálogo de condiciones laborales.',
        tiposError.message,
      );
    }

    const codeById = new Map<number, string>(
      ((tipos ?? []) as Array<{ id_tipo_condicion_trabajador: number; codigo: string }>).map(
        (row) => [row.id_tipo_condicion_trabajador, row.codigo],
      ),
    );

    return mapCondicionesPersistidas(
      typedRows.map((row) => ({
        ...row,
        codigo: codeById.get(row.id_tipo_condicion_trabajador) ?? null,
      })),
    );
  }

  private mapCondicionesTrabajadorFormValue(
    condiciones: CondicionTrabajadorPersistida[],
    fallbackVigenciaInicio: string,
  ): Record<string, unknown> {
    const codigos = new Set(condiciones.map((condition) => condition.codigo));
    const first = condiciones[0];

    return {
      pensionado: codigos.has('PENSIONADO'),
      pensionadoInvalidezParcial: codigos.has('PENSIONADO_INVALIDEZ_PARCIAL'),
      pensionadoInvalidezTotal: codigos.has('PENSIONADO_INVALIDEZ_TOTAL'),
      exentoCotizacionPension: codigos.has('EXENTO_COTIZACION_PENSION'),
      trabajadorAdolescenteProtegido: codigos.has('TRABAJADOR_ADOLESCENTE_PROTEGIDO'),
      autorizacionMenorRegistrada: codigos.has('AUTORIZACION_MENOR_REGISTRADA'),
      tecnicoExtranjeroExento: codigos.has('TECNICO_EXTRANJERO_EXENTO'),
      discapacidad: codigos.has('DISCAPACIDAD'),
      vigenciaInicio: first?.vigenciaInicio ?? fallbackVigenciaInicio,
      vigenciaFin: first?.vigenciaFin ?? '',
      respaldoRegistrado:
        condiciones.length > 0 && condiciones.every((condition) => condition.respaldoRegistrado),
      observacion: first?.observacion ?? '',
    };
  }

  /** `null` si no se pudo leer: la ficha se muestra igual y lo avisa en su pestaña. */
  private async obtenerHistorialFicha(personaId: number): Promise<EmpleadoHistorialCambio[] | null> {
    const { data, error } = await this.supabase
      .from('empleado_historial')
      .select(
        'id_historial,id_persona,id_contrato,seccion,evento,tabla_origen,id_registro,operacion,campos_modificados,datos_antes,datos_despues,usuario,fecha',
      )
      .eq('id_persona', personaId)
      .order('fecha', { ascending: false })
      .limit(100);

    if (error) {
      return null;
    }

    return (data ?? []).map((row) => this.mapHistorialCambio(row));
  }

  private mapHistorialCambio(row: EmpleadoHistorialRow): EmpleadoHistorialCambio {
    const campos = row.campos_modificados ?? [];
    const deDocumento = row.tabla_origen === 'documento_trabajador';
    const deContrato = row.tabla_origen === 'contrato_documento';
    const deAnexo = row.tabla_origen === 'contrato_anexo';

    return {
      id: row.id_historial,
      idPersona: row.id_persona,
      idContrato: row.id_contrato,
      seccion: row.seccion,
      evento:
        deDocumento || deContrato || deAnexo
          ? row.evento
          : this.historialEventoLabel(row.operacion, row.evento),
      tablaOrigen: row.tabla_origen,
      idRegistro: row.id_registro,
      operacion: row.operacion,
      camposModificados: campos,
      usuario: row.usuario?.trim() || 'Sistema',
      fecha: this.dateTimeText(row.fecha),
      detalle: deDocumento
        ? detalleHistorialDocumento(row.datos_despues ?? row.datos_antes)
        : deContrato
          ? detalleHistorialContrato(row.datos_despues)
          : deAnexo
            ? detalleHistorialAnexo(row.datos_despues)
            : this.historialDetalle(row.tabla_origen, campos),
    };
  }

  private historialEventoLabel(operacion: string, fallback: string): string {
    switch (operacion) {
      case 'INSERT':
        return 'Registro creado';
      case 'UPDATE':
        return 'Registro actualizado';
      case 'DELETE':
        return 'Registro eliminado';
      default:
        return fallback || 'Cambio registrado';
    }
  }

  private historialDetalle(tabla: string, campos: string[]): string {
    const tablaLabel = this.historialTablaLabel(tabla);

    if (campos.length === 0) {
      return tablaLabel;
    }

    const visibles = campos.slice(0, 4).map((campo) => this.historialCampoLabel(campo));
    const suffix = campos.length > visibles.length ? ` +${campos.length - visibles.length}` : '';
    return `${tablaLabel}: ${visibles.join(', ')}${suffix}`;
  }

  private historialTablaLabel(tabla: string): string {
    const labels: Record<string, string> = {
      persona: 'Datos personales',
      contrato: 'Contrato',
      contrato_centro_costo: 'Centro de costo',
      remuneracion: 'Remuneración',
      semana_corrida: 'Semana corrida',
      zona_extrema: 'Zona extrema',
      prevision: 'Previsión',
      salud_trabajador: 'Salud',
      cuenta2_afp: 'Cuenta 2 AFP',
      apv: 'APVI',
      cuenta_bancaria: 'Cuenta bancaria',
    };

    return labels[tabla] ?? tabla;
  }

  private historialCampoLabel(campo: string): string {
    const conocidos: Record<string, string> = {
      created_at: 'Fecha de creación',
      updated_at: 'Fecha de actualización',
    };
    if (conocidos[campo]) {
      return conocidos[campo];
    }
    const texto = campo
      .replace(/^id_/, '')
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\p{L}+/gu, (palabra) => TILDES_CAMPO_HISTORIAL[palabra] ?? palabra);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  private dateTimeText(value: string | null): string {
    if (!value) {
      return 'Sin fecha';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return formatDate(value);
    }

    return formatearFechaHora(date);
  }

  private async fetchLatestByContrato(
    table:
      | 'remuneracion'
      | 'prevision'
      | 'salud_trabajador'
      | 'contrato_centro_costo'
      | 'semana_corrida'
      | 'zona_extrema'
      | 'apv'
      | 'cuenta2_afp',
    contratoId: number,
    orderColumn: string,
  ): Promise<unknown | null> {
    const { data, error } = await this.supabase
      .from(table)
      .select('*')
      .eq('id_contrato', contratoId)
      .order(orderColumn, { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw buildRepositoryError('No fue posible cargar un bloque de la ficha.', error.message);
    }

    return data;
  }

  private mapFichaFormValue(
    persona: PersonaRow,
    contrato: ContratoRow | null,
    remuneracion: RemuneracionRow | null,
    prevision: PrevisionRow | null,
    salud: SaludTrabajadorRow | null,
    cuenta: CuentaFicha | null,
    centroCosto: FilaCentroCosto | null,
    semanaCorrida: SemanaCorridaRow | null,
    zonaExtrema: ZonaExtremaRow | null,
    apv: ApvRow | null,
    cuenta2: Cuenta2AfpRow | null,
    condicionesTrabajador: CondicionTrabajadorPersistida[],
    opciones?: OpcionesLecturaFicha,
  ): EmpleadoFichaDetalle['formValue'] {
    const sinDef = opciones?.sinDefaultsLecturaBorrador === true;
    const fechaContratoPorDefecto = opciones?.soloGuardado ? null : contrato?.fecha_inicio;

    return {
      datosPersonales: {
        rut: formatRutParts({ rut: persona.rut, dv: persona.dv }),
        nombres: persona.nombres,
        apellidoPaterno: persona.apellido_paterno,
        apellidoMaterno: persona.apellido_materno ?? '',
        fechaNacimiento: persona.fecha_nacimiento,
        sexo: sinDef ? (persona.sexo ?? null) : (persona.sexo ?? 'F'),
        pasaporte: persona.pasaporte ?? '',
        idPais: persona.id_pais,
        estadoCivil: sinDef ? (persona.estado_civil ?? null) : (persona.estado_civil ?? 'SOLTERO'),
      },
      contacto: {
        email: persona.email ?? '',
        telefono: persona.telefono ?? '',
        direccion: persona.direccion ?? '',
        numeroDireccion: persona.numero_direccion ?? '',
        departamentoDireccion: persona.departamento_direccion ?? '',
        observacionesDireccion: persona.observaciones_direccion ?? '',
        idComuna: persona.id_comuna,
      },
      contrato: {
        relacionLaboral: contrato?.relacion_laboral ?? 'CONTRATO',
        idSucursal: contrato?.id_sucursal ?? null,
        idDepartamentoEmpresa: contrato?.id_departamento_empresa ?? null,
        idCentroCosto: centroCosto?.id_centro_costo ?? null,
        cargo: contrato?.cargo ?? '',
        fechaContrato: contrato?.fecha_contrato ?? fechaContratoPorDefecto ?? '',
        tipoContrato: sinDef
          ? (contrato?.codigo_tipo_contrato ?? null)
          : (contrato?.codigo_tipo_contrato ?? 'INDEFINIDO'),
        idTipoTrabajador: contrato?.id_tipo_trabajador ?? null,
        idTipoJornada: contrato?.id_tipo_jornada ?? null,
        seguroCesantia: contrato?.seguro_cesantia ?? true,
        excluidoLimiteJornada: contrato?.excluido_limite_jornada ?? false,
        causalExclusionJornada: contrato?.causal_exclusion_jornada ?? null,
        justificacionExclusionJornada: contrato?.justificacion_exclusion_jornada ?? '',
        tipoTrabajoPesado: contrato?.tipo_trabajo_pesado ?? null,
        casaParticularModalidad: contrato?.casa_particular_modalidad ?? null,
        casaParticularLabores: contrato?.casa_particular_labores ?? '',
        casaParticularDomicilioEspecifico: contrato?.casa_particular_domicilio_especifico ?? '',
        casaParticularAsistenciaCuidado: contrato?.casa_particular_asistencia_cuidado ?? false,
        casaParticularRegistroDtEstado: contrato?.casa_particular_registro_dt_estado ?? null,
        casaParticularRegistroDtFecha: contrato?.casa_particular_registro_dt_fecha ?? '',
        casaParticularRegistroDtFolio: contrato?.casa_particular_registro_dt_folio ?? '',
        fechaIngreso: contrato?.fecha_inicio ?? '',
        fechaTermino: contrato?.fecha_termino ?? '',
        indefinidoDesde: contrato?.indefinido_desde ?? '',
        causalTerminoLre: contrato?.causal_termino_lre ?? null,
        sueldoBase: remuneracion?.sueldo_base ?? null,
        idMoneda: remuneracion?.id_moneda ?? null,
        sueldoVariable: remuneracion?.sueldo_variable ?? false,
        horasSemanales: remuneracion?.horas_semanales ?? null,
        diasSemanales: remuneracion?.dias_semanales ?? null,
        distribucionJornada: remuneracion?.distribucion_jornada ?? '',
        tiempoColacionMinutos: remuneracion?.tiempo_colacion_minutos ?? null,
        tipoGratificacion: sinDef
          ? (remuneracion?.tipo_gratificacion ?? null)
          : (remuneracion?.tipo_gratificacion ?? 'LEGAL_ART_50'),
        gratificacionProporcional: remuneracion?.gratificacion_proporcional ?? false,
        semanaCorridaActiva: semanaCorrida?.activa ?? remuneracion?.semana_corrida_activa ?? false,
        semanaCorridaDiasLaborables: semanaCorrida?.dias_laborables ?? [],
        zonaExtremaActiva: zonaExtrema !== null || (remuneracion?.zona_extrema_activa ?? false),
        zonaExtremaTerritorio: zonaExtrema?.territorio ?? '',
        zonaExtremaPorcentaje: zonaExtrema?.porcentaje ?? null,
        estado: resumenEstadoDesdePersona(persona.estado),
        cargas: persona.cargas ?? 0,
        cargasMaternales: persona.cargas_maternales ?? 0,
        cargasInvalidas: persona.cargas_invalidas ?? 0,
        idTramoCarga: persona.id_tramo_carga,
      },
      perfilLaboral: this.mapCondicionesTrabajadorFormValue(
        condicionesTrabajador,
        contrato?.fecha_inicio ?? new Date().toISOString().slice(0, 10),
      ),
      previsionSalud: {
        tipoRegimenPrevisional: prevision?.tipo_prevision ?? null,
        idAfp: prevision?.id_afp ?? null,
        idMonedaCuenta2: cuenta2?.id_moneda ?? null,
        valorCuenta2: cuenta2?.monto ?? null,
        idEntidadPrevisionalIps: prevision?.id_entidad_previsional_ips ?? null,
        idExCajaPrevisional: prevision?.id_ex_caja_previsional ?? null,
        idRegimenExCaja: prevision?.id_regimen_ex_caja ?? null,
        nombreExCaja: prevision?.nombre_ex_caja ?? '',
        regimenExCaja: prevision?.regimen_ex_caja ?? '',
        tasaExCaja: prevision?.tasa_ex_caja ?? null,
        idSalud: salud?.id_salud ?? null,
        idMonedaPlan: salud?.id_moneda_plan ?? null,
        valorPlan: salud?.valor_plan ?? null,
        adicionalAugeGes: salud?.adicional_auge_ges ?? null,
        tieneApv: apv !== null,
        idInstitucionApv: apv?.id_institucion_apv ?? null,
        idMonedaApv: apv?.id_moneda ?? null,
        montoApv: apv?.monto ?? null,
        idFormaPagoApv: apv?.id_forma_pago_apv ?? null,
        regimenApv: apv?.regimen_tributario ?? null,
        depositoConvenidoApvi: apv?.deposito_convenido_apvi ?? null,
      },
      bancario: {
        idBanco: cuenta?.id_banco ?? null,
        idTipoCuentaBancaria: cuenta?.id_tipo_cuenta_bancaria ?? null,
        numeroCuenta: cuenta?.numero_cuenta ?? '',
      },
    };
  }

  private async ensureContratoId(
    personaId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<number> {
    const { data, error } = await this.supabase
      .from('contrato')
      .select('id_contrato')
      .eq('id_persona', personaId)
      .order('id_contrato', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw buildRepositoryError('No fue posible validar el contrato de la ficha.', error.message);
    }

    if (data?.id_contrato) {
      return data.id_contrato;
    }

    const empresaId = await this.obtenerEmpresaIdParaContrato();
    return this.insertarContrato(payload, personaId, empresaId);
  }

  private async actualizarPersonaDesdePayload(
    personaId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    assertPayloadIdentificacionValida(payload);
    const rut = formatRutPartsFromInput(payload.rut);
    const { error } = await this.supabase
      .from('persona')
      .update({
        rut: rut.rut,
        dv: rut.dv,
        nombres: payload.nombres.trim(),
        apellido_paterno: payload.apellidoPaterno.trim(),
        apellido_materno: payload.apellidoMaterno.trim() || null,
        fecha_nacimiento: payload.fechaNacimiento,
        sexo: payload.sexo,
        estado_civil: payload.estadoCivil,
        id_pais: payload.idPais,
        email: payload.email.trim(),
        telefono: payload.telefono.trim(),
        pasaporte: payload.pasaporte,
        id_comuna: payload.idComuna,
        direccion: payload.direccion.trim(),
        numero_direccion: payload.numeroDireccion,
        departamento_direccion: payload.departamentoDireccion,
        observaciones_direccion: payload.observacionesDireccion,
        id_tramo_carga: payload.idTramoCarga,
        cargas: payload.cargas,
        cargas_maternales: payload.cargasMaternales,
        cargas_invalidas: payload.cargasInvalidas,
      })
      .eq('id_persona', personaId);

    if (error) {
      throw buildRepositoryError('No fue posible guardar los datos generales.', error.message);
    }
  }

  /** Las cargas viven en `persona`, pero se editan junto con el contrato. */
  private async actualizarCargasDesdePayload(
    personaId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const { error } = await this.supabase
      .from('persona')
      .update({
        id_tramo_carga: payload.idTramoCarga,
        cargas: payload.cargas,
        cargas_maternales: payload.cargasMaternales,
        cargas_invalidas: payload.cargasInvalidas,
      })
      .eq('id_persona', personaId);

    if (error) {
      throw buildRepositoryError('No fue posible guardar las cargas familiares.', error.message);
    }
  }

  private async actualizarContratoDesdePayload(
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const data: TablesUpdate<'contrato'> = {
      relacion_laboral: payload.relacionLaboral,
      id_sucursal: payload.idSucursal,
      id_departamento_empresa: payload.idDepartamentoEmpresa,
      id_tipo_trabajador: payload.idTipoTrabajador,
      id_tipo_jornada: payload.idTipoJornada,
      codigo_tipo_contrato: payload.tipoContrato,
      cargo: payload.cargo.trim(),
      seguro_cesantia: payload.seguroCesantia,
      excluido_limite_jornada: payload.excluidoLimiteJornada,
      causal_exclusion_jornada: payload.excluidoLimiteJornada
        ? payload.causalExclusionJornada
        : null,
      justificacion_exclusion_jornada: payload.excluidoLimiteJornada
        ? payload.justificacionExclusionJornada
        : null,
      tipo_trabajo_pesado: payload.tipoTrabajoPesado,
      casa_particular_modalidad: payload.tipoContrato === 'CASA_PARTICULAR'
        ? payload.casaParticularModalidad
        : null,
      casa_particular_labores: payload.tipoContrato === 'CASA_PARTICULAR'
        ? payload.casaParticularLabores
        : null,
      casa_particular_domicilio_especifico: payload.tipoContrato === 'CASA_PARTICULAR'
        ? payload.casaParticularDomicilioEspecifico
        : null,
      casa_particular_asistencia_cuidado: payload.tipoContrato === 'CASA_PARTICULAR'
        ? payload.casaParticularAsistenciaCuidado
        : false,
      casa_particular_registro_dt_estado: payload.tipoContrato === 'CASA_PARTICULAR'
        ? payload.casaParticularRegistroDtEstado
        : null,
      casa_particular_registro_dt_fecha: payload.tipoContrato === 'CASA_PARTICULAR'
        ? payload.casaParticularRegistroDtFecha
        : null,
      casa_particular_registro_dt_folio: payload.tipoContrato === 'CASA_PARTICULAR'
        ? payload.casaParticularRegistroDtFolio
        : null,
      fecha_inicio: payload.fechaIngreso,
      fecha_contrato: payload.fechaContrato,
      fecha_termino: payload.fechaTermino,
      indefinido_desde: payload.indefinidoDesde,
      causal_termino_lre: payload.fechaTermino ? payload.causalTerminoLre : null,
    };

    const { error } = await this.supabase
      .from('contrato')
      .update(data)
      .eq('id_contrato', contratoId);

    if (error) {
      throw buildRepositoryError('No fue posible guardar los datos laborales.', error.message);
    }
  }

  private async upsertRemuneracionDesdePayload(
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const current = (await this.fetchLatestByContrato(
      'remuneracion',
      contratoId,
      'id_remuneracion',
    )) as RemuneracionRow | null;
    const data = buildRemuneracionInsert(payload, contratoId);
    const result = current
      ? await this.supabase
          .from('remuneracion')
          .update(data)
          .eq('id_remuneracion', current.id_remuneracion)
      : await this.supabase.from('remuneracion').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar la remuneración.', result.error.message);
    }
  }

  private async upsertPrevisionDesdePayload(
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const current = (await this.fetchLatestByContrato(
      'prevision',
      contratoId,
      'id_prevision',
    )) as PrevisionRow | null;
    const data = buildPrevisionInsert(payload, contratoId);
    const result = current
      ? await this.supabase.from('prevision').update(data).eq('id_prevision', current.id_prevision)
      : await this.supabase.from('prevision').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar la previsión.', result.error.message);
    }
  }

  private async upsertSaludDesdePayload(
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const data = buildSaludTrabajadorInsert(payload, contratoId);
    const current = (await this.fetchLatestByContrato(
      'salud_trabajador',
      contratoId,
      'id_salud_trabajador',
    )) as SaludTrabajadorRow | null;

    if (!data) {
      if (current) {
        await this.supabase
          .from('salud_trabajador')
          .delete()
          .eq('id_salud_trabajador', current.id_salud_trabajador);
      }
      return;
    }

    const result = current
      ? await this.supabase
          .from('salud_trabajador')
          .update(data)
          .eq('id_salud_trabajador', current.id_salud_trabajador)
      : await this.supabase.from('salud_trabajador').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar los datos de salud.', result.error.message);
    }
  }

  private async upsertCuentaBancariaDesdePayload(
    personaId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const { data: current, error } = await this.supabase
      .from('cuenta_bancaria')
      .select('*')
      .eq('id_persona', personaId)
      .order('id_cuenta', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw buildRepositoryError('No fue posible validar la cuenta bancaria.', error.message);
    }

    const data = buildCuentaBancariaInsert(payload, personaId);
    const result = current
      ? await this.supabase.from('cuenta_bancaria').update(data).eq('id_cuenta', current.id_cuenta)
      : await this.supabase.from('cuenta_bancaria').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar los datos de pago.', result.error.message);
    }
  }

  private async upsertContratoCentroCostoDesdePayload(
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const current = (await this.fetchLatestByContrato(
      'contrato_centro_costo',
      contratoId,
      'id_contrato_centro_costo',
    )) as { id_contrato_centro_costo: number } | null;
    const data = buildContratoCentroCostoInsert(payload, contratoId);

    if (!data) {
      return;
    }

    const result = current
      ? await this.supabase
          .from('contrato_centro_costo')
          .update(data)
          .eq('id_contrato_centro_costo', current.id_contrato_centro_costo)
      : await this.supabase.from('contrato_centro_costo').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar el centro de costo.', result.error.message);
    }
  }

  private async upsertSemanaCorridaDesdePayload(
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const data = buildSemanaCorridaInsert(payload, contratoId);
    const current = (await this.fetchLatestByContrato(
      'semana_corrida',
      contratoId,
      'id_semana_corrida',
    )) as SemanaCorridaRow | null;

    if (!data) {
      if (current) {
        await this.supabase
          .from('semana_corrida')
          .delete()
          .eq('id_semana_corrida', current.id_semana_corrida);
      }
      return;
    }

    const result = current
      ? await this.supabase
          .from('semana_corrida')
          .update(data)
          .eq('id_semana_corrida', current.id_semana_corrida)
      : await this.supabase.from('semana_corrida').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar semana corrida.', result.error.message);
    }
  }

  private async upsertZonaExtremaDesdePayload(
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const data = buildZonaExtremaInsert(payload, contratoId);
    const current = (await this.fetchLatestByContrato(
      'zona_extrema',
      contratoId,
      'id_zona_extrema',
    )) as ZonaExtremaRow | null;

    if (!data) {
      if (current) {
        await this.supabase
          .from('zona_extrema')
          .delete()
          .eq('id_zona_extrema', current.id_zona_extrema);
      }
      return;
    }

    const result = current
      ? await this.supabase
          .from('zona_extrema')
          .update(data)
          .eq('id_zona_extrema', current.id_zona_extrema)
      : await this.supabase.from('zona_extrema').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar zona extrema.', result.error.message);
    }
  }

  private async upsertCuenta2DesdePayload(
    contratoId: number,
    payload: CrearEmpleadoPayload,
  ): Promise<void> {
    const data = buildCuenta2AfpInsert(payload, contratoId);
    const current = (await this.fetchLatestByContrato(
      'cuenta2_afp',
      contratoId,
      'id_cuenta2_afp',
    )) as Cuenta2AfpRow | null;

    if (!data) {
      if (current) {
        await this.supabase.from('cuenta2_afp').delete().eq('id_cuenta2_afp', current.id_cuenta2_afp);
      }
      return;
    }

    const result = current
      ? await this.supabase
          .from('cuenta2_afp')
          .update(data)
          .eq('id_cuenta2_afp', current.id_cuenta2_afp)
      : await this.supabase.from('cuenta2_afp').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar Cuenta 2.', result.error.message);
    }
  }

  private async upsertApvDesdePayload(contratoId: number, payload: CrearEmpleadoPayload): Promise<void> {
    const data = buildApvInsert(payload, contratoId);
    const current = (await this.fetchLatestByContrato('apv', contratoId, 'id_apv')) as ApvRow | null;

    if (!data) {
      if (current) {
        await this.supabase.from('apv').delete().eq('id_apv', current.id_apv);
      }
      return;
    }

    const result = current
      ? await this.supabase.from('apv').update(data).eq('id_apv', current.id_apv)
      : await this.supabase.from('apv').insert(data);

    if (result.error) {
      throw buildRepositoryError('No fue posible guardar APVI.', result.error.message);
    }
  }

  /** Quien ingresó siendo menor puede ser adulto en el período: lo dice su perfil, no el ingreso. */
  private async perfilSiIngresoMenor(
    personaId: number,
    payload: CrearEmpleadoPayload,
    periodoYm: string | null,
  ): Promise<PerfilLaboralPersona | null> {
    if (!periodoYm || snapshotValidacionDesdePayload(payload).perfilLaboralMenorEdad !== true) {
      return null;
    }
    return this.obtenerPerfilLaboralPersona(personaId, periodoYm);
  }

  private async recalcularEstadoFicha(
    personaId: number,
    payload: CrearEmpleadoPayload,
    periodoYm: string | null,
  ): Promise<void> {
    const pasos = await this.fetchPasosAltaAvanzada([personaId]);
    // Los datos ya se guardaron: si el perfil no se puede leer, se evalúa sin él (falla cerrado).
    const perfilLaboralRpc = await this.perfilSiIngresoMenor(personaId, payload, periodoYm).catch(
      () => null,
    );
    const evaluacion = evaluarCompletitudYAptitudEmpleado({
      payload,
      pasoAltaAvanzada: pasos.get(personaId) ?? null,
      perfilLaboralRpc,
    });

    if (payload.relacionLaboral === 'HONORARIOS') {
      const { error } = await this.supabase
        .from('persona')
        .update({
          estado_ficha: evaluacion.estadoFicha,
          apto_para_remuneraciones: false,
        })
        .eq('id_persona', personaId);

      if (error) {
        throw buildRepositoryError('No fue posible recalcular el estado de ficha.', error.message);
      }
      return;
    }

    if (evaluacion.aptoParaRemuneraciones) {
      return;
    }

    const { error } = await this.supabase
      .from('persona')
      .update({
        estado_ficha: 'INCOMPLETO',
        apto_para_remuneraciones: false,
      })
      .eq('id_persona', personaId);

    if (error) {
      throw buildRepositoryError('No fue posible recalcular el estado de ficha.', error.message);
    }
  }

  private async fetchPersonaEstadoValidacion(personaId: number): Promise<Pick<
    PersonaRow,
    | 'id_persona'
    | 'estado'
    | 'estado_ficha'
    | 'apto_para_remuneraciones'
    | 'fecha_activacion'
    | 'paso_alta_avanzada'
  > | null> {
    const { data, error } = await this.supabase
      .from('persona')
      .select(
        'id_persona,estado,estado_ficha,apto_para_remuneraciones,fecha_activacion,paso_alta_avanzada',
      )
      .eq('id_persona', personaId)
      .maybeSingle();

    if (error) {
      throw buildRepositoryError('No fue posible leer el estado de la ficha.', error.message);
    }

    return data;
  }

  private async fetchMonedaContratoPorContrato(
    contractIds: Array<number | null>,
  ): Promise<Map<number, string>> {
    const normalizedIds = contractIds.filter((id): id is number => typeof id === 'number');

    if (normalizedIds.length === 0) {
      return new Map<number, string>();
    }

    const { data, error } = await leerPorBloques(normalizedIds, (bloque, desde, hasta) =>
      this.supabase
        .from('remuneracion')
        .select('id_contrato, id_remuneracion, moneda(codigo)')
        .in('id_contrato', bloque)
        .order('id_remuneracion', { ascending: false })
        .range(desde, hasta),
    );

    if (error) {
      throw buildRepositoryError(
        'No fue posible cargar la moneda del contrato de los empleados.',
        error.message,
      );
    }

    const monedas = new Map<number, string>();

    for (const row of data as Array<{
      id_contrato: number;
      moneda: { codigo: string } | null;
    }>) {
      if (!monedas.has(row.id_contrato) && row.moneda?.codigo) {
        monedas.set(row.id_contrato, row.moneda.codigo);
      }
    }

    return monedas;
  }

  /** Departamento del contrato (`departamento_empresa`), distinto del centro de costo. */
  private async fetchDepartamentosEmpresa(
    contractIds: Array<number | null>,
  ): Promise<Map<number, string>> {
    const normalizedIds = contractIds.filter((id): id is number => typeof id === 'number');

    if (normalizedIds.length === 0) {
      return new Map<number, string>();
    }

    const { data, error } = await leerPorBloques(normalizedIds, (bloque, desde, hasta) =>
      this.supabase
        .from('contrato')
        .select('id_contrato, departamento_empresa(nombre)')
        .in('id_contrato', bloque)
        .order('id_contrato')
        .range(desde, hasta),
    );

    if (error) {
      throw buildRepositoryError(
        'No fue posible cargar los departamentos de los empleados.',
        error.message,
      );
    }

    return new Map(
      (data as DepartamentoEmpresaLookupRow[]).flatMap((row) => {
        const nombre = row.departamento_empresa?.nombre?.trim();
        return nombre ? [[row.id_contrato, nombre] as const] : [];
      }),
    );
  }

  /** Nombre del centro de costo por contrato: alimenta `EmpleadoListado.departamento`. */
  private async fetchDepartamentos(
    contractIds: Array<number | null>,
  ): Promise<Map<number, string>> {
    const normalizedIds = contractIds.filter((id): id is number => typeof id === 'number');

    if (normalizedIds.length === 0) {
      return new Map<number, string>();
    }

    const { data, error } = await leerPorBloques(normalizedIds, (bloque, desde, hasta) =>
      this.supabase
        .from('contrato_centro_costo')
        .select('id_contrato, centro_costo(nombre)')
        .in('id_contrato', bloque)
        .order('id_contrato_centro_costo')
        .range(desde, hasta),
    );

    if (error) {
      throw buildRepositoryError(
        'No fue posible cargar los centros de costo de los empleados.',
        error.message,
      );
    }

    const departamentos = new Map<number, string>();

    for (const row of data as CentroCostoLookupRow[]) {
      if (!departamentos.has(row.id_contrato) && row.centro_costo?.nombre) {
        departamentos.set(row.id_contrato, row.centro_costo.nombre);
      }
    }

    return departamentos;
  }
}

function resumenEstadoDesdePersona(value: PersonaRow['estado']): EmpleadoEstado {
  switch (value) {
    case 'BORRADOR':
      return 'borrador';
    case 'ACTIVO':
      return 'activo';
    case 'SUSPENDIDO':
      return 'suspendido';
    case 'INACTIVO':
      return 'inactivo';
    case 'DESVINCULADO':
      return 'desvinculado';
    case 'BLOQUEADO':
      return 'bloqueado';
    case 'EN_PROCESO':
    default:
      return 'en_proceso';
  }
}

function formatRutPartsFromInput(value: string): RutParts {
  const clean = value.replace(/[^0-9kK]/g, '').toUpperCase();
  const dv = clean.slice(-1);
  const rut = clean.slice(0, -1);

  if (!rut || !dv) {
    throw new Error('RUT inválido.');
  }

  return { rut, dv };
}

function tipoContratoLabel(value: string): string {
  const labels: Record<string, string> = {
    INDEFINIDO: 'Indefinido',
    PLAZO_FIJO: 'Plazo fijo',
    OBRA_SERVICIO: 'Obra o servicio',
    CASA_PARTICULAR: 'Casa particular',
  };

  return labels[value] ?? value;
}
