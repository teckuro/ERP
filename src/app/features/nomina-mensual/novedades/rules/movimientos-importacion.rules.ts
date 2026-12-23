import type { ConceptoListado } from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type { MovimientoVista, PersonaMovimientos } from '../models/movimiento-vista.model';
import { normalizarTexto } from '../presenters/movimientos-vista.presenter';

export const MAXIMO_FILAS_IMPORTACION = 1000;

export const COLUMNAS_IMPORTACION = ['RUT o nombre', 'Concepto', 'Monto'] as const;

export interface FilaImportacion {
  /** Número de fila en el archivo, contando los títulos. */
  fila: number;
  persona: PersonaMovimientos | null;
  concepto: ConceptoListado | null;
  /** Lo escrito en el archivo, o el nombre de la ficha si se encontró. */
  nombre: string;
  nombreConcepto: string;
  monto: number | null;
  /** Vacío si se puede importar. */
  problema: string;
}

export interface FilaImportable extends FilaImportacion {
  persona: PersonaMovimientos;
  concepto: ConceptoListado;
  monto: number;
}

export interface AnalisisImportacion {
  total: number;
  listas: FilaImportable[];
  conProblema: FilaImportacion[];
  /** El archivo completo no sirve: faltan columnas, está vacío o es muy grande. */
  error: string;
}

export interface FuentesImportacion {
  personas: readonly PersonaMovimientos[];
  conceptos: readonly ConceptoListado[];
  movimientos: readonly MovimientoVista[];
}

/** Revisa cada fila antes de guardar: nada se importa sin mostrar primero qué está mal. */
export function analizarImportacion(
  celdas: readonly (readonly string[])[],
  fuentes: FuentesImportacion,
): AnalisisImportacion {
  const inicio = celdas.findIndex((fila) => fila.some((celda) => celda.trim()));
  if (inicio < 0) return conError('El archivo está vacío.');
  const columnas = ubicarColumnas(celdas[inicio]);
  if (!columnas) {
    return conError(
      'La primera fila debe tener los títulos «RUT o nombre», «Concepto» y «Monto». Puede partir de la planilla vacía.',
    );
  }
  const filas = celdas
    .map((celda, indice) => ({ celda, fila: indice + 1 }))
    .slice(inicio + 1)
    .filter(({ celda }) => celda.some((valor) => valor.trim()));
  if (filas.length === 0) return conError('El archivo solo trae los títulos.');
  if (filas.length > MAXIMO_FILAS_IMPORTACION) {
    return conError(
      `El archivo trae ${filas.length} filas y el máximo es ${MAXIMO_FILAS_IMPORTACION}. Divídalo en dos.`,
    );
  }

  const revisar = crearRevision(fuentes);
  const revisadas = filas.map(({ celda, fila }) =>
    revisar(fila, {
      persona: (celda[columnas.persona] ?? '').trim(),
      concepto: (celda[columnas.concepto] ?? '').trim(),
      monto: (celda[columnas.monto] ?? '').trim(),
    }),
  );
  return {
    total: revisadas.length,
    listas: revisadas.filter((fila): fila is FilaImportable => !fila.problema),
    conProblema: revisadas.filter((fila) => fila.problema),
    error: '',
  };
}

function conError(error: string): AnalisisImportacion {
  return { total: 0, listas: [], conProblema: [], error };
}

function ubicarColumnas(
  titulos: readonly string[],
): { persona: number; concepto: number; monto: number } | null {
  const normalizados = titulos.map(normalizarTexto);
  const buscar = (...nombres: string[]) =>
    normalizados.findIndex((titulo) => nombres.some((nombre) => titulo.startsWith(nombre)));
  const persona = buscar('rut', 'nombre', 'trabajador');
  const concepto = buscar('concepto');
  const monto = buscar('monto');
  return persona < 0 || concepto < 0 || monto < 0 ? null : { persona, concepto, monto };
}

function crearRevision(fuentes: FuentesImportacion) {
  const personasPorRut = new Map(
    fuentes.personas.map((persona) => [normalizarRut(persona.rut), persona]),
  );
  const personasPorNombre = agrupar(fuentes.personas, (persona) => normalizarTexto(persona.nombre));
  const conceptosPorCodigo = new Map(
    fuentes.conceptos.map((concepto) => [normalizarTexto(concepto.codigo), concepto]),
  );
  const conceptosPorNombre = agrupar(fuentes.conceptos, (concepto) =>
    normalizarTexto(concepto.nombre),
  );
  const registrados = new Set(
    fuentes.movimientos
      .filter((movimiento) => movimiento.tipo === 'mes' && movimiento.estado !== 'anulado')
      .map((movimiento) =>
        claveMovimiento(movimiento.idPersona, movimiento.novedad?.idConcepto, movimiento.monto),
      ),
  );
  const enArchivo = new Map<string, number>();

  return (
    fila: number,
    texto: { persona: string; concepto: string; monto: string },
  ): FilaImportacion => {
    const porNombre = personasPorNombre.get(normalizarTexto(texto.persona)) ?? [];
    const persona =
      personasPorRut.get(normalizarRut(texto.persona)) ??
      (porNombre.length === 1 ? porNombre[0] : null);
    const conceptos = conceptosPorNombre.get(normalizarTexto(texto.concepto)) ?? [];
    const concepto =
      conceptosPorCodigo.get(normalizarTexto(texto.concepto)) ??
      (conceptos.length === 1 ? conceptos[0] : null);
    const monto = leerMontoEntero(texto.monto);

    const problema = !texto.persona
      ? 'falta el RUT o el nombre'
      : porNombre.length > 1 && !persona
        ? 'hay más de una persona con ese nombre, use el RUT'
        : !persona
          ? 'no está en la dotación'
          : !texto.concepto
            ? 'falta el concepto'
            : conceptos.length > 1 && !concepto
              ? `hay más de un concepto «${texto.concepto}», use el código`
              : !concepto
                ? `no existe el concepto «${texto.concepto}»`
                : problemaMonto(texto.monto, monto) ||
                  problemaRepetido(fila, persona, concepto, monto);

    return {
      fila,
      persona,
      concepto,
      nombre: persona?.nombre ?? (texto.persona || 'Sin nombre'),
      nombreConcepto: concepto?.nombre ?? texto.concepto,
      monto,
      problema,
    };
  };

  function problemaRepetido(
    fila: number,
    persona: PersonaMovimientos,
    concepto: ConceptoListado,
    monto: number | null,
  ): string {
    const clave = claveMovimiento(persona.idPersona, concepto.idConcepto, monto);
    if (registrados.has(clave)) return 'ya está registrado este mes con el mismo monto';
    const anterior = enArchivo.get(clave);
    if (anterior != null) return `está repetida, es igual a la fila ${anterior}`;
    enArchivo.set(clave, fila);
    return '';
  }
}

function problemaMonto(texto: string, monto: number | null): string {
  if (!texto) return 'falta el monto';
  if (monto == null) return 'el monto no es un número sin decimales';
  return monto > 0 ? '' : 'el monto debe ser mayor que 0';
}

/** «84500», «84.500» o «$ 84.500». Con decimales o letras devuelve `null`. */
export function leerMontoEntero(texto: string): number | null {
  const limpio = texto.replace(/[$\s\u00a0]/g, '');
  if (!/^-?(\d+|\d{1,3}(\.\d{3})+)$/.test(limpio)) return null;
  const valor = Number(limpio.replace(/\./g, ''));
  return Number.isSafeInteger(valor) ? valor : null;
}

function normalizarRut(rut: string): string {
  return rut
    .replace(/[^0-9kK]/g, '')
    .replace(/^0+/, '')
    .toUpperCase();
}

function claveMovimiento(
  idPersona: number,
  idConcepto: number | null | undefined,
  monto: number | null,
): string {
  return `${idPersona}|${idConcepto ?? ''}|${monto ?? ''}`;
}

function agrupar<T>(items: readonly T[], clave: (item: T) => string): Map<string, T[]> {
  const grupos = new Map<string, T[]>();
  for (const item of items) {
    const valor = clave(item);
    const grupo = grupos.get(valor);
    if (grupo) grupo.push(item);
    else grupos.set(valor, [item]);
  }
  return grupos;
}
