import { leerRutValido } from '../../empresas/rules/empresa-form.rules';
import { COTIZACIONES_TRABAJADOR } from '../../lre/rules/lre-formato-oficial.rules';
import type {
  AvisoDj,
  ConceptoDj,
  FiniquitoDj,
  JornadaDj,
  LiquidacionDj,
  MesDj,
  MontosDj,
  TotalesDj,
  TrabajadorDj,
} from '../models/dj1887.model';
import { actualizarMonto, type AnioDj } from './dj1887-anio.rules';

/** Impuesto único por remuneraciones, indemnizaciones y reliquidaciones del mes. */
const IMPUESTO: ReadonlySet<string> = new Set(['3161', '3162', '3165']);
/** Artículo 88 de la Ley de la Renta: va en su propia columna. */
const MAYOR_RETENCION = '3163';
/** El APV del régimen A no rebaja la renta neta, así que no cuenta como ley social. */
const APV_REGIMEN_A: ReadonlySet<string> = new Set(['3155', '3157']);

/** Indemnizaciones legales y feriado: no son renta (artículo 17 N° 13 de la Ley de la Renta). */
const FINIQUITO_NO_GRAVADO: ReadonlySet<string> = new Set([
  'vacaciones',
  'anios-servicio',
  'aviso-previo',
  'obra-faena',
]);
/** Se imputa a la indemnización: la persona recibe menos (artículo 13 de la Ley 19.728). */
const APORTE_CESANTIA = 'aporte-cesantia';
const OTRO_PAGO = 'otro-pago';

const MESES_DEL_ANIO = 12;
const CAMPOS = ['renta', 'impuesto', 'mayorRetencion', 'noGravada', 'zonaExtrema'] as const;

const montosEnCero = (): MontosDj => ({
  renta: 0,
  impuesto: 0,
  mayorRetencion: 0,
  noGravada: 0,
  zonaExtrema: 0,
});

interface Persona {
  clave: string;
  idPersona: number | null;
  nombre: string;
  rut: { rut: string; dv: string } | null;
  liquidaciones: LiquidacionDj[];
  /** Tiene sueldos pagados después de abril: no son de esta declaración. */
  pagoFueraDePlazo: boolean;
  finiquitos: FiniquitoDj[];
}

interface Entrada {
  anio: AnioDj;
  liquidaciones: readonly LiquidacionDj[];
  finiquitos: readonly FiniquitoDj[];
  jornadas: ReadonlyMap<number, readonly (JornadaDj | null)[]>;
}

interface Calculo {
  trabajadores: TrabajadorDj[];
  totales: TotalesDj;
}

const mesDe = (fecha: string): number => Number(fecha.slice(5, 7)) - 1;
const delAnio = (fecha: string, anio: number): boolean => fecha.startsWith(`${anio}-`);

const suma = (conceptos: readonly ConceptoDj[], cuenta: (c: ConceptoDj) => boolean): number =>
  conceptos.reduce((total, c) => (cuenta(c) ? total + c.monto : total), 0);

/** Si la liquidación no guardó el dato, lo dice el código del Libro (22xx y 23xx no tributan). */
function esTributable({ tributable, codigoLre }: ConceptoDj): boolean | null {
  if (tributable !== null) return tributable;
  if (!codigoLre) return null;
  return !/^2[23]/.test(codigoLre);
}

const esHaber = (c: ConceptoDj): boolean => c.tipo === 'haber';
/** El cierre guarda el impuesto único con tipo `impuesto`; una rectificación, como descuento. */
const DESCUENTOS: ReadonlySet<string> = new Set(['descuento', 'impuesto']);
const conCodigo =
  (codigos: ReadonlySet<string>) =>
  (c: ConceptoDj): boolean =>
    DESCUENTOS.has(c.tipo) && codigos.has(c.codigoLre ?? '');

const esLeySocial = (c: ConceptoDj): boolean =>
  c.tipo === 'cotizacion' ||
  (conCodigo(COTIZACIONES_TRABAJADOR)(c) && !APV_REGIMEN_A.has(c.codigoLre ?? ''));

/** Una persona es un RUT: varios contratos en el año van en una sola línea. */
function agruparPorPersona({ anio, liquidaciones, finiquitos }: Entrada): Persona[] {
  const personas = new Map<string, Persona>();
  /** Lo pagado hasta abril del año siguiente todavía se declara. */
  const ultimoPago = `${anio.anioTributario}-04-30`;
  const persona = (fila: LiquidacionDj | FiniquitoDj): Persona => {
    const rut = leerRutValido(fila.rut);
    const clave = rut ? `${rut.rut}${rut.dv}` : `sin-rut-${fila.idPersona ?? fila.nombre}`;
    let actual = personas.get(clave);
    if (!actual) {
      actual = {
        clave,
        idPersona: fila.idPersona,
        nombre: fila.nombre,
        rut,
        liquidaciones: [],
        pagoFueraDePlazo: false,
        finiquitos: [],
      };
      personas.set(clave, actual);
    }
    return actual;
  };
  for (const fila of liquidaciones) {
    if (!delAnio(fila.periodo, anio.anio)) continue;
    const suya = persona(fila);
    if (fila.fechaPago && fila.fechaPago > ultimoPago) suya.pagoFueraDePlazo = true;
    else suya.liquidaciones.push(fila);
  }
  for (const fila of finiquitos) {
    if (delAnio(fila.termino, anio.anio)) persona(fila).finiquitos.push(fila);
  }
  return [...personas.values()];
}

/** El detalle por concepto debe explicar el total; cada línea puede arrastrar un peso. */
function detalleNoCuadra(liquidacion: LiquidacionDj): boolean {
  const haberes = liquidacion.conceptos.filter(esHaber);
  const margen = haberes.length + 1;
  const total = suma(haberes, () => true);
  const tributables = suma(haberes, (c) => esTributable(c) !== false);
  return (
    Math.abs(total - liquidacion.totalHaberes) > margen ||
    // En una rectificación puede cambiar la base sin que cambien los haberes.
    (!liquidacion.esRectificacion && liquidacion.baseTributable > tributables + margen)
  );
}

const corregir = (titulo: string, detalle: string): AvisoDj => ({
  nivel: 'corregir',
  titulo,
  detalle,
});
const revisar = (titulo: string, detalle: string): AvisoDj => ({
  nivel: 'revisar',
  titulo,
  detalle,
});

function avisosDe(
  persona: Persona,
  jornadas: readonly (JornadaDj | null)[],
  meses: readonly MesDj[],
): AvisoDj[] {
  const { liquidaciones, finiquitos } = persona;
  const conceptos = liquidaciones.flatMap((l) => l.conceptos);
  const avisos: AvisoDj[] = [];
  if (!persona.rut) {
    avisos.push(
      corregir('RUT no válido', 'Corríjalo en la ficha y genere la liquidación de nuevo.'),
    );
  }
  if (liquidaciones.length && !jornadas.some((j) => j !== null)) {
    avisos.push(
      corregir('Falta el tipo de jornada', 'Indique en la ficha si es completa o parcial.'),
    );
  }
  if (new Set(jornadas).size > 1 && jornadas.some((j) => j !== null)) {
    avisos.push(
      revisar(
        'Tiene más de una jornada',
        'Se informa jornada completa. Revise los meses con jornada parcial.',
      ),
    );
  }
  if (conceptos.some((c) => esHaber(c) && c.monto !== 0 && esTributable(c) === null)) {
    avisos.push(
      corregir(
        'Un haber no dice si paga impuesto',
        'Asigne su código en el Libro de remuneraciones.',
      ),
    );
  }
  if (liquidaciones.some(detalleNoCuadra)) {
    avisos.push(
      corregir(
        'Una liquidación no cuadra con su detalle',
        'Recalcule la nómina de ese mes o haga una rectificación.',
      ),
    );
  }
  if (meses.some((mes) => CAMPOS.some((campo) => mes[campo] < 0))) {
    avisos.push(
      corregir('Un mes queda con monto negativo', 'Revise las rectificaciones de ese mes.'),
    );
  }
  if (persona.pagoFueraDePlazo) {
    avisos.push(
      revisar(
        'Hay sueldos pagados después de abril',
        'No se incluyen: solo se declara lo pagado hasta abril del año siguiente.',
      ),
    );
  }
  if (liquidaciones.some((l) => !l.pagada)) {
    avisos.push(
      revisar(
        'Hay sueldos sin pago registrado',
        'Se incluyen igual. Solo se declaran si se pagan hasta abril del año siguiente.',
      ),
    );
  }
  if (liquidaciones.some((l) => l.esRectificacion && l.rebajaZona)) {
    avisos.push(
      revisar(
        'Rebaja de zona extrema con rectificación',
        'La columna trae la rebaja de la nómina original. Revise si cambió.',
      ),
    );
  }
  if (finiquitos.some((f) => !f.pagado)) {
    avisos.push(
      revisar('Finiquito sin pago registrado', 'Sus montos no se incluyen hasta que quede pagado.'),
    );
  }
  if (finiquitos.some((f) => f.pagado && f.lineas.some((l) => l.clave === OTRO_PAGO))) {
    avisos.push(
      revisar(
        'El finiquito tiene otro pago acordado',
        'No se incluye porque puede pagar impuesto. Defina en qué columna va.',
      ),
    );
  }
  return avisos;
}

function calcularMeses(persona: Persona, jornada: JornadaDj): MesDj[] {
  return Array.from({ length: MESES_DEL_ANIO }, (_, mes): MesDj => {
    const liquidaciones = persona.liquidaciones.filter((l) => mesDe(l.periodo) === mes);
    const finiquitos = persona.finiquitos.filter((f) => f.pagado && mesDe(f.termino) === mes);
    const conceptos = liquidaciones.flatMap((l) => l.conceptos);
    const porFiniquito = finiquitos.reduce(
      (total, f) =>
        total +
        f.lineas.reduce((s, l) => (FINIQUITO_NO_GRAVADO.has(l.clave) ? s + l.monto : s), 0) -
        f.descuentos.reduce((s, l) => (l.clave === APORTE_CESANTIA ? s + l.monto : s), 0),
      0,
    );
    const montos = {
      renta: Math.round(liquidaciones.reduce((total, l) => total + l.baseTributable, 0)),
      impuesto: Math.round(suma(conceptos, conCodigo(IMPUESTO))),
      mayorRetencion: Math.round(suma(conceptos, conCodigo(new Set([MAYOR_RETENCION])))),
      noGravada: Math.round(
        suma(conceptos, (c) => esHaber(c) && esTributable(c) === false) + porFiniquito,
      ),
      // La rectificación recalcula el mes entero: sumarla contaría la rebaja dos veces.
      zonaExtrema: Math.round(
        liquidaciones.reduce((t, l) => (l.esRectificacion ? t : t + (l.rebajaZona ?? 0)), 0),
      ),
      imponible: Math.round(liquidaciones.reduce((total, l) => total + l.baseImponible, 0)),
    };
    const conRenta = CAMPOS.some((campo) => montos[campo] !== 0);
    return { ...montos, codigo: finiquitos.length ? 'F' : conRenta ? jornada : '' };
  });
}

function sumarMontos(filas: readonly MontosDj[]): MontosDj {
  const total = montosEnCero();
  for (const fila of filas) for (const campo of CAMPOS) total[campo] += fila[campo];
  return total;
}

function actualizar(meses: readonly MesDj[], porcentajes: readonly number[]): MontosDj {
  return sumarMontos(
    meses.map((mes, i) => {
      const actualizado = montosEnCero();
      for (const campo of CAMPOS) actualizado[campo] = actualizarMonto(mes[campo], porcentajes[i]);
      return actualizado;
    }),
  );
}

/**
 * Declaración Jurada 1887 (Resolución Exenta SII 116 de 2026): rentas del artículo 42 N° 1 de la
 * Ley de la Renta por persona. Cada mes se actualiza con su porcentaje y después se suma, igual
 * que en el certificado N° 6.
 */
export function calcularDj1887(entrada: Entrada): Calculo {
  const { anio, jornadas } = entrada;
  const personas = agruparPorPersona(entrada)
    .map((persona) => {
      const suyas = jornadas.get(persona.idPersona ?? -1) ?? [];
      const jornada: JornadaDj = suyas.length && suyas.every((j) => j === 'P') ? 'P' : 'C';
      const meses = calcularMeses(persona, jornada);
      const informa = meses.some((mes) => mes.codigo !== '');
      return { persona, meses, informa, avisos: avisosDe(persona, suyas, meses) };
    })
    // Sin nada que informar solo se muestra si hay algo que revisar.
    .filter(({ informa, avisos }) => informa || avisos.length > 0)
    .sort((a, b) => Number(a.persona.rut?.rut ?? 0) - Number(b.persona.rut?.rut ?? 0));

  let casos = 0;
  const trabajadores = personas.map(({ persona, meses, informa, avisos }): TrabajadorDj => ({
    clave: persona.clave,
    idPersona: persona.idPersona,
    nombre: persona.nombre,
    rut: persona.rut?.rut ?? '',
    dv: persona.rut?.dv ?? '',
    informa,
    certificado: informa ? ++casos : 0,
    meses,
    anual: sumarMontos(meses),
    actualizado: actualizar(meses, anio.porcentajes),
    avisos,
  }));
  const conceptos = personas.flatMap(({ persona }) =>
    persona.liquidaciones.flatMap((l) => l.conceptos),
  );
  return {
    trabajadores,
    totales: {
      anual: sumarMontos(trabajadores.map((t) => t.anual)),
      actualizado: sumarMontos(trabajadores.map((t) => t.actualizado)),
      leyesSociales: Math.round(suma(conceptos, esLeySocial)),
      imponible: trabajadores.reduce(
        (total, t) =>
          total +
          t.meses.reduce((s, m, i) => s + actualizarMonto(m.imponible, anio.porcentajes[i]), 0),
        0,
      ),
      casos,
    },
  };
}
