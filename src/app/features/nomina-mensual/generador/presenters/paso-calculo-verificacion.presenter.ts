import type {
  TrabajadorCalculoIdentidad,
  VerificacionCalculoServidor,
} from '../../models/calculo-servidor-verificacion.models';
import type { DiferenciaCalculoTrabajador } from '../../rules/calculo-servidor-comparacion.rules';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { PasoAviso } from '../models/nomina-paso-aviso.models';

/**
 * CALC-SRV-01/02: qué muestra el paso Cálculo según la última verificación del
 * servidor. Solo cuenta si verificó el cálculo vigente (mismo snapshot): una
 * verificación de un cálculo anterior no dice nada del actual.
 */
export interface VistaVerificacionServidor {
  /** El servidor obtuvo el mismo resultado para el cálculo vigente. */
  verificado: boolean;
  /** El servidor está verificando el cálculo en este momento. */
  verificando: boolean;
  /** Aviso a mostrar si el servidor obtuvo montos distintos o falta verificar. */
  aviso: PasoAviso | null;
}

export interface ContextoVerificacionServidor {
  /** Verificación en curso o fallida en esta sesión para la nómina. */
  fase?: 'verificando' | 'error' | null;
  /** CALC-SRV-02: la empresa exige la verificación para aprobar la nómina. */
  obligatoria?: boolean;
  /** Se puede pedir una verificación (la configuración la tiene activa). */
  puedeVerificar?: boolean;
}

/** Aviso de diferencias: su acción abre el modal por trabajador. */
export const ID_AVISO_VERIFICACION_SERVIDOR = 'verificacion-servidor';
/** Aviso de verificación pendiente o fallida: su acción pide verificar de nuevo. */
export const ID_AVISO_VERIFICAR_SERVIDOR = 'verificar-servidor';

const SIN_VERIFICACION: VistaVerificacionServidor = { verificado: false, verificando: false, aviso: null };

export function presentarVerificacionServidor(
  verificacion: VerificacionCalculoServidor | null,
  idCalculoVigente: number | null | undefined,
  contexto: ContextoVerificacionServidor = {},
): VistaVerificacionServidor {
  if (idCalculoVigente == null) return SIN_VERIFICACION;
  if (contexto.fase === 'verificando') {
    return { verificado: false, verificando: true, aviso: null };
  }

  const obligatoria = contexto.obligatoria === true;
  const aplica = !!verificacion && verificacion.idCalculoPeriodo === idCalculoVigente;

  if (aplica && verificacion.coincide) {
    return { verificado: true, verificando: false, aviso: null };
  }

  if (aplica) {
    const n = verificacion.trabajadoresConDiferencia;
    const trabajadores = n === 1 ? '1 trabajador' : `${n} trabajadores`;
    const cierre = obligatoria
      ? 'No podrá aprobar la nómina hasta que el cálculo coincida.'
      : 'Si el aviso sigue, revise los datos de esos trabajadores antes de cerrar.';
    return {
      verificado: false,
      verificando: false,
      aviso: {
        id: ID_AVISO_VERIFICACION_SERVIDOR,
        tono: 'revisar',
        texto: `La verificación del servidor obtuvo montos distintos en ${trabajadores}. Recalcule la nómina. ${cierre}`,
        accion: 'Ver diferencias por trabajador',
      },
    };
  }

  const puedeVerificar = contexto.puedeVerificar === true;
  const accion = puedeVerificar
    ? { accion: 'Verificar de nuevo en el servidor' }
    : {};

  if (contexto.fase === 'error') {
    return {
      verificado: false,
      verificando: false,
      aviso: {
        id: ID_AVISO_VERIFICAR_SERVIDOR,
        tono: 'revisar',
        texto: obligatoria
          ? 'No fue posible verificar el cálculo en el servidor. Sin esta verificación no podrá aprobar la nómina.'
          : 'No fue posible verificar el cálculo en el servidor.',
        ...accion,
      },
    };
  }

  if (obligatoria) {
    return {
      verificado: false,
      verificando: false,
      aviso: {
        id: ID_AVISO_VERIFICAR_SERVIDOR,
        tono: 'revisar',
        texto: puedeVerificar
          ? 'El servidor aún no verifica este cálculo. Sin esta verificación no podrá aprobar la nómina.'
          : 'La empresa exige que el servidor verifique el cálculo para aprobar la nómina, pero la verificación no está activa en esta instalación. Avise al administrador.',
        ...accion,
      },
    };
  }

  return SIN_VERIFICACION;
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
  cotizacionSis: 'SIS (empresa)',
  cotizacionSanna: 'SANNA (empresa)',
  cotizacionLey16744: 'Accidentes del trabajo (empresa)',
  cotizacionRentabilidadProtegida: 'Rentabilidad protegida (empresa)',
  cotizacionExpectativaVida: 'Expectativa de vida (empresa)',
  cotizacionCuentaIndividualEmpleador: 'Cuenta individual (empresa)',
  cotizacionTrabajoPesadoEmpleador: 'Trabajo pesado (empresa)',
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
