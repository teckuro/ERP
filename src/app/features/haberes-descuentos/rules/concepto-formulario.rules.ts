import { normalizarTexto } from '../../../shared/dominio/busqueda';
import type { FormularioConcepto, GrupoConcepto } from '../models/concepto-vista.model';
import type {
  CatalogoLreOpcion,
  ConceptoMantenimientoFila,
  ConceptoMantenimientoPayload,
} from '../models/haber-descuento-asignacion.model';
import { clasificarVigenciaConcepto } from './concepto-asignabilidad.rules';
import { esNombreDuplicaSueldoBaseContrato } from './concepto-contrato-reservado.rules';

export type ErroresConcepto = Partial<Record<keyof FormularioConcepto, string>>;

export interface ClasificacionHaber {
  imponible: boolean;
  tributable: boolean;
}

const TIPO_DE_GRUPO: Readonly<Record<GrupoConcepto, string>> = {
  haber: 'HABER',
  descuento: 'DESCUENTO',
  aporte: 'APORTE_EMPLEADOR',
};

/** Primer dígito del código del Libro según el tipo de concepto. */
const DIGITO_DEL_LIBRO: Readonly<Record<GrupoConcepto, string>> = {
  haber: '2',
  descuento: '3',
  aporte: '4',
};

/**
 * Suplemento del Libro de Remuneraciones Electrónico (Dirección del Trabajo): cada grupo de
 * códigos de haberes tiene su propio total (5210, 5220, 5230 y 5240) según si es imponible y
 * tributable.
 */
const CLASIFICACION_DEL_LIBRO: Readonly<Record<string, ClasificacionHaber>> = {
  '21': { imponible: true, tributable: true },
  '22': { imponible: true, tributable: false },
  '23': { imponible: false, tributable: false },
  '24': { imponible: false, tributable: true },
};

export function grupoDeConcepto(tipo: string | null): GrupoConcepto {
  if (tipo === 'DESCUENTO') return 'descuento';
  return tipo === 'APORTE_EMPLEADOR' ? 'aporte' : 'haber';
}

export function clasificacionDelLibro(codigoLre: string | null): ClasificacionHaber | null {
  return CLASIFICACION_DEL_LIBRO[(codigoLre ?? '').slice(0, 2)] ?? null;
}

export function codigosParaGrupo(
  catalogo: readonly CatalogoLreOpcion[],
  grupo: GrupoConcepto,
): CatalogoLreOpcion[] {
  return catalogo.filter(({ codigoLre }) => codigoLre.startsWith(DIGITO_DEL_LIBRO[grupo]));
}

export function formularioNuevoConcepto(grupo: GrupoConcepto): FormularioConcepto {
  return {
    grupo,
    nombre: '',
    idCatalogoLre: null,
    imponible: grupo === 'haber',
    tributable: grupo === 'haber',
    segunDias: false,
    semanaCorrida: false,
    horaExtra: false,
    desde: '',
    hasta: '',
    orden: '100',
  };
}

export function formularioDesdeConcepto(concepto: ConceptoMantenimientoFila): FormularioConcepto {
  return {
    grupo: grupoDeConcepto(concepto.tipo),
    nombre: concepto.nombre,
    idCatalogoLre: concepto.idCatalogoLre,
    imponible: concepto.imponible,
    tributable: concepto.tributable,
    segunDias: concepto.proporcionalDias,
    semanaCorrida: concepto.afectoSemanaCorrida,
    horaExtra: concepto.afectoHorasExtra,
    desde: concepto.vigenciaInicio?.slice(0, 10) ?? '',
    hasta: concepto.vigenciaFin?.slice(0, 10) ?? '',
    orden: String(concepto.ordenImpresion),
  };
}

/** Los conceptos con otra estrategia ante el Libro (derivados o por definir) no llevan código. */
export function exigeCodigoDelLibro(
  concepto: Pick<ConceptoMantenimientoFila, 'estrategiaLre' | 'requiereExportacionLre'> | null,
): boolean {
  return !concepto || (concepto.requiereExportacionLre && concepto.estrategiaLre === 'DIRECTO');
}

export function validarConcepto(
  formulario: FormularioConcepto,
  conceptos: readonly ConceptoMantenimientoFila[],
  concepto: ConceptoMantenimientoFila | null,
): ErroresConcepto {
  const errores: ErroresConcepto = {};
  const nombre = normalizarTexto(formulario.nombre);
  const repetido = conceptos.some(
    (otro) => otro.idConcepto !== concepto?.idConcepto && normalizarTexto(otro.nombre) === nombre,
  );
  if (!nombre) errores.nombre = 'Escriba el nombre.';
  else if (esNombreDuplicaSueldoBaseContrato(formulario.nombre)) {
    errores.nombre = 'El sueldo base se registra en la ficha del trabajador.';
  } else if (repetido) errores.nombre = 'Ya existe un concepto con ese nombre.';

  if (formulario.idCatalogoLre === null && exigeCodigoDelLibro(concepto)) {
    errores.idCatalogoLre = 'Elija el código. Sin él, el libro no se puede enviar.';
  }
  if (formulario.desde && formulario.hasta && formulario.hasta < formulario.desde) {
    errores.hasta = 'Debe ser igual o posterior al inicio.';
  }
  if (!/^\d{1,5}$/.test(formulario.orden)) errores.orden = 'Escriba un número.';
  return errores;
}

/** Identificador interno a partir del nombre: «Bono de ruta» queda BONO_DE_RUTA. */
export function codigoDesdeNombre(nombre: string, usados: readonly string[]): string {
  const base =
    normalizarTexto(nombre)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'CONCEPTO';
  const ocupados = new Set(usados.map((codigo) => codigo.trim().toUpperCase()));
  let codigo = base;
  for (let numero = 2; ocupados.has(codigo); numero += 1) codigo = `${base}_${numero}`;
  return codigo;
}

/** Datos para guardar. Lo que no está en el formulario se conserva como estaba. */
export function datosDeConcepto(
  formulario: FormularioConcepto,
  concepto: ConceptoMantenimientoFila | null,
  codigosUsados: readonly string[],
): ConceptoMantenimientoPayload {
  const { grupo } = formulario;
  const previos = concepto ? datosActuales(concepto) : null;
  const imponible = grupo === 'haber' && formulario.imponible;
  return {
    codigo: concepto?.codigo ?? codigoDesdeNombre(formulario.nombre, codigosUsados),
    codigoMotor: concepto?.codigoMotor ?? null,
    nombre: formulario.nombre.trim().replace(/\s+/g, ' '),
    tipo: TIPO_DE_GRUPO[grupo],
    // Fuera de los haberes propios estas marcas no se editan: quedan como estaban.
    ...(previos && (grupo !== 'haber' || concepto?.calculoAutomatico)
      ? clasificacionGuardada(previos)
      : clasificacion(imponible, grupo === 'haber' && formulario.tributable, grupo !== 'aporte')),
    idCatalogoLre: formulario.idCatalogoLre,
    vigente: concepto?.vigente ?? true,
    vigenciaInicio: formulario.desde || null,
    vigenciaFin: formulario.hasta || null,
    ordenImpresion: Number(formulario.orden),
    calculoAutomatico: concepto?.calculoAutomatico ?? false,
    proporcionalDias: formulario.segunDias,
    afectoSemanaCorrida: formulario.semanaCorrida,
    afectoHorasExtra: formulario.horaExtra,
  };
}

/** Activar uno vencido también quita su fecha de término: si no, seguiría vencido. */
export function datosParaCambiarEstado(
  concepto: ConceptoMantenimientoFila,
  activar: boolean,
  hoy: Date,
): ConceptoMantenimientoPayload {
  const vigencia = clasificarVigenciaConcepto({ ...concepto, vigente: true }, hoy);
  const quitarTermino = activar && (vigencia === 'VENCIDO' || vigencia === 'INVALIDO');
  return {
    ...datosActuales(concepto),
    vigente: activar,
    vigenciaFin: quitarTermino ? null : concepto.vigenciaFin,
  };
}

type Clasificacion = Pick<
  ConceptoMantenimientoPayload,
  | 'naturaleza'
  | 'imponible'
  | 'tributable'
  | 'afectaAfp'
  | 'afectaSalud'
  | 'afectaAfc'
  | 'afectaSis'
  | 'afectaLiquido'
>;

function clasificacion(imponible: boolean, tributable: boolean, liquido: boolean): Clasificacion {
  return {
    naturaleza: imponible ? 'IMPONIBLE' : 'NO_IMPONIBLE',
    imponible,
    tributable,
    afectaAfp: imponible,
    afectaSalud: imponible,
    afectaAfc: imponible,
    afectaSis: false,
    afectaLiquido: liquido,
  };
}

function clasificacionGuardada(datos: ConceptoMantenimientoPayload): Clasificacion {
  return {
    naturaleza: datos.naturaleza ?? 'NO_IMPONIBLE',
    imponible: datos.imponible,
    tributable: datos.tributable,
    afectaAfp: datos.afectaAfp,
    afectaSalud: datos.afectaSalud,
    afectaAfc: datos.afectaAfc,
    afectaSis: datos.afectaSis,
    afectaLiquido: datos.afectaLiquido,
  };
}

function datosActuales(concepto: ConceptoMantenimientoFila): ConceptoMantenimientoPayload {
  return {
    codigo: concepto.codigo,
    codigoMotor: concepto.codigoMotor,
    nombre: concepto.nombre,
    tipo: concepto.tipo ?? 'HABER',
    naturaleza: concepto.naturaleza,
    idCatalogoLre: concepto.idCatalogoLre,
    imponible: concepto.imponible,
    tributable: concepto.tributable,
    afectaAfp: concepto.afectaAfp,
    afectaSalud: concepto.afectaSalud,
    afectaAfc: concepto.afectaAfc,
    afectaSis: concepto.afectaSis,
    afectaLiquido: concepto.afectaLiquido,
    vigente: concepto.vigente,
    vigenciaInicio: concepto.vigenciaInicio,
    vigenciaFin: concepto.vigenciaFin,
    ordenImpresion: concepto.ordenImpresion,
    calculoAutomatico: concepto.calculoAutomatico,
    proporcionalDias: concepto.proporcionalDias,
    afectoSemanaCorrida: concepto.afectoSemanaCorrida,
    afectoHorasExtra: concepto.afectoHorasExtra,
  };
}
