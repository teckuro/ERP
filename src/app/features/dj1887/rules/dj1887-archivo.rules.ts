import type { DeclaracionDj, TrabajadorDj } from '../models/dj1887.model';

/**
 * Archivo para «Importación de datos» del SII, una línea por persona y sin encabezado:
 * campos separados por `;`, RUT y dígito en columnas distintas, montos enteros sin separador de
 * miles, cero en los montos sin valor y los meses sin renta en blanco. Columnas del formulario
 * del año tributario 2027 (Resolución Exenta SII 116 de 2026), que ya no pide el préstamo tasa 0 %
 * ni las horas semanales. El manual de importación del SII (orden, RUT y largos)
 * todavía describe AT 2024 en adelante, con esas dos columnas: revisarlo antes de presentar.
 */
function lineaDj1887(t: TrabajadorDj): string {
  const { renta, impuesto, mayorRetencion, noGravada } = t.actualizado;
  /** El ERP no maneja rentas exentas (C33) ni la franquicia del DL 889 (C9). */
  const exenta = 0;
  const zonaExtrema = 0;
  return [
    t.rut, // C2
    t.dv,
    renta, // C3
    impuesto, // C4
    mayorRetencion, // C5
    noGravada, // C8
    exenta, // C33
    zonaExtrema, // C9
    ...t.meses.map((mes) => mes.codigo), // C19 a C30
    t.certificado, // C31
    ...t.meses.map((mes) => mes.renta), // C37 a C48: C3 más C9 del mes, sin actualizar
  ].join(';');
}

export const personasDelArchivo = (declaracion: DeclaracionDj): TrabajadorDj[] =>
  declaracion.trabajadores.filter((t) => t.informa);

/** Alguien con algo que corregir, aunque no se informe, deja la declaración incompleta. */
export const porCorregirDj = (declaracion: DeclaracionDj): TrabajadorDj[] =>
  declaracion.trabajadores.filter((t) => t.avisos.some((a) => a.nivel === 'corregir'));

export function puedeDescargarDj(declaracion: DeclaracionDj | null): declaracion is DeclaracionDj {
  return (
    !!declaracion &&
    personasDelArchivo(declaracion).length > 0 &&
    porCorregirDj(declaracion).length === 0
  );
}

export function generarArchivoDj1887(declaracion: DeclaracionDj): string {
  return personasDelArchivo(declaracion)
    .map((t) => `${lineaDj1887(t)}\r\n`)
    .join('');
}

export function descargarArchivoDj1887(declaracion: DeclaracionDj, anioTributario: number): void {
  // Sin BOM: el SII lo leería como parte del primer RUT.
  const url = URL.createObjectURL(
    new Blob([generarArchivoDj1887(declaracion)], { type: 'text/csv' }),
  );
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `dj1887-at${anioTributario}.csv`;
  enlace.click();
  URL.revokeObjectURL(url);
}
