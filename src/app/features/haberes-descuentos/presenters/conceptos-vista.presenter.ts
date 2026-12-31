import type { ShellAviso } from '../../../layout/shell-page-context.service';
import { textoBusqueda } from '../../../shared/dominio/busqueda';
import { formatearClp } from '../../../shared/dominio/moneda';
import type {
  ConceptoVista,
  EstadoConcepto,
  FormularioConcepto,
  GrupoConcepto,
} from '../models/concepto-vista.model';
import type {
  CatalogoLreOpcion,
  ConceptoMantenimientoFila,
} from '../models/haber-descuento-asignacion.model';
import {
  clasificarVigenciaConcepto,
  esConceptoSistemaSinCargaManual,
  type VigenciaConceptoPeriodo,
} from '../rules/concepto-asignabilidad.rules';
import { clasificacionDelLibro, grupoDeConcepto } from '../rules/concepto-formulario.rules';
import { clasificarEstadoLreConcepto } from '../rules/concepto-lre-estado.rules';

export const NOMBRES_GRUPO: Readonly<Record<GrupoConcepto, string>> = {
  haber: 'Haber',
  descuento: 'Descuento',
  aporte: 'Aporte de la empresa',
};

const ORDEN_ESTADO: readonly EstadoConcepto[] = ['falta', 'activo', 'inactivo'];
const TEXTO_VIGENCIA: Readonly<Record<VigenciaConceptoPeriodo, string>> = {
  VIGENTE_PERIODO: 'Activo',
  SIN_FECHAS: 'Activo',
  FUTURO: 'Aún no empieza',
  VENCIDO: 'Vencido',
  INVALIDO: 'Fechas al revés',
  NO_OPERATIVO: 'Inactivo',
};

/** Sin tipo de sistema, pero marcado como automático: también lo calcula la nómina. */
export function loCalculaElSistema(
  concepto: Pick<ConceptoMantenimientoFila, 'esSistema' | 'codigo' | 'calculoAutomatico'>,
): boolean {
  return esConceptoSistemaSinCargaManual(concepto) || concepto.calculoAutomatico;
}

export function presentarConceptos(
  conceptos: readonly ConceptoMantenimientoFila[],
  hoy: Date,
): ConceptoVista[] {
  return conceptos.map((concepto) => {
    const grupo = grupoDeConcepto(concepto.tipo);
    const vigencia = clasificarVigenciaConcepto(concepto, hoy);
    const activo = vigencia === 'VIGENTE_PERIODO' || vigencia === 'SIN_FECHAS';
    const sinCodigo = clasificarEstadoLreConcepto(concepto) === 'requiere_asignacion';
    const estado: EstadoConcepto = !activo ? 'inactivo' : sinCodigo ? 'falta' : 'activo';
    const calculado = loCalculaElSistema(concepto);
    return {
      id: concepto.idConcepto,
      concepto,
      grupo,
      nombre: concepto.nombre,
      codigoLibro: concepto.codigoLre ?? '',
      nombreLibro: concepto.nombreLre ?? '',
      imponible: concepto.imponible,
      tributable: concepto.tributable,
      segunDias: concepto.proporcionalDias,
      semanaCorrida: concepto.afectoSemanaCorrida,
      horaExtra: concepto.afectoHorasExtra,
      registro: textoRegistro(grupo, calculado),
      origen: concepto.esSistema || calculado ? 'Sistema' : 'Empresa',
      estado,
      estadoTexto: estado === 'falta' ? 'Falta código' : TEXTO_VIGENCIA[vigencia],
      sePuedeActivar: !activo && vigencia !== 'FUTURO',
      ordenEstado: ORDEN_ESTADO.indexOf(estado),
      resumen: grupo === 'haber' ? resumenHaber(concepto) : textoRegistro(grupo, calculado),
      busqueda: textoBusqueda([
        concepto.nombre,
        concepto.codigo,
        concepto.codigoLre,
        concepto.nombreLre,
      ]),
    };
  });
}

function textoRegistro(grupo: GrupoConcepto, calculado: boolean): string {
  if (calculado) return 'Lo calcula el sistema';
  return grupo === 'aporte' ? 'No se asigna a personas' : 'Se registra en Movimientos';
}

function resumenHaber(concepto: ConceptoMantenimientoFila): string {
  const partes = [
    concepto.imponible && 'imponible',
    concepto.tributable && 'tributable',
    concepto.proporcionalDias && 'según días',
    concepto.afectoSemanaCorrida && 'semana corrida',
    concepto.afectoHorasExtra && 'hora extra',
  ].filter(Boolean);
  const texto = partes.join(', ') || 'no imponible ni tributable';
  return texto[0].toUpperCase() + texto.slice(1);
}

export interface EjemploConcepto {
  /** Vacío en los descuentos: basta el texto. */
  pares: { nombre: string; valor: string; nota: string; total: boolean; baja: boolean }[];
  texto: string;
}

export const MONTO_EJEMPLO = 50_000;
/** AFP con comisión, salud y seguro de cesantía suman cerca de 19 %; varía con cada AFP. */
const COTIZACIONES_APROXIMADAS = 0.19;

/** Qué cambia en la liquidación, con un monto fijo para que se entienda. */
export function ejemploConcepto(
  datos: Pick<FormularioConcepto, 'grupo' | 'imponible' | 'tributable'>,
  codigoLre: string | null = null,
): EjemploConcepto {
  if (datos.grupo === 'descuento' && codigoLre === '3146') {
    return {
      pares: [],
      texto: `El líquido baja ${formatearClp(MONTO_EJEMPLO)}. Si la persona es técnico extranjero exento, también baja la base de su impuesto.`,
    };
  }
  if (datos.grupo !== 'haber') {
    return {
      pares: [],
      texto:
        datos.grupo === 'descuento'
          ? `El líquido baja ${formatearClp(MONTO_EJEMPLO)}. No cambia las cotizaciones ni el impuesto.`
          : 'No cambia lo que recibe la persona.',
    };
  }
  const cotizaciones = datos.imponible ? Math.round(MONTO_EJEMPLO * COTIZACIONES_APROXIMADAS) : 0;
  return {
    texto: '',
    pares: [
      {
        nombre: 'Suma a los haberes',
        valor: formatearClp(MONTO_EJEMPLO),
        nota: '',
        total: false,
        baja: false,
      },
      {
        nombre: 'Cotizaciones',
        valor: cotizaciones ? `−${formatearClp(cotizaciones)}` : 'No descuenta',
        nota: cotizaciones ? 'Aproximado, depende de su AFP' : '',
        total: false,
        baja: cotizaciones > 0,
      },
      {
        nombre: 'Llega al bolsillo',
        valor: formatearClp(MONTO_EJEMPLO - cotizaciones),
        nota: datos.tributable ? 'Antes del impuesto, si le corresponde' : 'No paga impuesto',
        total: true,
        baja: false,
      },
    ],
  };
}

/** Las marcas deciden el cálculo y el código, dónde se suma en el libro: deben decir lo mismo. */
export function avisoClasificacion(
  datos: Pick<FormularioConcepto, 'grupo' | 'imponible' | 'tributable'>,
  codigo: CatalogoLreOpcion | null,
): string {
  const delLibro =
    datos.grupo === 'haber' ? clasificacionDelLibro(codigo?.codigoLre ?? null) : null;
  if (
    !codigo ||
    !delLibro ||
    (delLibro.imponible === datos.imponible && delLibro.tributable === datos.tributable)
  ) {
    return '';
  }
  const si = (valor: boolean, texto: string) => (valor ? texto : `no ${texto}`);
  return `En el libro, el código ${codigo.codigoLre} es ${si(delLibro.imponible, 'imponible')} y ${si(delLibro.tributable, 'tributable')}. Revise las marcas o elija otro código.`;
}

export function avisoConceptos(conceptos: readonly ConceptoVista[]): Omit<ShellAviso, 'accion'> {
  const sinCodigo = conceptos.filter((concepto) => concepto.estado === 'falta').length;
  if (sinCodigo > 0) {
    return {
      contexto: 'Frena el envío del libro',
      titulo: sinCodigo === 1 ? '1 concepto sin código' : `${sinCodigo} conceptos sin código`,
      detalle: 'El Libro de remuneraciones exige un código por cada concepto.',
      cantidad: sinCodigo,
    };
  }
  const activos = conceptos.filter((concepto) => concepto.estado === 'activo').length;
  return {
    contexto: 'Todos con código del libro',
    titulo: activos === 1 ? '1 concepto activo' : `${activos} conceptos activos`,
  };
}
