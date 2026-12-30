import type { LiquidacionTrabajador } from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import type { PreviredAdvertencia, PreviredSeccionFicha } from '../models/previred-export.model';
import { descomponerRutPrevired } from './previred-archivo-105-posicion.rules';
import {
  esTecnicoExtranjeroSinCotizar,
  parsearNombreCompletoLiquidacion,
  type PreviredTrabajadorEnriquecido,
} from './previred-trabajador-datos.rules';

export interface EvaluarAptitudPreviredTrabajadorInput {
  trabajador: LiquidacionTrabajador;
  enriquecido: PreviredTrabajadorEnriquecido | null;
}

export interface AptitudPreviredTrabajadorResult {
  apto: boolean;
  bloqueos: string[];
  advertencias: PreviredAdvertencia[];
}

const PLACEHOLDER_NOMBRE = /^[\s—\-–]*$/;

function esPlaceholderNombre(valor: string | null | undefined): boolean {
  if (!valor?.trim()) return true;
  return PLACEHOLDER_NOMBRE.test(valor.trim()) || valor.trim() === '—';
}

function rutValidoPrevired(
  trabajador: LiquidacionTrabajador,
  enriquecido: PreviredTrabajadorEnriquecido | null,
): boolean {
  const rutRaw = enriquecido?.rut ?? trabajador.rut;
  if (!rutRaw?.trim()) return false;
  if (enriquecido?.rut && enriquecido.dv) {
    return descomponerRutPrevired(`${enriquecido.rut}-${enriquecido.dv}`) !== null;
  }
  const normalizado = rutRaw.replace(/\./g, '').trim();
  if (normalizado.includes('-')) {
    return descomponerRutPrevired(normalizado) !== null;
  }
  return false;
}

export function evaluarAptitudPreviredTrabajador(
  input: EvaluarAptitudPreviredTrabajadorInput,
): AptitudPreviredTrabajadorResult {
  const { trabajador, enriquecido } = input;
  const nombre = trabajador.nombreTrabajador?.trim() || 'Trabajador';
  const advertencias: PreviredAdvertencia[] = [];
  const bloquear = (texto: string, seccion?: PreviredSeccionFicha) =>
    advertencias.push({ nivel: 'bloqueo', mensaje: `${nombre}: ${texto}`, seccion });

  if (trabajador.idPersona == null) {
    bloquear('sin persona vinculada en la liquidación.');
  }

  if (!enriquecido) {
    bloquear(
      'ficha no disponible para Previred. Complete datos personales y previsionales.',
      'general',
    );
  }

  if (!rutValidoPrevired(trabajador, enriquecido)) {
    bloquear('RUT no válido para el archivo Previred.', 'general');
  }

  const parsed = parsearNombreCompletoLiquidacion(trabajador.nombreTrabajador);
  const apellidoPaterno = enriquecido?.apellidoPaterno ?? parsed.apellidoPaterno;
  const nombres = enriquecido?.nombres ?? parsed.nombres;

  if (esPlaceholderNombre(apellidoPaterno)) {
    bloquear('falta apellido paterno en ficha.', 'general');
  }
  if (esPlaceholderNombre(nombres)) {
    bloquear('faltan nombres en ficha.', 'general');
  }

  if (!enriquecido?.sexo) {
    bloquear('falta sexo registral en ficha.', 'general');
  }

  const regimen = enriquecido?.regimenPrevisional ?? 'AFP';
  if (regimen === 'AFP' && (!enriquecido?.codigoAfp || enriquecido.codigoAfp === '00')) {
    bloquear('AFP no reconocida. Revise previsión en ficha.', 'prevision');
  }

  if (enriquecido && esTecnicoExtranjeroSinCotizar(enriquecido)) {
    // Exento de salud por la Ley 18.156: no hay institución que informar.
  } else if (!enriquecido?.saludTipo) {
    bloquear('falta institución de salud en ficha.', 'prevision');
  } else if (!enriquecido.codigoSalud || enriquecido.codigoSalud === '00') {
    bloquear('salud no reconocida para Previred. Revise ficha.', 'prevision');
  }

  const bloqueos = advertencias.map((advertencia) => advertencia.mensaje);

  return {
    apto: bloqueos.length === 0,
    bloqueos,
    advertencias,
  };
}

export function resumenAptitudPreviredLote(
  resultados: readonly AptitudPreviredTrabajadorResult[],
): { listos: number; noAptos: number; total: number } {
  const noAptos = resultados.filter((r) => !r.apto).length;
  return {
    total: resultados.length,
    listos: resultados.length - noAptos,
    noAptos,
  };
}
