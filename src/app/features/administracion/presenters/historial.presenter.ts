import { textoBusqueda } from '../../../shared/dominio/busqueda';
import { fechaLocalIso, formatearFecha, formatearFechaHora } from '../../../shared/dominio/fecha';
import { esPeriodoRemuneracionValido, formatearPeriodo } from '../../../shared/dominio/periodo';
import type { CambioVista, DatoVista } from '../models/administracion-vista.model';
import type {
  CambioRegistro,
  HistorialCambios,
  PerfilAcceso,
  UsuarioErp,
} from '../models/administracion.model';
import type { TipoPlantilla } from '../models/plantilla-contrato.model';
import { cambiosPlantilla } from '../rules/cambios-plantilla.rules';
import { nombreUsuario, presentarCambios } from './administracion-vista.presenter';
import {
  type FilaCambio,
  clausulasRegistro,
  filasCambios,
  resumenCambios,
} from './cambios-plantilla.presenter';
import { NOMBRES_PLANTILLA } from './plantillas-contrato.presenter';

type Titulos = Readonly<Record<string, string>>;

/** Tabla → acción → título. */
const TITULOS: Readonly<Record<string, Titulos>> = {
  persona: {
    crear: 'Alta finalizada',
    editar: 'Datos personales modificados',
    eliminar: 'Ficha eliminada',
  },
  contrato: {
    crear: 'Contrato agregado',
    editar: 'Contrato modificado',
    eliminar: 'Contrato eliminado',
  },
  contrato_centro_costo: {
    crear: 'Centro de costo agregado',
    editar: 'Centro de costo modificado',
    eliminar: 'Centro de costo quitado',
  },
  remuneracion: {
    crear: 'Sueldo agregado',
    editar: 'Sueldo modificado',
    eliminar: 'Sueldo eliminado',
  },
  semana_corrida: {
    crear: 'Semana corrida agregada',
    editar: 'Semana corrida modificada',
    eliminar: 'Semana corrida quitada',
  },
  zona_extrema: {
    crear: 'Zona extrema agregada',
    editar: 'Zona extrema modificada',
    eliminar: 'Zona extrema quitada',
  },
  prevision: {
    crear: 'Previsión agregada',
    editar: 'Previsión modificada',
    eliminar: 'Previsión eliminada',
  },
  salud_trabajador: {
    crear: 'Salud agregada',
    editar: 'Salud modificada',
    eliminar: 'Salud eliminada',
  },
  cuenta2_afp: {
    crear: 'Cuenta 2 agregada',
    editar: 'Cuenta 2 modificada',
    eliminar: 'Cuenta 2 quitada',
  },
  apv: { crear: 'APV agregado', editar: 'APV modificado', eliminar: 'APV quitado' },
  cuenta_bancaria: {
    crear: 'Cuenta bancaria agregada',
    editar: 'Cuenta bancaria modificada',
    eliminar: 'Cuenta bancaria eliminada',
  },
  concepto: {
    crear: 'Concepto creado',
    editar: 'Concepto modificado',
    eliminar: 'Concepto eliminado',
  },
  parametros_empresa_mes: {
    crear: 'Parámetros del mes confirmados',
    editar: 'Parámetros modificados',
    eliminar: 'Parámetros eliminados',
  },
  // Hasta PARAM-EMP01, común a todas las empresas
  parametros_generales_cliente: {
    crear: 'Parámetros del mes cargados',
    editar: 'Parámetros modificados',
    eliminar: 'Parámetros eliminados',
  },
  // Parámetros oficiales, iguales para todas las empresas
  parametros_generales: {
    crear: 'Valores oficiales del mes cargados',
    editar: 'Valor oficial modificado',
    eliminar: 'Valores oficiales del mes eliminados',
  },
  parametros_legales: {
    crear: 'Topes y valores legales cargados',
    editar: 'Tope o valor legal modificado',
    eliminar: 'Tope o valor legal eliminado',
  },
  afp: {
    crear: 'AFP agregada',
    editar: 'AFP modificada',
    eliminar: 'AFP eliminada',
  },
  afp_vigencia: {
    crear: 'Tasas de AFP cargadas',
    editar: 'Tasa de AFP modificada',
    eliminar: 'Tasa de AFP eliminada',
  },
  salud: {
    crear: 'Institución de salud agregada',
    editar: 'Institución de salud modificada',
    eliminar: 'Institución de salud eliminada',
  },
  afc_parametro: {
    crear: 'Tasas del seguro de cesantía cargadas',
    editar: 'Tasa del seguro de cesantía modificada',
    eliminar: 'Tasa del seguro de cesantía eliminada',
  },
  tramo_carga: {
    crear: 'Tramos de carga familiar cargados',
    editar: 'Tramo de carga familiar modificado',
    eliminar: 'Tramo de carga familiar eliminado',
  },
  tabla_impuesto_unico: {
    crear: 'Tabla del impuesto único cargada',
    editar: 'Tabla del impuesto único modificada',
    eliminar: 'Tramo del impuesto único eliminado',
  },
  tramo_impuesto: {
    crear: 'Tramos del impuesto único cargados',
    editar: 'Tramo del impuesto único modificado',
    eliminar: 'Tramo del impuesto único eliminado',
  },
  reforma_previsional_parametro: {
    crear: 'Cotización de la reforma previsional cargada',
    editar: 'Cotización de la reforma previsional modificada',
    eliminar: 'Cotización de la reforma previsional eliminada',
  },
  ley_16744_parametros: {
    crear: 'Seguro de accidentes cargado',
    editar: 'Seguro de accidentes modificado',
    eliminar: 'Seguro de accidentes eliminado',
  },
  trabajo_pesado_parametro: {
    crear: 'Tasas de trabajo pesado cargadas',
    editar: 'Tasa de trabajo pesado modificada',
    eliminar: 'Tasa de trabajo pesado eliminada',
  },
  ips_ex_caja_tasa_basica: {
    crear: 'Tasas de ex cajas del IPS cargadas',
    editar: 'Tasa de ex caja del IPS modificada',
    eliminar: 'Tasa de ex caja del IPS eliminada',
  },
  empresa: {
    crear: 'Empresa creada',
    editar: 'Empresa modificada',
    eliminar: 'Empresa eliminada',
  },
  empresa_config_documento: {
    crear: 'Formato de liquidación guardado',
    editar: 'Formato de liquidación modificado',
    eliminar: 'Formato de liquidación eliminado',
  },
  contrato_plantilla: {
    crear: 'Plantilla de contrato guardada',
    editar: 'Plantilla de contrato modificada',
    eliminar: 'Plantilla de contrato eliminada',
  },
  contrato_ajuste: {
    crear: 'Revisión de plantillas configurada',
    editar: 'Revisión de plantillas configurada',
    eliminar: 'Revisión de plantillas sin configurar',
  },
  nomina_periodo: {
    creada: 'Nómina creada',
    dotacion_confirmada: 'Dotación confirmada',
    movimientos_actualizados: 'Movimientos cargados',
    calculo_invalidado: 'Cálculo por rehacer',
    calculada: 'Nómina calculada',
    validada: 'Nómina revisada',
    validacion_completada: 'Revisión completada',
    aprobada: 'Nómina aprobada',
    aprobacion_registrada: 'Aprobación registrada',
    liquidada: 'Liquidaciones generadas',
    cerrada: 'Nómina cerrada',
    cierre_registrado: 'Cierre registrado',
    reabierta: 'Nómina reabierta',
    anulada: 'Nómina anulada',
  },
  finiquito_contrato: {
    creado: 'Finiquito creado',
    editado: 'Finiquito modificado',
    aprobado: 'Finiquito aprobado',
    devuelto: 'Finiquito devuelto a borrador',
    firmado: 'Firma del finiquito registrada',
    pagado: 'Finiquito pagado',
    anulado: 'Finiquito anulado',
    eliminado: 'Finiquito eliminado',
  },
  vacacion_solicitud: {
    registrada: 'Vacaciones registradas',
    aprobada: 'Vacaciones aprobadas',
    rechazada: 'Vacaciones rechazadas',
    anulada: 'Vacaciones anuladas',
    comprobante_firmado: 'Comprobante de vacaciones firmado',
    datos_actualizados: 'Datos de vacaciones modificados',
    feriado_guardado: 'Feriado propio guardado',
    feriado_eliminado: 'Feriado propio eliminado',
  },
};

const CAMPOS: Readonly<Record<string, string>> = {
  // Ficha
  rut: 'RUT',
  dv: 'Dígito verificador',
  nombres: 'Nombres',
  apellido_paterno: 'Apellido paterno',
  apellido_materno: 'Apellido materno',
  fecha_nacimiento: 'Fecha de nacimiento',
  sexo: 'Sexo',
  id_pais: 'Nacionalidad',
  estado_civil: 'Estado civil',
  email: 'Correo',
  telefono: 'Teléfono',
  id_comuna: 'Comuna',
  direccion: 'Dirección',
  numero_direccion: 'Número',
  departamento_direccion: 'Departamento',
  poblacion: 'Población',
  observaciones_direccion: 'Referencia de la dirección',
  tramo_carga_manual: 'Tramo de cargas manual',
  cargas: 'Cargas familiares',
  cargas_maternales: 'Cargas maternales',
  cargas_invalidas: 'Cargas inválidas',
  estado: 'Estado',
  estado_ficha: 'Estado de la ficha',
  // Contrato y sueldo
  id_sucursal: 'Sucursal',
  id_departamento_empresa: 'Área',
  id_tipo_trabajador: 'Tipo de trabajador',
  id_tipo_jornada: 'Jornada',
  codigo_tipo_contrato: 'Tipo de contrato',
  relacion_laboral: 'Relación laboral',
  seguro_cesantia: 'Seguro de cesantía',
  excluido_limite_jornada: 'Sin límite de jornada',
  causal_exclusion_jornada: 'Causal sin límite de jornada',
  justificacion_exclusion_jornada: 'Motivo sin límite de jornada',
  tipo_trabajo_pesado: 'Trabajo pesado',
  fecha_contrato: 'Fecha del contrato',
  fecha_inicio: 'Fecha de inicio',
  fecha_termino: 'Fecha de término',
  causal_termino_lre: 'Causal de término',
  indefinido_desde: 'Indefinido desde',
  id_centro_costo: 'Centro de costo',
  sueldo_base: 'Sueldo base',
  sueldo_variable: 'Sueldo variable',
  id_moneda: 'Moneda',
  tipo_gratificacion: 'Gratificación',
  horas_semanales: 'Horas semanales',
  dias_semanales: 'Días por semana',
  distribucion_jornada: 'Distribución de la jornada',
  tiempo_colacion_minutos: 'Colación (minutos)',
  semana_corrida_activa: 'Semana corrida',
  zona_extrema_activa: 'Zona extrema',
  gratificacion_proporcional: 'Tope de gratificación proporcional a la jornada',
  dias_laborables: 'Días laborables',
  id_zona_extrema_catalogo: 'Zona',
  // Previsión, salud y cuentas
  tipo_prevision: 'Régimen',
  id_afp: 'AFP',
  id_regimen_previsional: 'Régimen previsional',
  id_entidad_previsional_ips: 'Entidad del IPS',
  id_ex_caja_previsional: 'Ex caja',
  id_regimen_ex_caja: 'Régimen de la ex caja',
  observacion_prevision: 'Observación',
  id_salud: 'Institución de salud',
  id_salud_plan: 'Plan de salud',
  codigo_plan_externo: 'Código del plan',
  plan_salud: 'Plan de salud',
  id_moneda_plan: 'Moneda del plan',
  valor_plan: 'Valor del plan',
  adicional_auge_ges: 'Adicional GES',
  observaciones_salud: 'Observaciones',
  id_institucion_apv: 'Institución de APV',
  id_forma_pago_apv: 'Forma de pago del APV',
  regimen_tributario: 'Régimen tributario del APV',
  deposito_convenido_apvi: 'Depósito convenido',
  id_banco: 'Banco',
  id_tipo_cuenta_bancaria: 'Tipo de cuenta',
  numero_cuenta: 'Número de cuenta',
  titular_nombre: 'Titular',
  titular_rut: 'RUT del titular',
  es_principal: 'Cuenta principal',
  vigencia_inicio: 'Vigente desde',
  vigencia_fin: 'Vigente hasta',
  observacion: 'Observación',
  // Conceptos
  codigo: 'Código',
  codigo_motor: 'Código de cálculo',
  afecta_afp: 'Cotiza en AFP',
  afecta_salud: 'Cotiza en salud',
  afecta_afc: 'Cotiza en seguro de cesantía',
  afecta_sis: 'Cotiza en SIS',
  orden_impresion: 'Orden al imprimir',
  calculo_automatico: 'Cálculo automático',
  formula_json: 'Fórmula',
  id_catalogo_lre: 'Código del Libro',
  estrategia_lre: 'Uso en el Libro',
  requiere_exportacion_lre: 'Va en el Libro',
  observacion_normativa_lre: 'Observación del Libro',
  afecta_liquido: 'Cambia el líquido',
  es_sistema: 'Del sistema',
  proporcional_dias: 'Proporcional a los días',
  afecto_semana_corrida: 'Entra en semana corrida',
  afecto_horas_extra: 'Entra en horas extra',
  // Parámetros
  uf: 'UF',
  utm: 'UTM',
  uta: 'UTA',
  sueldo_minimo18_65: 'Sueldo mínimo, 18 a 65 años',
  sueldo_minimo_menor18_mayor65: 'Sueldo mínimo, menores de 18 y mayores de 65',
  sueldo_minimo_casa_particular: 'Sueldo mínimo, casa particular',
  ingreso_minimo_no_remuneracional: 'Ingreso mínimo no remuneracional',
  tope_afp_uf: 'Tope AFP (UF)',
  tope_afp: 'Tope AFP',
  tope_ips_uf: 'Tope IPS (UF)',
  tope_ips: 'Tope IPS',
  tope_cesantia_uf: 'Tope del seguro de cesantía (UF)',
  tope_cesantia: 'Tope del seguro de cesantía',
  tope_apv_mensual_uf: 'Tope mensual de APV (UF)',
  tope_apv_mensual: 'Tope mensual de APV',
  tope_apv_anual_uf: 'Tope anual de APV (UF)',
  tope_apv_anual: 'Tope anual de APV',
  tope_deposito_convenido_anual_uf: 'Tope anual del depósito convenido (UF)',
  tope_deposito_convenido_anual: 'Tope anual del depósito convenido',
  tope_imponible_uf: 'Tope imponible (UF)',
  tope_afpvoluntario: 'Tope de AFP voluntario',
  salud_obligatoria: 'Salud obligatoria',
  salud_ccaf: 'Salud, parte de la caja',
  salud_fonasa_con_ccaf: 'Salud, parte de Fonasa con caja',
  afc_trabajador_indefinido: 'Cesantía del trabajador, indefinido',
  afc_empleador_indefinido: 'Cesantía del empleador, indefinido',
  afc_empleador_plazo: 'Cesantía del empleador, plazo fijo',
  valor_decimal: 'Valor',
  valor_entero: 'Valor en pesos',
  tasa_obligatoria: 'Tasa obligatoria',
  comision: 'Comisión',
  tasa_trabajador: 'Tasa del trabajador',
  tasa_empleador: 'Tasa del empleador',
  porcentaje_cotizacion: 'Cotización',
  tasa_cotizacion: 'Cotización',
  cotizacion_basica_empleador: 'Cotización básica del empleador',
  aporte_empleador_total: 'Aporte total del empleador',
  cuenta_capitalizacion_individual: 'Cuenta individual',
  fapp_seguro_social: 'Seguro Social (FAPP)',
  cotizacion_rentabilidad_protegida: 'Cotización con rentabilidad protegida',
  seguro_social_sis_cev: 'Seguro Social, SIS y expectativa de vida',
  requiere_dictamen_cen: 'Requiere dictamen de la CEN',
  dsctosbpordia: 'Descuentos por día',
  forma_pago_apvi: 'Forma de pago del APV',
  sueldo_minimo: 'Sueldo mínimo',
  sis: 'SIS',
  sanna: 'SANNA',
  imm_gratificacion: 'Ingreso mínimo para gratificación',
  id_ccaf_entidad: 'Caja de compensación',
  id_organismo_administrador_ley_16744: 'Mutual',
  tasa_adicional_diferenciada: 'Tasa adicional',
  metodo_descuento_ausencias: 'Descuento de ausencias',
  // Empresa y formato
  razon_social: 'Razón social',
  plan: 'Plan',
  nombre_fantasia: 'Nombre de fantasía',
  actividad_economica: 'Actividad económica',
  representante_legal_nombre: 'Representante legal',
  representante_legal_rut: 'RUT del representante',
  representante_legal_dv: 'Dígito verificador del representante',
  representante_legal_email: 'Correo del representante',
  representante_legal_telefono: 'Teléfono del representante',
  email_contacto: 'Correo de contacto',
  telefono_contacto: 'Teléfono de contacto',
  direccion_linea_1: 'Dirección',
  direccion_linea_2: 'Dirección, segunda línea',
  region: 'Región',
  codigo_postal: 'Código postal',
  aplica_ley_16744: 'Seguro de accidentes',
  fuente_resolucion_o_certificado: 'Resolución o certificado',
  logo_url: 'Logo',
  mostrar_rut: 'Mostrar el RUT',
  mostrar_direccion: 'Mostrar la dirección',
  mostrar_representante: 'Mostrar el representante',
  texto_pie: 'Texto al pie',
  nombre_firma_empleador: 'Nombre en la firma',
  // Plantillas de contrato
  clausulas: 'Cláusulas',
  version: 'Versión',
  revisada_el: 'Fecha de la revisión',
  revisada_por: 'Quién la revisó',
  exigir_revision: 'Exigir la revisión para emitir',
};

/** Todo lo registrado, del más nuevo al más antiguo. */
export function presentarHistorial(
  historial: HistorialCambios | null,
  usuarios: readonly UsuarioErp[],
  perfiles: readonly PerfilAcceso[],
  maximo: number,
): CambioVista[] {
  if (!historial) return [];
  return [
    ...presentarCambios(historial.administracion, usuarios, perfiles),
    ...historial.registro.map((cambio) => presentarRegistro(cambio, usuarios)),
  ]
    .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
    .slice(0, maximo);
}

export function presentarRegistro(
  cambio: CambioRegistro,
  usuarios: readonly UsuarioErp[],
): CambioVista {
  const titulo = tituloRegistro(cambio);
  const sobre = textoSobre(cambio);
  const usuario = usuarios.find(({ id }) => id === cambio.idActor);
  const clausulas = clausulasCambiadas(cambio);
  const resumen = clausulas ? resumenCambios(clausulas) : '';
  return {
    id: cambio.id,
    dia: fechaLocalIso(new Date(cambio.fecha)),
    fecha: cambio.fecha,
    fechaTexto: formatearFechaHora(cambio.fecha),
    titulo,
    sobre,
    pantalla: cambio.pantalla,
    quien: cambio.idActor
      ? usuario
        ? nombreUsuario(usuario)
        : 'Usuario que ya no está'
      : 'Sistema',
    estado: 'listo',
    estadoTexto: 'Hecho',
    datos: [
      ...datosRegistro(cambio),
      ...(resumen ? [{ nombre: CAMPOS['clausulas'], valor: resumen }] : []),
    ],
    ...(clausulas ? { clausulas } : {}),
    busqueda: textoBusqueda([titulo, sobre, resumen]),
  };
}

/** Cláusula por cláusula. `null` si no cambió el texto o el registro es anterior a CON-05. */
function clausulasCambiadas({ tabla, antes, despues }: CambioRegistro): FilaCambio[] | null {
  if (tabla !== 'contrato_plantilla') return null;
  const previas = clausulasRegistro(antes['clausulas']);
  const nuevas = clausulasRegistro(despues['clausulas']);
  return previas && nuevas ? filasCambios(cambiosPlantilla(previas, nuevas)) : null;
}

function tituloRegistro({ tabla, accion, antes, despues }: CambioRegistro): string {
  if (tabla === 'persona' && accion === 'editar') {
    const campos = Object.keys({ ...antes, ...despues });
    if (campos.every((campo) => campo.startsWith('estado') && campo !== 'estado_civil')) {
      return 'Estado modificado';
    }
  }
  if (tabla === 'contrato_plantilla' && despues['revisada_por'] && !despues['clausulas']) {
    return 'Plantilla de contrato revisada';
  }
  return TITULOS[tabla]?.[accion] ?? 'Otro cambio';
}

function textoSobre({ sobre, tabla }: CambioRegistro): string {
  if (tabla === 'contrato_plantilla' && sobre) {
    return NOMBRES_PLANTILLA[sobre as TipoPlantilla] ?? sobre;
  }
  // Los parámetros oficiales traen el nombre y el mes: «Cuprum · 2026-12».
  if (sobre) return sobre.split(' · ').map(textoParte).join(' · ');
  if (tabla === 'empresa_config_documento') return 'Liquidación';
  if (tabla === 'contrato_ajuste') return 'Contratos de trabajo';
  return tabla === 'vacacion_solicitud' ? 'Toda la empresa' : 'Persona que ya no está';
}

function textoParte(parte: string): string {
  if (esPeriodoRemuneracionValido(parte)) return formatearPeriodo(parte);
  return CODIGO.test(parte) ? enFrase(parte) : parte;
}

function datosRegistro({ accion, antes, despues }: CambioRegistro): DatoVista[] {
  return (
    Object.keys({ ...antes, ...despues })
      // Las cláusulas van aparte, una por una.
      .filter((campo) => !Array.isArray(antes[campo]) && !Array.isArray(despues[campo]))
      .map((campo): DatoVista => {
        const nombre = etiquetaCampo(campo);
        const [previo, nuevo] = [antes[campo], despues[campo]];
        if (accion !== 'editar') return { nombre, valor: textoValor(campo, nuevo ?? previo) };
        const [a, b] = [textoValor(campo, previo), textoValor(campo, nuevo)];
        // Se ven iguales (la cuenta va enmascarada; los textos largos, cortados), pero cambió.
        return { nombre, valor: a === b ? `${b} (cambió)` : `De ${a} a ${b}` };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  );
}

function etiquetaCampo(campo: string): string {
  return CAMPOS[campo] ?? enFrase(campo.replace(/^id_/, ''));
}

/** Códigos de la base, como EN_PROCESO. */
const CODIGO = /^[A-Z0-9]+(_[A-Z0-9]+)+$/;

const NUMERO = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 6 });

function textoValor(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return 'sin dato';
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (typeof valor === 'number') return NUMERO.format(valor);
  const texto = String(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return formatearFecha(texto);
  const esCodigo =
    CODIGO.test(texto) ||
    (/^(estado|tipo|naturaleza|relacion|distribucion)/.test(campo) && /^[A-Z]+$/.test(texto));
  return esCodigo ? enFrase(texto) : texto;
}

function enFrase(codigo: string): string {
  const texto = codigo.replace(/_/g, ' ').toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
