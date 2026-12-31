import { formatearFecha } from '../../../shared/dominio/fecha';
import { lineasTexto, ordinal } from '../../../shared/dominio/texto-contrato';
import type {
  Clausula,
  CuandoClausula,
  PlantillaContrato,
  TipoPlantilla,
} from '../models/plantilla-contrato.model';
import {
  campoConProblema,
  problemaClausula,
  trozosClausula,
} from '../rules/plantilla-contrato.rules';

export const NOMBRES_PLANTILLA: Readonly<Record<TipoPlantilla, string>> = {
  INDEFINIDO: 'Indefinido',
  PLAZO_FIJO: 'Plazo fijo',
  OBRA_SERVICIO: 'Obra o faena',
};

export const NOTA_CUANDO: Readonly<Record<CuandoClausula, string>> = {
  siempre: '',
  opcional: 'Opcional',
  variable: 'Solo con sueldo variable',
  dato: 'Solo si hay datos',
  jornada: 'Solo con límite de jornada',
};

export const OPCIONES_CUANDO: readonly { id: CuandoClausula; texto: string }[] = [
  { id: 'siempre', texto: 'En todos los contratos' },
  { id: 'opcional', texto: 'Opcional: se elige en cada contrato' },
  { id: 'variable', texto: 'Solo con sueldo variable' },
  { id: 'dato', texto: 'Solo si hay datos, como beneficios' },
  { id: 'jornada', texto: 'Solo con límite de jornada' },
];

export function estadoRevision({ revisadaEl }: PlantillaContrato): string {
  return revisadaEl ? `Revisada el ${formatearFecha(revisadaEl)}` : 'Sin revisar';
}

export function notaRevision({ revisadaPor }: PlantillaContrato): string {
  return revisadaPor
    ? `La revisó ${revisadaPor}. Si cambia un texto, vuelve a quedar sin revisar.`
    : 'Pida a un abogado laboral que la revise antes de usarla con trabajadores.';
}

/** Cada cláusula como se lee en la hoja. */
export function filasClausula(
  clausulas: readonly Clausula[],
  marcas: readonly string[],
  ejemplos: Readonly<Record<string, string>> | null,
) {
  return clausulas.map((clausula, i) => ({
    clausula,
    numero: i + 1,
    ordinal: ordinal(i + 1).toUpperCase(),
    primera: i === 0,
    ultima: i === clausulas.length - 1,
    titulo: clausula.titulo || 'Cláusula nueva',
    nota: NOTA_CUANDO[clausula.cuando],
    lineas: lineasTexto(trozosClausula(clausula.texto, marcas, ejemplos)),
    problema: problemaClausula(clausula, marcas),
    campoProblema: campoConProblema(clausula),
  }));
}
export type FilaClausula = ReturnType<typeof filasClausula>[number];

/** Para leer la plantilla como quedará. Son datos inventados. */
export const DATOS_DE_EJEMPLO: Readonly<Record<string, string>> = {
  Cargo: 'Ejecutiva de Ventas',
  Funciones:
    '\na) Atender a los clientes en la sucursal y por teléfono.\nb) Preparar cotizaciones.\nc) Cerrar las ventas y registrar los pagos',
  'Lugar de trabajo': 'Av. Los Aromos 1250, Providencia, Santiago',
  'Zona de trabajo': 'Región Metropolitana',
  Jornada:
    'una jornada ordinaria de 42 horas semanales, distribuidas de lunes a viernes, de 09:00 a 18:24 horas, con 60 minutos de colación que no se imputan a la jornada',
  'Sueldo base': '$900.000',
  'Sueldo en palabras': 'novecientos mil pesos',
  'Haberes fijos': '\na) Asignación de colación: $60.000.\nb) Asignación de movilización: $50.000',
  'Día de pago': 'el último día hábil de cada mes',
  'Forma de pago':
    'a solicitud de la persona trabajadora, mediante transferencia a la cuenta bancaria registrada a su nombre',
  Gratificación:
    'el 25 % de lo devengado por remuneraciones mensuales, con el tope anual de 4,75 ingresos mínimos mensuales, según el artículo 50 del Código del Trabajo. Se pagará mes a mes',
  'Remuneración variable': 'una comisión del 2 % sobre las ventas netas cobradas en el mes',
  Beneficios: 'almuerzo en el casino de la empresa',
  'Fecha de término': '30 de junio de 2027',
  'Obra o faena': 'construcción del edificio Los Aromos, etapa 1',
  'Fecha de ingreso': '4 de enero de 2027',
  'Lugar de procedencia': 'Talca, Región del Maule',
  'Documentos entregados':
    'un ejemplar impreso y gratuito del reglamento interno de orden, higiene y seguridad',
  Nombre: 'Antonia Prueba Ejemplo',
  Empresa: 'Empresa de Ejemplo SpA',
};
