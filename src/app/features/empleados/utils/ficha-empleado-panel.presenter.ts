import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearClp } from '../../../shared/dominio/moneda';
import { CAUSALES_TERMINO_LRE } from '../catalogs/causal-termino-lre.options';
import type { FichaEmpleadoRaw } from '../mappers/empleado-ficha-payload.mapper';
import type { EmpleadoFormCatalogos } from '../models/empleado-catalogos.model';
import type {
  EmpleadoFichaDetalle,
  EmpleadoHistorialCambio,
} from '../models/empleado-listado.model';
import { CONDICIONES_TRABAJADOR_UI } from '../models/empleado-perfil-laboral.model';
import type { ClaveTabFichaEmpleado } from '../rules/ficha-empleado-presentacion.rules';
import { formatearTelefonoChile } from './empleado-telefono';
import {
  etiquetaCatalogo as etiqueta,
  tiposContratoConRespaldo,
  montoConMoneda,
  nombreAfp,
  plural,
  unirTextos as unir,
} from './empleado-texto.util';

export type PestanaFicha = 'trabajo' | 'prevision' | 'pago-contacto' | 'vacaciones' | 'historial';

export const PESTANAS_FICHA: readonly { id: PestanaFicha; label: string }[] = [
  { id: 'trabajo', label: 'Trabajo' },
  { id: 'prevision', label: 'Previsión' },
  { id: 'pago-contacto', label: 'Pago y contacto' },
  { id: 'vacaciones', label: 'Vacaciones' },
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

export interface DatoFicha {
  etiqueta: string;
  valor: string;
  detalle?: string;
  /** Dato que la ficha necesita y no tiene. */
  vacio?: boolean;
}

export interface BloqueFicha {
  titulo: string;
  datos: DatoFicha[];
}

type Fila = DatoFicha | null;

const DIAS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** Dato que siempre se muestra: si falta, lo dice. */
function esencial(etiquetaDato: string, valor: string | null | undefined, detalle = ''): DatoFicha {
  const texto = (valor ?? '').trim();
  return texto
    ? { etiqueta: etiquetaDato, valor: texto, ...(detalle ? { detalle } : {}) }
    : { etiqueta: etiquetaDato, valor: 'Sin dato', vacio: true };
}

/** Dato que solo se muestra cuando existe. */
function opcional(etiquetaDato: string, valor: string | null | undefined, detalle = ''): Fila {
  return valor?.trim() ? esencial(etiquetaDato, valor, detalle) : null;
}

function bloque(titulo: string, filas: readonly Fila[]): BloqueFicha {
  return { titulo, datos: filas.filter((fila): fila is DatoFicha => fila !== null) };
}

/** Lo guardado en la ficha, en el orden en que se consulta. No usa el formulario ni sus valores por defecto. */
export function bloquesFicha(
  pestana: PestanaFicha,
  ficha: EmpleadoFichaDetalle,
  catalogos: EmpleadoFormCatalogos,
): BloqueFicha[] {
  const raw = ficha.valoresGuardados as unknown as FichaEmpleadoRaw;
  const bloques: Record<PestanaFicha, () => BloqueFicha[]> = {
    trabajo: () => bloquesTrabajo(raw, catalogos, ficha.departamento),
    prevision: () => bloquesPrevision(raw, catalogos),
    'pago-contacto': () => bloquesPagoContacto(raw, catalogos),
    // Sus datos vienen de Vacaciones, no de la ficha.
    vacaciones: () => [],
    historial: () => [bloque('', ficha.historial.map(filaHistorial))],
  };
  return bloques[pestana]().filter(({ datos }) => datos.length > 0);
}

function filaHistorial(cambio: EmpleadoHistorialCambio): DatoFicha {
  return esencial(cambio.evento, cambio.fecha, unir([cambio.detalle, cambio.usuario]));
}

function bloquesTrabajo(
  raw: FichaEmpleadoRaw,
  catalogos: EmpleadoFormCatalogos,
  departamentoListado: string,
): BloqueFicha[] {
  const { contrato, perfilLaboral } = raw;
  const honorarios = contrato.relacionLaboral === 'HONORARIOS';
  const cargo = contrato.cargo ?? '';
  const horas = contrato.horasSemanales;
  const dias = contrato.diasSemanales;
  const causal = CAUSALES_TERMINO_LRE.find(({ value }) => value === contrato.causalTerminoLre);
  const declaradas = CONDICIONES_TRABAJADOR_UI.filter(
    ({ controlName }) => perfilLaboral[controlName],
  );

  return [
    bloque('', [
      esencial(
        'Departamento',
        // Sin departamento, el listado usa el centro de costo: aquí se muestra lo mismo.
        etiqueta(catalogos.departamentos, contrato.idDepartamentoEmpresa) ||
          departamentoListado.replace(/^sin .*$/i, ''),
      ),
      esencial('Cargo', /^sin cargo$/i.test(cargo.trim()) ? '' : cargo),
      esencial(
        'Contrato',
        honorarios
          ? 'Honorarios'
          : etiqueta(tiposContratoConRespaldo(catalogos.tiposContrato), contrato.tipoContrato),
      ),
      esencial('Ingreso', fecha(contrato.fechaIngreso)),
      opcional('Término', fecha(contrato.fechaTermino), causal?.label),
      esencial(
        honorarios ? 'Monto bruto' : 'Sueldo base',
        montoConMoneda(contrato.sueldoBase, contrato.idMoneda, catalogos.monedas),
      ),
      honorarios
        ? null
        : contrato.excluidoLimiteJornada
          ? esencial('Jornada', 'Sin límite de horas (art. 22)')
          : esencial(
              'Jornada',
              horas ? `${plural(horas, 'hora', 'horas')} a la semana` : '',
              dias ? `En ${plural(dias, 'día', 'días')}` : '',
            ),
    ]),
    bloque('Más del contrato', [
      opcional(
        'Tipo de trabajador',
        etiqueta(catalogos.tiposTrabajador, contrato.idTipoTrabajador),
      ),
      opcional('Tipo de jornada', etiqueta(catalogos.tiposJornada, contrato.idTipoJornada)),
      opcional('Distribución de la jornada', contrato.distribucionJornada),
      opcional(
        'Colación',
        contrato.tiempoColacionMinutos ? `${contrato.tiempoColacionMinutos} minutos` : '',
      ),
      opcional('Sucursal', etiqueta(catalogos.sucursales, contrato.idSucursal)),
      opcional('Centro de costo', etiqueta(catalogos.centrosCosto, contrato.idCentroCosto)),
      opcional('Fecha del contrato', fecha(contrato.fechaContrato)),
      ...(honorarios
        ? []
        : [
            opcional(
              'Gratificación',
              etiqueta(catalogos.tiposGratificacion, contrato.tipoGratificacion),
              contrato.gratificacionProporcional ? 'Proporcional a la jornada' : '',
            ),
            opcional('Sueldo variable', contrato.sueldoVariable ? 'Sí' : ''),
            esencial('Seguro de cesantía', contrato.seguroCesantia ? 'Sí' : 'No'),
          ]),
    ]),
    bloque(
      'Asignaciones',
      honorarios
        ? []
        : [
            contrato.zonaExtremaActiva
              ? esencial(
                  'Zona extrema',
                  contrato.zonaExtremaTerritorio,
                  contrato.zonaExtremaPorcentaje
                    ? `${contrato.zonaExtremaPorcentaje.toLocaleString('es-CL')} %`
                    : '',
                )
              : null,
            contrato.semanaCorridaActiva
              ? esencial(
                  'Semana corrida',
                  unir((contrato.semanaCorridaDiasLaborables ?? []).map((dia) => DIAS[dia])),
                )
              : null,
          ],
    ),
    bloque(
      'Condiciones especiales',
      declaradas.length === 0
        ? []
        : [
            ...declaradas.map(({ label }) => esencial(label, 'Sí')),
            opcional(
              'Vigencia',
              unir([
                perfilLaboral.vigenciaInicio && `desde el ${fecha(perfilLaboral.vigenciaInicio)}`,
                perfilLaboral.vigenciaFin && `hasta el ${fecha(perfilLaboral.vigenciaFin)}`,
              ]),
            ),
            esencial('Respaldo', perfilLaboral.respaldoRegistrado ? 'Registrado' : 'Pendiente'),
            opcional('Observación', perfilLaboral.observacion),
          ],
    ),
  ];
}

function bloquesPrevision(raw: FichaEmpleadoRaw, catalogos: EmpleadoFormCatalogos): BloqueFicha[] {
  const { contrato, previsionSalud: prevision } = raw;
  if (contrato.relacionLaboral === 'HONORARIOS') {
    return [bloque('', [esencial('Previsión y salud', 'No aplica a honorarios')])];
  }

  const regimen = prevision.tipoRegimenPrevisional;
  const tramo = catalogos.tramosCarga.find(({ value }) => value === contrato.idTramoCarga);
  const plan = montoConMoneda(prevision.valorPlan, prevision.idMonedaPlan, catalogos.monedas);

  return [
    bloque('', [
      regimen === 'AFP'
        ? esencial(
            'AFP',
            nombreAfp(etiqueta(catalogos.afps, prevision.idAfp)).replace(/^AFP /i, ''),
          )
        : esencial('Régimen', etiqueta(catalogos.tiposRegimenPrevisional, regimen)),
      ...(regimen === 'IPS'
        ? [
            esencial(
              'Entidad',
              etiqueta(catalogos.entidadesPrevisionalesIps, prevision.idEntidadPrevisionalIps),
            ),
            opcional(
              'Ex caja',
              etiqueta(catalogos.exCajasPrevisionales, prevision.idExCajaPrevisional),
            ),
            opcional(
              'Régimen de la ex caja',
              etiqueta(catalogos.regimenesExCaja, prevision.idRegimenExCaja),
            ),
            opcional(
              'Tasa de la ex caja',
              prevision.tasaExCaja ? `${prevision.tasaExCaja.toLocaleString('es-CL')} %` : '',
            ),
          ]
        : []),
      ...(regimen && regimen !== 'NINGUNA'
        ? [
            esencial(
              'Salud',
              etiqueta(catalogos.entidadesSalud, prevision.idSalud),
              plan && `Plan de ${plan}`,
            ),
            opcional(
              'Adicional GES',
              prevision.adicionalAugeGes
                ? `${prevision.adicionalAugeGes.toLocaleString('es-CL')} UF`
                : '',
            ),
          ]
        : []),
      regimen === 'AFP'
        ? opcional(
            'Cuenta 2',
            montoConMoneda(prevision.valorCuenta2, prevision.idMonedaCuenta2, catalogos.monedas),
          )
        : null,
      esencial(
        'Cargas familiares',
        String(contrato.cargas ?? 0),
        contrato.cargas && tramo?.tramo
          ? unir([
              `Tramo ${tramo.tramo}`,
              tramo.valor !== null && `${formatearClp(tramo.valor)} por carga`,
            ])
          : '',
      ),
    ]),
    bloque(
      'APVI',
      regimen === 'AFP' && prevision.tieneApv
        ? [
            esencial(
              'Institución',
              etiqueta(catalogos.institucionesApv, prevision.idInstitucionApv),
            ),
            esencial(
              'Aporte',
              montoConMoneda(prevision.montoApv, prevision.idMonedaApv, catalogos.monedas),
            ),
            esencial('Forma de pago', etiqueta(catalogos.formasPagoApv, prevision.idFormaPagoApv)),
            opcional(
              'Depósito convenido',
              prevision.depositoConvenidoApvi ? formatearClp(prevision.depositoConvenidoApvi) : '',
            ),
          ]
        : [],
    ),
  ];
}

function bloquesPagoContacto(
  raw: FichaEmpleadoRaw,
  catalogos: EmpleadoFormCatalogos,
): BloqueFicha[] {
  const { bancario, contacto, datosPersonales: personal } = raw;
  const numero = (bancario.numeroCuenta ?? '').trim();
  // «DRAFT-…» es el número temporal del alta: no es una cuenta.
  const cuenta = /^DRAFT-/i.test(numero) ? '' : numero;

  return [
    bloque('Pago', [
      esencial('Banco', etiqueta(catalogos.bancos, bancario.idBanco)),
      esencial(
        'Cuenta',
        cuenta &&
          `${etiqueta(catalogos.tiposCuentaBancaria, bancario.idTipoCuentaBancaria) || 'Cuenta'} terminada en ${cuenta.slice(-4)}`,
      ),
    ]),
    bloque('Contacto', [
      esencial('Correo', contacto.email),
      opcional('Teléfono', formatearTelefonoChile(contacto.telefono)),
      esencial(
        'Dirección',
        unir([
          unirCalle(contacto.direccion, contacto.numeroDireccion),
          contacto.departamentoDireccion,
          etiqueta(catalogos.comunas, contacto.idComuna),
        ]),
        contacto.observacionesDireccion,
      ),
    ]),
    bloque('Datos personales', [
      esencial('Nacimiento', fecha(personal.fechaNacimiento)),
      esencial('Sexo', etiqueta(catalogos.sexos, personal.sexo)),
      esencial('Nacionalidad', etiqueta(catalogos.paises, personal.idPais)),
      opcional('Estado civil', etiqueta(catalogos.estadosCivil, personal.estadoCivil)),
      opcional('Pasaporte', personal.pasaporte),
    ]),
  ];
}

function unirCalle(calle: string | null, numero: string | null): string {
  return `${calle ?? ''} ${numero ?? ''}`.trim();
}

function fecha(valor: string | null | undefined): string {
  return valor ? formatearFecha(valor) : '';
}
