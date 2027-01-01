import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearClp } from '../../../shared/dominio/moneda';
import { CAUSALES_TERMINO_LRE } from '../catalogs/causal-termino-lre.options';
import type { FichaEmpleadoRaw } from '../mappers/empleado-ficha-payload.mapper';
import type { EmpleadoFormCatalogos } from '../models/empleado-catalogos.model';
import type { EmpleadoFichaDetalle } from '../models/empleado-listado.model';
import { CONDICIONES_TRABAJADOR_UI } from '../models/empleado-perfil-laboral.model';
import type { AptitudFicha } from '../rules/empleado-completitud-ficha.rules';
import type { ClaveTabFichaEmpleado } from '../rules/ficha-empleado-presentacion.rules';
import type { PendienteVisible } from '../rules/pendiente-ficha-lugar.rules';
import { requiereSaludEnFicha } from '../rules/sin-prevision.rules';
import { formatearTelefonoChile } from './empleado-telefono';
import { etiquetaEstadoEmpleado } from './tabla-empleados-listado.presenter';
import {
  etiquetaCatalogo as etiqueta,
  tiposContratoConRespaldo,
  montoConMoneda,
  nombreAfp,
  plural,
  unirTextos as unir,
} from './empleado-texto.util';

export type PestanaFicha =
  | 'trabajo'
  | 'prevision'
  | 'pago-contacto'
  | 'vacaciones'
  | 'documentos'
  | 'historial';

export const PESTANAS_FICHA: readonly { id: PestanaFicha; label: string }[] = [
  { id: 'trabajo', label: 'Trabajo' },
  { id: 'prevision', label: 'Previsión' },
  { id: 'pago-contacto', label: 'Pago y contacto' },
  { id: 'vacaciones', label: 'Vacaciones' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historial', label: 'Historial' },
];

/** Dónde se ve y se corrige cada bloque que evalúa la completitud de la ficha. */
export function pestanaDeBloque(bloque: ClaveTabFichaEmpleado): PestanaFicha {
  switch (bloque) {
    case 'laboral':
    case 'remuneracion':
      return 'trabajo';
    case 'prevision':
      return 'prevision';
    case 'historial':
      return 'historial';
    default:
      return 'pago-contacto';
  }
}

/** El tramo de cargas cuenta como remuneración, pero se ve y se edita en Previsión. */
export function pestanaDePendiente({ campos, origen }: PendienteVisible): PestanaFicha {
  return campos.includes('contrato.idTramoCarga')
    ? 'prevision'
    : pestanaDeBloque(origen.claveBloque);
}

export interface CabeceraFicha {
  estado: { texto: string; tono: 'listo' | 'curso' | 'neutro' } | null;
  apellidos: string;
  nombres: string;
  cargo: string;
  rut: string;
  sueldo: string;
  etiquetaSueldo: string;
  contrato: string;
  ingreso: string;
}

/** Quién es, cuánto gana y con qué contrato. Estos datos no se repiten en las pestañas. */
export function cabeceraFicha(
  ficha: EmpleadoFichaDetalle,
  catalogos: EmpleadoFormCatalogos,
  aptitud: AptitudFicha,
  atrasoContrato = '',
): CabeceraFicha {
  const { contrato, datosPersonales } = ficha.valoresGuardados as unknown as FichaEmpleadoRaw;
  const honorarios = contrato.relacionLaboral === 'HONORARIOS';
  const apellidos = [datosPersonales.apellidoPaterno, datosPersonales.apellidoMaterno]
    .map((parte) => (parte ?? '').trim())
    .filter(Boolean)
    .join(' ');
  const nombres = (datosPersonales.nombres ?? '').trim();
  const cargo = (contrato.cargo ?? '').trim();
  const ingreso = fecha(contrato.fechaIngreso);
  const verbo = estaEnAlta(ficha)
    ? 'Ingreso el'
    : ['inactivo', 'desvinculado'].includes(ficha.estado)
      ? 'Ingresó el'
      : 'Desde el';

  return {
    estado: estadoCabecera(ficha, aptitud, atrasoContrato),
    apellidos: apellidos && nombres ? apellidos : '',
    nombres: apellidos && nombres ? nombres : ficha.nombre,
    cargo: /^sin cargo$/i.test(cargo) || !cargo ? 'Sin cargo' : cargo,
    rut: ficha.rut,
    sueldo: montoConMoneda(contrato.sueldoBase, contrato.idMoneda, catalogos.monedas) || 'Sin dato',
    etiquetaSueldo: honorarios ? 'Monto bruto' : 'Sueldo base',
    contrato: honorarios
      ? 'Honorarios'
      : etiqueta(tiposContratoConRespaldo(catalogos.tiposContrato), contrato.tipoContrato) ||
        'Sin tipo de contrato',
    ingreso: ingreso ? `${verbo} ${ingreso}` : 'Sin fecha de ingreso',
  };
}

function estaEnAlta(ficha: EmpleadoFichaDetalle): boolean {
  return (
    ficha.pasoAltaAvanzada !== null ||
    ficha.estado === 'borrador' ||
    ficha.estadoFicha === 'BORRADOR'
  );
}

/** Con pendientes no dice nada: lo cuentan las pestañas. */
function estadoCabecera(
  ficha: EmpleadoFichaDetalle,
  aptitud: AptitudFicha,
  atrasoContrato: string,
): CabeceraFicha['estado'] {
  if (estaEnAlta(ficha)) return { texto: 'En alta', tono: 'curso' };
  if (ficha.estado !== 'activo' && ficha.estado !== 'en_proceso') {
    return { texto: etiquetaEstadoEmpleado(ficha.estado), tono: 'neutro' };
  }
  switch (aptitud) {
    case 'apta':
      return atrasoContrato
        ? { texto: atrasoContrato, tono: 'curso' }
        : { texto: 'Al día', tono: 'listo' };
    case 'por_validar':
      return { texto: 'Por validar', tono: 'neutro' };
    case 'no_aplica':
      return { texto: 'Fuera de la nómina', tono: 'neutro' };
    case 'no_apta':
      return ficha.estado === 'en_proceso' ? { texto: 'En proceso', tono: 'curso' } : null;
  }
}

export interface DatoFicha {
  etiqueta: string;
  valor: string;
  detalle?: string;
  /** Dato que la ficha necesita y no tiene. */
  vacio?: boolean;
  /** En vez del dato se muestra qué le falta. `valor` es lo que dice hoy, si dice algo. */
  pendiente?: PendienteVisible;
}

export interface BloqueFicha {
  titulo: string;
  datos: DatoFicha[];
}

/** Un lugar de la pestaña: los controles que resume y su dato, si hay algo que mostrar. */
interface Fila {
  campos: readonly string[];
  dato: DatoFicha | null;
}

interface Grupo {
  titulo: string;
  filas: Fila[];
  /** Controles sin dato propio: su pendiente va al inicio del grupo. */
  sinDato: readonly string[];
}

const NADA: Fila = { campos: [], dato: null };

const DIAS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** Dato que siempre se muestra: si falta, lo dice. */
function esencial(
  etiquetaDato: string,
  valor: string | null | undefined,
  detalle: string,
  ...campos: string[]
): Fila {
  const texto = (valor ?? '').trim();
  return {
    campos,
    dato: texto
      ? { etiqueta: etiquetaDato, valor: texto, ...(detalle ? { detalle } : {}) }
      : { etiqueta: etiquetaDato, valor: 'Sin dato', vacio: true },
  };
}

/** Dato que solo se muestra cuando existe. */
function opcional(
  etiquetaDato: string,
  valor: string | null | undefined,
  detalle: string,
  ...campos: string[]
): Fila {
  return valor?.trim() ? esencial(etiquetaDato, valor, detalle, ...campos) : { campos, dato: null };
}

function grupo(titulo: string, filas: Fila[], sinDato: readonly string[] = []): Grupo {
  return { titulo, filas, sinDato };
}

/**
 * Lo guardado en la ficha, en el orden en que se consulta. No usa el formulario ni sus valores por
 * defecto. Cada pendiente ocupa el lugar de su dato; sin uno, va al inicio de su grupo.
 */
export function bloquesFicha(
  pestana: PestanaFicha,
  ficha: EmpleadoFichaDetalle,
  catalogos: EmpleadoFormCatalogos,
  pendientes: readonly PendienteVisible[] = [],
): BloqueFicha[] {
  const raw = ficha.valoresGuardados as unknown as FichaEmpleadoRaw;
  const armar: Record<PestanaFicha, () => Grupo[]> = {
    trabajo: () => gruposTrabajo(raw, catalogos),
    prevision: () => gruposPrevision(raw, catalogos),
    'pago-contacto': () => gruposPagoContacto(raw, catalogos),
    // Vienen de otras tablas, no de los datos de la ficha.
    vacaciones: () => [],
    documentos: () => [],
    historial: () => [],
  };
  return ubicarPendientes(armar[pestana](), pendientes).filter(({ datos }) => datos.length > 0);
}

function ubicarPendientes(
  grupos: readonly Grupo[],
  pendientes: readonly PendienteVisible[],
): BloqueFicha[] {
  const porUbicar = new Set(pendientes);
  const cubre = (campos: readonly string[], pendiente: PendienteVisible) =>
    campos.some((campo) => pendiente.campos.includes(campo));

  const bloques = grupos.map(({ titulo, filas }) => ({
    titulo,
    datos: filas.flatMap(({ campos, dato }) => {
      const delDato = pendientes.filter((pendiente) => cubre(campos, pendiente));
      if (delDato.length === 0) return dato ? [dato] : [];
      const nuevos = delDato.filter((pendiente) => porUbicar.delete(pendiente));
      const valor = dato && !dato.vacio ? dato.valor : '';
      // Otro dato del mismo pendiente: se conserva solo si dice algo.
      if (nuevos.length === 0) return valor && dato ? [dato] : [];
      return nuevos.map((pendiente, i): DatoFicha => ({
        etiqueta: pendiente.titulo,
        valor: i === 0 ? valor : '',
        pendiente,
      }));
    }),
  }));

  // Ninguno se pierde: sin grupo conocido, va al primero.
  for (const pendiente of [...porUbicar].reverse()) {
    const lugar = grupos.findIndex(({ sinDato }) => cubre(sinDato, pendiente));
    bloques[Math.max(lugar, 0)]?.datos.unshift({
      etiqueta: pendiente.titulo,
      valor: '',
      pendiente,
    });
  }
  return bloques;
}

function gruposTrabajo(
  raw: FichaEmpleadoRaw,
  catalogos: EmpleadoFormCatalogos,
): Grupo[] {
  const { contrato, perfilLaboral } = raw;
  const honorarios = contrato.relacionLaboral === 'HONORARIOS';
  const horas = contrato.horasSemanales;
  const dias = contrato.diasSemanales;
  const causal = CAUSALES_TERMINO_LRE.find(({ value }) => value === contrato.causalTerminoLre);
  const declaradas = CONDICIONES_TRABAJADOR_UI.filter(
    ({ controlName }) => perfilLaboral[controlName],
  );

  return [
    grupo(
      'Puesto',
      [
        esencial(
          'Departamento',
          etiqueta(catalogos.departamentos, contrato.idDepartamentoEmpresa),
          '',
        ),
        opcional(
          'Sucursal',
          etiqueta(catalogos.sucursales, contrato.idSucursal),
          '',
          'contrato.idSucursal',
        ),
        opcional('Centro de costo', etiqueta(catalogos.centrosCosto, contrato.idCentroCosto), ''),
        opcional(
          'Tipo de trabajador',
          etiqueta(catalogos.tiposTrabajador, contrato.idTipoTrabajador),
          '',
          'contrato.idTipoTrabajador',
        ),
      ],
      ['contrato.cargo'],
    ),
    grupo(
      'Contrato',
      [
        opcional(
          'Término',
          fecha(contrato.fechaTermino),
          causal?.label ?? '',
          'contrato.fechaTermino',
        ),
        ...(contrato.indefinidoDesde
          ? [
              opcional(
                'Indefinido desde',
                fecha(contrato.indefinidoDesde),
                '',
                'contrato.indefinidoDesde',
              ),
            ]
          : []),
        opcional('Fecha del contrato', fecha(contrato.fechaContrato), '', 'contrato.fechaContrato'),
        ...(honorarios
          ? []
          : [esencial('Seguro de cesantía', contrato.seguroCesantia ? 'Sí' : 'No', '')]),
      ],
      [
        'contrato.tipoContrato',
        'contrato.fechaIngreso',
        'contrato.casaParticularModalidad',
        'contrato.casaParticularLabores',
        'contrato.casaParticularDomicilioEspecifico',
        'contrato.casaParticularRegistroDtEstado',
        'contrato.casaParticularRegistroDtFecha',
        'contrato.casaParticularRegistroDtFolio',
      ],
    ),
    grupo(
      'Jornada',
      honorarios
        ? []
        : [
            contrato.excluidoLimiteJornada
              ? esencial(
                  'Horas',
                  'Sin límite de horas (art. 22)',
                  '',
                  'contrato.horasSemanales',
                  'contrato.diasSemanales',
                  'contrato.excluidoLimiteJornada',
                )
              : esencial(
                  'Horas',
                  horas
                    ? `${plural(horas, 'hora', 'horas')}${dias ? ` en ${plural(dias, 'día', 'días')}` : ' a la semana'}`
                    : '',
                  '',
                  'contrato.horasSemanales',
                  'contrato.diasSemanales',
                ),
            opcional(
              'Trabajo pesado',
              contrato.tipoTrabajoPesado === 'PESADO'
                ? 'Sí'
                : contrato.tipoTrabajoPesado === 'MENOS_PESADO'
                  ? 'Menos pesado'
                  : '',
              '',
              'contrato.tipoTrabajoPesado',
            ),
            opcional(
              'Distribución',
              contrato.distribucionJornada,
              '',
              'contrato.distribucionJornada',
            ),
            opcional(
              'Tipo de jornada',
              etiqueta(catalogos.tiposJornada, contrato.idTipoJornada),
              '',
              'contrato.idTipoJornada',
            ),
            opcional(
              'Colación',
              contrato.tiempoColacionMinutos ? `${contrato.tiempoColacionMinutos} minutos` : '',
              '',
            ),
          ],
      ['contrato.causalExclusionJornada', 'contrato.justificacionExclusionJornada'],
    ),
    grupo(
      honorarios ? 'Monto' : 'Sueldo',
      honorarios
        ? []
        : [
            opcional(
              'Gratificación',
              etiqueta(catalogos.tiposGratificacion, contrato.tipoGratificacion),
              contrato.gratificacionProporcional ? 'Tope proporcional a la jornada' : '',
            ),
            opcional('Sueldo variable', contrato.sueldoVariable ? 'Sí' : '', ''),
            contrato.zonaExtremaActiva
              ? esencial(
                  'Zona extrema',
                  contrato.zonaExtremaTerritorio,
                  contrato.zonaExtremaPorcentaje
                    ? `${contrato.zonaExtremaPorcentaje.toLocaleString('es-CL')} %`
                    : '',
                  'contrato.zonaExtremaTerritorio',
                  'contrato.zonaExtremaPorcentaje',
                )
              : NADA,
            contrato.semanaCorridaActiva
              ? esencial(
                  'Semana corrida',
                  unir((contrato.semanaCorridaDiasLaborables ?? []).map((dia) => DIAS[dia])),
                  '',
                  'contrato.semanaCorridaDiasLaborables',
                )
              : NADA,
          ],
      ['contrato.sueldoBase', 'contrato.idMoneda'],
    ),
    grupo(
      'Condiciones especiales',
      declaradas.length === 0
        ? []
        : [
            ...declaradas.map(({ label }) => esencial(label, 'Sí', '')),
            opcional(
              'Vigencia',
              unir([
                perfilLaboral.vigenciaInicio && `desde el ${fecha(perfilLaboral.vigenciaInicio)}`,
                perfilLaboral.vigenciaFin && `hasta el ${fecha(perfilLaboral.vigenciaFin)}`,
              ]),
              '',
              'perfilLaboral.vigenciaInicio',
            ),
            {
              campos: ['perfilLaboral.respaldoRegistrado'],
              dato: perfilLaboral.respaldoRegistrado
                ? { etiqueta: 'Respaldo', valor: 'Registrado' }
                : { etiqueta: 'Respaldo', valor: 'Pendiente', vacio: true },
            },
            opcional('Observación', perfilLaboral.observacion, '', 'perfilLaboral.observacion'),
          ],
      [
        'perfilLaboral.trabajadorAdolescenteProtegido',
        'perfilLaboral.vigenciaInicio',
        'perfilLaboral.respaldoRegistrado',
        'perfilLaboral.observacion',
      ],
    ),
  ];
}

function gruposPrevision(raw: FichaEmpleadoRaw, catalogos: EmpleadoFormCatalogos): Grupo[] {
  const { contrato, previsionSalud: prevision } = raw;
  if (contrato.relacionLaboral === 'HONORARIOS') {
    return [grupo('Cotizaciones', [esencial('Previsión y salud', 'No aplica a honorarios', '')])];
  }

  const regimen = prevision.tipoRegimenPrevisional;
  const tramo = catalogos.tramosCarga.find(({ value }) => value === contrato.idTramoCarga);
  const salud = catalogos.entidadesSalud.find(({ value }) => value === prevision.idSalud);
  // Fonasa no tiene plan ni adicional GES, aunque la base guarde un monto.
  const esFonasa = /fonasa/i.test(`${salud?.tipo ?? ''} ${salud?.label ?? ''}`);
  const plan = esFonasa
    ? ''
    : montoConMoneda(prevision.valorPlan, prevision.idMonedaPlan, catalogos.monedas);

  return [
    grupo('Cotizaciones', [
      regimen === 'AFP'
        ? esencial(
            'AFP',
            nombreAfp(etiqueta(catalogos.afps, prevision.idAfp)).replace(/^AFP /i, ''),
            '',
            'previsionSalud.idAfp',
          )
        : esencial(
            'Régimen',
            etiqueta(catalogos.tiposRegimenPrevisional, regimen),
            '',
            'previsionSalud.tipoRegimenPrevisional',
          ),
      ...(regimen === 'IPS'
        ? [
            esencial(
              'Entidad',
              etiqueta(catalogos.entidadesPrevisionalesIps, prevision.idEntidadPrevisionalIps),
              '',
              'previsionSalud.idEntidadPrevisionalIps',
            ),
            opcional(
              'Ex caja',
              etiqueta(catalogos.exCajasPrevisionales, prevision.idExCajaPrevisional),
              '',
            ),
            opcional(
              'Régimen de la ex caja',
              etiqueta(catalogos.regimenesExCaja, prevision.idRegimenExCaja),
              '',
            ),
            opcional(
              'Tasa de la ex caja',
              prevision.tasaExCaja ? `${prevision.tasaExCaja.toLocaleString('es-CL')} %` : '',
              '',
            ),
          ]
        : []),
      ...(requiereSaludEnFicha(regimen, raw.perfilLaboral.tecnicoExtranjeroExento)
        ? [
            esencial(
              'Salud',
              etiqueta(catalogos.entidadesSalud, prevision.idSalud),
              plan && `Plan de ${plan}`,
              'previsionSalud.idSalud',
              'previsionSalud.idMonedaPlan',
              'previsionSalud.valorPlan',
            ),
            opcional(
              'Adicional GES',
              prevision.adicionalAugeGes && !esFonasa
                ? `${prevision.adicionalAugeGes.toLocaleString('es-CL')} UF`
                : '',
              '',
              'previsionSalud.adicionalAugeGes',
            ),
          ]
        : []),
      ...(regimen === 'AFP'
        ? [
            opcional(
              'Cuenta 2',
              montoConMoneda(prevision.valorCuenta2, prevision.idMonedaCuenta2, catalogos.monedas),
              '',
              'previsionSalud.idMonedaCuenta2',
              'previsionSalud.valorCuenta2',
            ),
          ]
        : []),
    ]),
    grupo('Familia', [
      esencial(
        'Cargas familiares',
        contrato.cargas ? plural(contrato.cargas, 'carga', 'cargas') : 'Sin cargas',
        contrato.cargas && tramo?.tramo
          ? unir([
              `Tramo ${tramo.tramo}`,
              tramo.valor !== null && `${formatearClp(tramo.valor)} por carga`,
              !!contrato.cargasMaternales &&
                plural(contrato.cargasMaternales, 'maternal', 'maternales'),
              !!contrato.cargasInvalidas &&
                plural(contrato.cargasInvalidas, 'inválida', 'inválidas'),
            ])
          : '',
        'contrato.idTramoCarga',
      ),
    ]),
    grupo(
      'Ahorro voluntario (APVI)',
      regimen === 'AFP' && prevision.tieneApv
        ? [
            esencial(
              'Institución',
              etiqueta(catalogos.institucionesApv, prevision.idInstitucionApv),
              '',
              'previsionSalud.idInstitucionApv',
            ),
            esencial(
              'Aporte',
              montoConMoneda(prevision.montoApv, prevision.idMonedaApv, catalogos.monedas),
              '',
              'previsionSalud.idMonedaApv',
              'previsionSalud.montoApv',
            ),
            esencial(
              'Forma de pago',
              etiqueta(catalogos.formasPagoApv, prevision.idFormaPagoApv),
              '',
              'previsionSalud.idFormaPagoApv',
            ),
            opcional(
              'Régimen tributario',
              prevision.regimenApv ? `Régimen ${prevision.regimenApv}` : '',
              '',
              'previsionSalud.regimenApv',
            ),
            opcional(
              'Depósito convenido',
              prevision.depositoConvenidoApvi ? formatearClp(prevision.depositoConvenidoApvi) : '',
              '',
              'previsionSalud.depositoConvenidoApvi',
            ),
          ]
        : [],
    ),
  ];
}

function gruposPagoContacto(raw: FichaEmpleadoRaw, catalogos: EmpleadoFormCatalogos): Grupo[] {
  const { bancario, contacto, datosPersonales: personal } = raw;
  const numero = (bancario.numeroCuenta ?? '').trim();
  // «DRAFT-…» es el número temporal del alta: no es una cuenta.
  const cuenta = /^DRAFT-/i.test(numero) ? '' : numero;

  return [
    grupo('Pago del sueldo', [
      esencial('Banco', etiqueta(catalogos.bancos, bancario.idBanco), '', 'bancario.idBanco'),
      esencial(
        'Cuenta',
        cuenta &&
          `${etiqueta(catalogos.tiposCuentaBancaria, bancario.idTipoCuentaBancaria) || 'Cuenta'} terminada en ${cuenta.slice(-4)}`,
        '',
        'bancario.idTipoCuentaBancaria',
        'bancario.numeroCuenta',
      ),
    ]),
    grupo('Contacto', [
      esencial('Correo', contacto.email, '', 'contacto.email'),
      opcional('Teléfono', formatearTelefonoChile(contacto.telefono), '', 'contacto.telefono'),
      esencial(
        'Dirección',
        unir([
          unirCalle(contacto.direccion, contacto.numeroDireccion),
          contacto.departamentoDireccion,
          etiqueta(catalogos.comunas, contacto.idComuna),
        ]),
        contacto.observacionesDireccion,
        'contacto.idComuna',
      ),
    ]),
    grupo(
      'Datos personales',
      [
        esencial(
          'Nacimiento',
          fecha(personal.fechaNacimiento),
          '',
          'datosPersonales.fechaNacimiento',
        ),
        esencial('Sexo', etiqueta(catalogos.sexos, personal.sexo), '', 'datosPersonales.sexo'),
        esencial(
          'Nacionalidad',
          etiqueta(catalogos.paises, personal.idPais),
          '',
          'datosPersonales.idPais',
        ),
        opcional(
          'Estado civil',
          etiqueta(catalogos.estadosCivil, personal.estadoCivil),
          '',
          'datosPersonales.estadoCivil',
        ),
        opcional('Pasaporte', personal.pasaporte, ''),
      ],
      ['datosPersonales.rut', 'datosPersonales.nombres', 'datosPersonales.apellidoPaterno'],
    ),
  ];
}

function unirCalle(calle: string | null, numero: string | null): string {
  return `${calle ?? ''} ${numero ?? ''}`.trim();
}

function fecha(valor: string | null | undefined): string {
  return valor ? formatearFecha(valor) : '';
}
