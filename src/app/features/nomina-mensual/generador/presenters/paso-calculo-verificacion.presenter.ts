import { FileSearch } from 'lucide-angular/src/icons';

import type {
  TrabajadorCalculoIdentidad,
  VerificacionCalculoServidor,
} from '../../models/calculo-servidor-verificacion.models';
import type { DiferenciaCalculoTrabajador } from '../../rules/calculo-servidor-comparacion.rules';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { PasoAviso } from '../containers/nomina-mensual-v2-container/components/nomina-mensual-v2-paso-marco/nomina-mensual-v2-paso-marco.component';

/**
 * CALC-SRV-01: qué muestra el paso Cálculo según la última verificación del
 * servidor. Solo cuenta si verificó el cálculo vigente (mismo snapshot): una
 * verificación de un cálculo anterior no dice nada del actual.
 */
export interface VistaVerificacionServidor {
  /** El servidor obtuvo el mismo resultado para el cálculo vigente. */
  verificado: boolean;
  /** Aviso a mostrar si el servidor obtuvo montos distintos. */
  aviso: PasoAviso | null;
}

export const ID_AVISO_VERIFICACION_SERVIDOR = 'verificacion-servidor';

const SIN_VERIFICACION: VistaVerificacionServidor = { verificado: false, aviso: null };

export function presentarVerificacionServidor(
  verificacion: VerificacionCalculoServidor | null,
  idCalculoVigente: number | null | undefined,
): VistaVerificacionServidor {
  if (!verificacion || idCalculoVigente == null || verificacion.idCalculoPeriodo !== idCalculoVigente) {
    return SIN_VERIFICACION;
  }
  if (verificacion.coincide) {
    return { verificado: true, aviso: null };
  }
  const n = verificacion.trabajadoresConDiferencia;
  const trabajadores = n === 1 ? '1 trabajador' : `${n} trabajadores`;
  return {
    verificado: false,
    aviso: {
      id: ID_AVISO_VERIFICACION_SERVIDOR,
      tono: 'revisar',
      texto:
        `La verificación del servidor obtuvo montos distintos en ${trabajadores}. ` +
        'Recalcule la nómina; si el aviso sigue, revise los datos de esos trabajadores antes de cerrar.',
      accion: 'Ver diferencias por trabajador',
      accionIcono: FileSearch,
    },
  };
}

// ---------------------------------------------------------------------------
// Modal de diferencias por trabajador
// ---------------------------------------------------------------------------

export interface LineaDiferenciaVista {
  campo: string;
  guardado: string;
  servidor: string;
  /** Servidor menos guardado, solo para montos. `—` si no aplica. */
  diferencia: string;
}

export interface TrabajadorDiferenciaVista {
  idPersona: number;
  nombre: string;
  rut: string;
  lineas: LineaDiferenciaVista[];
}

const ETIQUETA_CAMPO: Record<DiferenciaCalculoTrabajador['campo'], string> = {
  presencia: 'Incluido en el cálculo',
  estado: 'Estado',
  totalHaberes: 'Total haberes',
  totalDescuentos: 'Total descuentos',
  liquidoAPago: 'Líquido a pago',
  baseImponiblePrevisional: 'Base imponible',
  baseTributable: 'Base tributable',
  cotizacionAfp: 'AFP',
  cotizacionSalud: 'Salud',
  cotizacionAfc: 'Seguro de cesantía',
  impuestoUnico: 'Impuesto único',
};

const ETIQUETA_ESTADO: Record<string, string> = {
  calculado_preliminar: 'Calculado',
  con_advertencias: 'Con advertencias',
  con_bloqueos: 'Con bloqueos',
};

function valorVista(campo: DiferenciaCalculoTrabajador['campo'], valor: number | string | null): string {
  if (campo === 'presencia') return valor ? 'Sí' : 'No';
  if (valor == null) return '—';
  if (typeof valor === 'number') return formatearClp(valor);
  return ETIQUETA_ESTADO[valor] ?? valor;
}

function diferenciaVista(d: DiferenciaCalculoTrabajador): string {
  if (typeof d.guardado !== 'number' || typeof d.servidor !== 'number') return '—';
  const delta = d.servidor - d.guardado;
  if (delta === 0) return formatearClp(0);
  return `${delta > 0 ? '+' : '-'}${formatearClp(Math.abs(delta))}`;
}

/** Agrupa las diferencias por trabajador, en el orden en que llegaron (por id de persona). */
export function presentarDiferenciasPorTrabajador(
  diferencias: readonly DiferenciaCalculoTrabajador[],
  identidades: readonly TrabajadorCalculoIdentidad[],
): TrabajadorDiferenciaVista[] {
  const porId = new Map(identidades.map((t) => [t.idPersona, t]));
  const grupos = new Map<number, TrabajadorDiferenciaVista>();
  for (const d of diferencias) {
    let grupo = grupos.get(d.idPersona);
    if (!grupo) {
      const identidad = porId.get(d.idPersona);
      grupo = {
        idPersona: d.idPersona,
        nombre: identidad?.nombre || `Trabajador ${d.idPersona}`,
        rut: identidad?.rut || '—',
        lineas: [],
      };
      grupos.set(d.idPersona, grupo);
    }
    grupo.lineas.push({
      campo: ETIQUETA_CAMPO[d.campo],
      guardado: valorVista(d.campo, d.guardado),
      servidor: valorVista(d.campo, d.servidor),
      diferencia: diferenciaVista(d),
    });
  }
  return [...grupos.values()];
}
