/** Textos de «¿Por qué cambió?»: el líquido de este mes frente al del mes anterior. */

import type { LiquidacionCalculada } from '../../models/proceso-mensual.model';
import {
  causasPrincipales,
  compararLiquidaciones,
  variacionRelativa,
  type CambioConcepto,
  type ComparacionLiquidacion,
  type MotivoCambio,
} from '../../rules/nomina-comparacion-mensual.rules';
import { formatearClp } from '../../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import type { FilaCalculoTrabajador } from './paso-calculo-fila.presenter';

export type TonoCambio = 'suma' | 'descuenta' | 'igual';

export interface FilaComparacion {
  id: string;
  nombre: string;
  /** «Nuevo» o «Ya no está». */
  marca: string | null;
  motivo: string;
  efecto: string;
  tono: TonoCambio;
  detalle: string;
}

export interface GrupoComparacion {
  titulo: string;
  filas: FilaComparacion[];
}

export interface VistaComparacion {
  cifras: { etiqueta: string; valor: string; nota?: string; tono?: TonoCambio }[];
  frase: string;
  grupos: GrupoComparacion[];
  sinCambios: FilaComparacion[];
  diferencia: string;
  tono: TonoCambio;
}

const SIN_REGISTRO = 'El sistema no tiene registrado el motivo';

/** `2026-11` → `noviembre`. */
export function nombreMes(periodo: string): string {
  return formatearPeriodo(periodo).split(' ')[0].toLowerCase();
}

export function montoConSigno(monto: number): string {
  if (monto === 0) return '$0';
  return `${monto > 0 ? '+' : '−'}${formatearClp(Math.abs(monto))}`;
}

export function porcentajeConSigno(fraccion: number | null): string {
  if (fraccion === null) return '';
  const valor = Math.abs(fraccion * 100).toLocaleString('es-CL', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  if (valor === '0,0') return '0,0 %';
  return `${fraccion > 0 ? '+' : '−'}${valor} %`;
}

export function tonoCambio(monto: number): TonoCambio {
  if (monto === 0) return 'igual';
  return monto > 0 ? 'suma' : 'descuenta';
}

export function presentarComparacion(
  anterior: LiquidacionCalculada,
  actual: LiquidacionCalculada,
  periodoAnterior: string,
  periodoActual: string,
): VistaComparacion {
  const comparacion = compararLiquidaciones(anterior, actual);
  const meses = { anterior: nombreMes(periodoAnterior), actual: nombreMes(periodoActual) };
  const cambios = comparacion.conceptos.filter((c) => c.efecto !== 0);
  const grupo = (titulo: string, tipo: CambioConcepto['tipo']): GrupoComparacion => ({
    titulo,
    filas: cambios
      .filter((c) => c.tipo === tipo)
      .sort((a, b) => Math.abs(b.efecto) - Math.abs(a.efecto))
      .map((c) => presentarCambio(c, meses)),
  });
  return {
    cifras: cifras(comparacion.liquidoAnterior, comparacion.liquidoActual, meses),
    frase: fraseTrabajador(comparacion, meses.anterior),
    grupos: [grupo('Haberes', 'haber'), grupo('Descuentos', 'descuento')].filter(
      (g) => g.filas.length > 0,
    ),
    sinCambios: comparacion.conceptos
      .filter((c) => c.efecto === 0)
      .map((c) => presentarCambio(c, meses)),
    diferencia: montoConSigno(comparacion.diferencia),
    tono: tonoCambio(comparacion.diferencia),
  };
}

/** Compara los totales de la nómina: quién entra, quién sale y cuánto cambió el resto. */
export function presentarComparacionTotal(
  filas: readonly FilaCalculoTrabajador[],
  filasAnteriores: readonly TotalesTrabajadorMes[],
  periodoAnterior: string,
  periodoActual: string,
): VistaComparacion {
  const meses = { anterior: nombreMes(periodoAnterior), actual: nombreMes(periodoActual) };
  const previas = new Map(filasAnteriores.map((f) => [f.idPersona, f]));
  const actuales = new Set(filas.map((f) => f.idPersona));
  const acumulado = {
    ingresos: { monto: 0, personas: 0 },
    haberes: { monto: 0, personas: 0 },
    salidas: { monto: 0, personas: 0 },
    descuentos: { monto: 0, personas: 0 },
  };
  const sumar = (clave: keyof typeof acumulado, monto: number) => {
    if (monto === 0) return;
    acumulado[clave].monto += monto;
    acumulado[clave].personas += 1;
  };
  for (const fila of filas) {
    const previa = previas.get(fila.idPersona);
    if (!previa) {
      sumar('ingresos', fila.liquidoAPago);
      continue;
    }
    sumar('haberes', fila.totalHaberes - previa.totalHaberes);
    sumar('descuentos', previa.totalDescuentos - fila.totalDescuentos);
  }
  for (const previa of filasAnteriores) {
    if (!actuales.has(previa.idPersona)) sumar('salidas', -previa.liquidoAPago);
  }

  const totalAnterior = filasAnteriores.reduce((s, f) => s + f.liquidoAPago, 0);
  const totalActual = filas.reduce((s, f) => s + f.liquidoAPago, 0);
  const diferencia = totalActual - totalAnterior;
  const fila = (
    id: keyof typeof acumulado,
    nombre: string,
    texto: (personas: string) => string,
  ): FilaComparacion[] => {
    const { monto, personas } = acumulado[id];
    if (personas === 0) return [];
    return [
      {
        id,
        nombre,
        marca: null,
        motivo: texto(personas === 1 ? '1 persona' : `${personas} personas`),
        efecto: montoConSigno(monto),
        tono: tonoCambio(monto),
        detalle: '',
      },
    ];
  };
  const grupos: GrupoComparacion[] = [
    {
      titulo: 'Haberes, ingresos y salidas',
      filas: [
        ...fila('haberes', 'Haberes', (p) => `Cambiaron en ${p}`),
        ...fila('ingresos', 'Ingresos', (p) => `${p}. No estaban en ${meses.anterior}`),
        ...fila('salidas', 'Salidas', (p) => `${p}. Ya no están en la nómina`),
      ],
    },
    { titulo: 'Descuentos', filas: fila('descuentos', 'Descuentos', (p) => `Cambiaron en ${p}`) },
  ].filter((g) => g.filas.length > 0);

  return {
    cifras: cifras(totalAnterior, totalActual, meses),
    frase:
      diferencia === 0
        ? `El total es el mismo que en ${meses.anterior}.`
        : `La nómina ${diferencia > 0 ? 'sube' : 'baja'} ${formatearClp(Math.abs(diferencia))} respecto de ${meses.anterior}.`,
    grupos,
    sinCambios: [],
    diferencia: montoConSigno(diferencia),
    tono: tonoCambio(diferencia),
  };
}

export interface TotalesTrabajadorMes {
  idPersona: number;
  totalHaberes: number;
  totalDescuentos: number;
  liquidoAPago: number;
}

interface Meses {
  anterior: string;
  actual: string;
}

function cifras(anterior: number, actual: number, meses: Meses): VistaComparacion['cifras'] {
  const diferencia = actual - anterior;
  return [
    { etiqueta: conMayuscula(meses.anterior), valor: formatearClp(anterior) },
    { etiqueta: conMayuscula(meses.actual), valor: formatearClp(actual) },
    {
      etiqueta: 'Diferencia',
      valor: montoConSigno(diferencia),
      nota: diferencia === 0 ? '' : porcentajeConSigno(variacionRelativa(anterior, actual)),
      tono: tonoCambio(diferencia),
    },
  ];
}

function fraseTrabajador(comparacion: ComparacionLiquidacion, mes: string): string {
  const { diferencia } = comparacion;
  if (diferencia === 0) return `Recibe lo mismo que en ${mes}.`;
  const causas = causasPrincipales(comparacion).map(enFrase);
  const porque = causas.length > 0 ? `, sobre todo por ${causas.join(' y ')}` : '';
  return `Recibe ${formatearClp(Math.abs(diferencia))} ${diferencia > 0 ? 'más' : 'menos'} que en ${mes}${porque}.`;
}

function enFrase(concepto: CambioConcepto): string {
  const nombre = conMinuscula(concepto.nombre);
  return concepto.actual === null ? `que ya no tiene ${nombre}` : nombre;
}

function presentarCambio(concepto: CambioConcepto, meses: Meses): FilaComparacion {
  const { anterior, actual } = concepto;
  return {
    id: `${concepto.tipo}:${concepto.codigo}`,
    nombre: concepto.nombre,
    marca: anterior === null ? 'Nuevo' : actual === null ? 'Ya no está' : null,
    motivo: textoMotivo(concepto.motivo, meses),
    efecto: montoConSigno(concepto.efecto),
    tono: tonoCambio(concepto.efecto),
    detalle:
      anterior === null
        ? 'Antes no tenía'
        : actual === null
          ? `Tenía ${formatearClp(anterior)}`
          : anterior === actual
            ? formatearClp(actual)
            : `De ${formatearClp(anterior)} a ${formatearClp(actual)}`,
  };
}

function textoMotivo(motivo: MotivoCambio, meses: Meses): string {
  switch (motivo.tipo) {
    case 'sin-cambio':
      return `Igual que en ${meses.anterior}`;
    case 'sin-registro':
      return SIN_REGISTRO;
    case 'porcentaje':
      return `Es el ${tasa(motivo.tasa)} de lo imponible, que ${movimiento(motivo.variacionBase)}`;
    case 'tasa':
      return `La tasa pasó de ${tasa(motivo.anterior)} a ${tasa(motivo.actual)}`;
    case 'impuesto':
      return `Se calcula sobre la renta tributable, que ${movimiento(motivo.variacionBase)}`;
    case 'gratificacion':
      return 'Es el 25 % de los demás haberes imponibles, con tope';
    case 'movimiento-nuevo':
      return `Movimiento cargado en ${meses.actual}`;
    case 'movimiento-monto':
      return `El movimiento de ${meses.actual} tiene otro monto`;
    case 'movimiento-ausente':
      return `No hay un movimiento de este concepto en ${meses.actual}`;
    case 'recurrente-nuevo':
      return `Movimiento recurrente que se aplica desde ${meses.actual}`;
    case 'recurrente-ausente':
      return `El movimiento recurrente ya no se aplica en ${meses.actual}`;
  }
}

function movimiento(variacion: number): string {
  return `${variacion >= 0 ? 'subió' : 'bajó'} ${formatearClp(Math.abs(variacion))}`;
}

function tasa(fraccion: number): string {
  return `${(fraccion * 100).toLocaleString('es-CL', { maximumFractionDigits: 2 })} %`;
}

function conMayuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Respeta las siglas: «AFP» no pasa a «aFP». */
function conMinuscula(texto: string): string {
  return /^[A-ZÁÉÍÓÚÑ]{2}/.test(texto) ? texto : texto.charAt(0).toLowerCase() + texto.slice(1);
}
