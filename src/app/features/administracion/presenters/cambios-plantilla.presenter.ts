import type { Clausula, CuandoClausula } from '../models/plantilla-contrato.model';
import {
  type CambioClausula,
  type CampoCambio,
  type DetalleCambio,
  type VersionClausula,
  marcarDiferencia,
} from '../rules/cambios-plantilla.rules';
import { OPCIONES_CUANDO } from './plantillas-contrato.presenter';

const CAMPOS: Readonly<Record<CampoCambio, string>> = {
  titulo: 'Título',
  texto: 'Texto',
  cuando: 'Cuándo se usa',
  lugar: 'Lugar',
};

const TIPOS: Readonly<Record<CambioClausula['tipo'], string>> = {
  agregada: 'Agregada',
  quitada: 'Quitada',
  cambiada: 'Cambiada',
};

const textoCuando = (cuando: string): string =>
  OPCIONES_CUANDO.find(({ id }) => id === (cuando as CuandoClausula))?.texto ?? cuando;

function filaDetalle({ campo, antes, ahora }: DetalleCambio, tipo: CambioClausula['tipo']) {
  const leer = (valor: string) => (campo === 'cuando' && valor ? textoCuando(valor) : valor);
  const [a, b] = [leer(antes), leer(ahora)];
  // Un «Lugar» o un «Cuándo» cambia entero: marcar una parte no ayuda.
  const parcial = campo === 'titulo' || campo === 'texto';
  return {
    campo: CAMPOS[campo],
    antes: parcial ? marcarDiferencia(a, b) : ([a, '', ''] as const),
    ahora: parcial ? marcarDiferencia(b, a) : ([b, '', ''] as const),
    sinAntes: a ? '' : tipo === 'agregada' ? 'No estaba' : 'Sin texto',
    sinAhora: b ? '' : tipo === 'quitada' ? 'Se quitó' : 'Sin texto',
  };
}

/** La matriz: por cada cláusula, qué cambió, cómo estaba y cómo queda. */
export function filasCambios(cambios: readonly CambioClausula[]) {
  return cambios.map(({ clave, titulo, tipo, detalles }) => ({
    clave,
    tipo,
    tipoTexto: TIPOS[tipo],
    titulo: titulo || 'Cláusula nueva',
    detalles: detalles.map((detalle) => filaDetalle(detalle, tipo)),
  }));
}
export type FilaCambio = ReturnType<typeof filasCambios>[number];

/** «Cambiada: Jornada. Quitada: Zona de trabajo», para buscar y para la planilla. */
export function resumenCambios(filas: readonly FilaCambio[]): string {
  return Object.values(TIPOS)
    .map((tipo) => [tipo, filas.filter(({ tipoTexto }) => tipoTexto === tipo)] as const)
    .filter(([, deEsteTipo]) => deEsteTipo.length > 0)
    .map(([tipo, deEsteTipo]) => `${tipo}: ${deEsteTipo.map((fila) => fila.titulo).join(', ')}`)
    .join('. ');
}

/** Las cláusulas que trae un registro del historial. `null`: es anterior a CON-05. */
export function clausulasRegistro(valor: unknown): VersionClausula[] | null {
  if (!Array.isArray(valor)) return null;
  return valor.flatMap((una: Partial<Record<keyof Clausula, unknown>> | null) => {
    if (typeof una?.clave !== 'string' || typeof una.titulo !== 'string') return [];
    const texto = typeof una.texto === 'string' ? { texto: una.texto } : {};
    const { clave, titulo } = una;
    return [{ clave, titulo, cuando: String(una.cuando) as CuandoClausula, ...texto }];
  });
}
