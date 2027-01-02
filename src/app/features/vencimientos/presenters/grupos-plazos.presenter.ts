import type { ObligacionMensual } from '../models/vencimiento.model';
import {
  FAMILIAS_VENCIMIENTO,
  familiaDe,
  tituloFamilia,
} from '../rules/familias-vencimiento.rules';
import { accionDePlazo } from '../rules/plazos-regla.rules';
import type { FilaVencimiento } from './vencimientos-vista.presenter';

/** Se distinguen por la forma del punto: grande, chico o hueco. */
export type ClasePlazo = 'empresa' | 'persona' | 'recordatorio';

/** Lo mismo que hacer para una o más personas. Lo de la empresa y los recordatorios van de a uno. */
export interface GrupoPlazos {
  clave: string;
  clase: ClasePlazo;
  /** El título completo es `accion` y `persona`: el nombre se lee más fuerte. */
  accion: string;
  persona: string;
  titulo: string;
  detalle: string;
  /** Texto del botón cuando el grupo manda en su día. */
  boton: string;
  filas: readonly FilaVencimiento[];
}

const ORDEN_EMPRESA: readonly ObligacionMensual[] = ['sueldos', 'previred', 'libro'];
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'san', 'santa']);

export const clasePlazo = ({
  mensual,
  tipo,
}: Pick<FilaVencimiento, 'mensual' | 'tipo'>): ClasePlazo =>
  mensual ? 'empresa' : tipo === 'Recordatorio' ? 'recordatorio' : 'persona';

/** «Ana María Soto Pérez» → «Ana Soto». Con partículas no se acorta: se cortaría mal el apellido. */
export function nombreCorto(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  if (partes.length < 3 || partes.some((parte) => PARTICULAS.has(parte.toLowerCase()))) {
    return partes.join(' ');
  }
  return `${partes[0]} ${partes.length === 3 ? partes[1] : partes[partes.length - 2]}`;
}

function personas(filas: readonly FilaVencimiento[]): string {
  const nombres = filas.slice(0, 2).map((fila) => nombreCorto(fila.persona || 'Sin nombre'));
  const otros = filas.length - nombres.length;
  return otros ? `${nombres.join(', ')} y ${otros} más` : nombres.join(' y ');
}

function orden(fila: FilaVencimiento): number {
  if (fila.mensual) return ORDEN_EMPRESA.indexOf(fila.mensual.obligacion);
  if (fila.tipo === 'Recordatorio') return 99;
  const familia = FAMILIAS_VENCIMIENTO.indexOf(familiaDe(fila));
  return ORDEN_EMPRESA.length + (familia < 0 ? FAMILIAS_VENCIMIENTO.length : familia);
}

function presentarGrupo(clave: string, filas: FilaVencimiento[]): GrupoPlazos {
  const [primera] = filas;
  const clase = clasePlazo(primera);
  if (filas.length > 1) {
    const titulo = tituloFamilia(familiaDe(primera), filas.length, primera.dias < 0);
    const boton = `Ver las ${filas.length} personas`;
    return {
      clave,
      clase,
      accion: titulo,
      persona: '',
      titulo,
      detalle: personas(filas),
      boton,
      filas,
    };
  }
  const { titulo, detalle, persona = '' } = primera;
  const conNombre = persona !== '' && titulo.endsWith(persona);
  return {
    clave,
    clase,
    accion: conNombre ? titulo.slice(0, -persona.length).trim() : titulo,
    persona: conNombre ? persona : '',
    titulo,
    detalle:
      clase === 'recordatorio' && detalle !== 'Recordatorio propio'
        ? `Recordatorio. ${detalle}`
        : detalle,
    boton: clase === 'recordatorio' ? 'Ver recordatorio' : accionDePlazo(primera),
    filas,
  };
}

/** `ambito` distingue la clave de un grupo de la del mismo grupo en otro día. */
export function agruparPlazos(filas: readonly FilaVencimiento[], ambito: string): GrupoPlazos[] {
  const grupos = new Map<string, FilaVencimiento[]>();
  for (const fila of [...filas].sort((a, b) => orden(a) - orden(b))) {
    const clave = `${ambito}|${clasePlazo(fila) === 'persona' ? familiaDe(fila) : fila.id}`;
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(fila);
    else grupos.set(clave, [fila]);
  }
  return [...grupos].map(([clave, juntas]) => presentarGrupo(clave, juntas));
}
