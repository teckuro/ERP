import { columnaDe } from '../../../shared/components/ui/regla-dias/regla-dias.rules';
import { nominasAnterioresAbiertas } from '../../nomina-mensual/rules/nomina-creacion-ui.rules';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import type { AvanceMes, EtapaMes } from '../../proceso-mes/models/avance-mes.model';
import { nominaLegalDelMes } from '../../proceso-mes/rules/avance-mes.rules';
import type { ObligacionMensual, Vencimiento } from '../../vencimientos/models/vencimiento.model';
import { accionDePlazo, type PlazoMensual } from '../../vencimientos/rules/plazos-regla.rules';
import { diasEntre, moverPeriodo, nombreMes } from '../../vencimientos/rules/vencimientos.rules';
import type { ResumenAtencionItem } from './resumen-operativo.rules';

/**
 * Resumen cuelga de cada plazo lo que falta para cumplirlo, en orden. Lo que se puede hacer hoy va
 * primero; después, solo lo siguiente que espera a otra tarea.
 */

export interface TareaHilo {
  id: string;
  /** «Cerrar la nómina de diciembre». */
  titulo: string;
  detalle: string;
  accion: string;
  ruta: string;
  queryParams?: Record<string, string>;
  /** Líquido del mes, al pagar sueldos. */
  monto?: number;
  /** Todavía no se puede hacer: cuándo, y la tarea que la frena si está a la vista. */
  espera?: { cuando: string; antes: TareaHilo | null };
  /** No se pudo consultar: se ofrece reintentar, nunca se da por lista. */
  falla?: boolean;
  /** Varias del mismo tipo, cada una con su enlace. */
  partes?: readonly { etiqueta: string; nombre: string; ruta: string }[];
}

export interface GrupoHilo {
  id: string;
  tipo: 'plazo' | 'atraso' | 'suelto';
  titulo: string;
  cuando: string;
  /** Vence hoy o mañana. */
  pronto: boolean;
  fecha: string | null;
  listas: TareaHilo[];
  espera: TareaHilo | null;
}

export interface EntradaHilos {
  hoy: string;
  /** `null`: no se pudo leer el calendario. */
  plazos: readonly PlazoMensual[] | null;
  vencimientos: readonly Vencimiento[];
  /** Avance del mes de hoy, aunque la cabecera muestre otro. */
  avance: AvanceMes | null;
  atencion: readonly ResumenAtencionItem[];
  nominas: readonly NominaPeriodoResumen[];
}

const NOMBRE_PLAZO: Readonly<Record<ObligacionMensual, string>> = {
  sueldos: 'Sueldos',
  previred: 'Previred',
  libro: 'Libro',
};

const TAREA_PLAZO: Readonly<Record<ObligacionMensual, string>> = {
  sueldos: 'Pagar los sueldos',
  previred: 'Declarar Previred',
  libro: 'Enviar el Libro',
};

const ORDENES: Readonly<Record<string, string>> = {
  Aprobar: 'Apruebe',
  Autorizar: 'Autorice',
  Cargar: 'Cargue',
  Cerrar: 'Cierre',
  Completar: 'Complete',
  Confirmar: 'Confirme',
  Continuar: 'Continúe',
  Corregir: 'Corrija',
  Crear: 'Cree',
  Declarar: 'Declare',
  Enviar: 'Envíe',
  Generar: 'Genere',
  Pagar: 'Pague',
  Rectificar: 'Rectifique',
  Revisar: 'Revise',
};

/** «Cerrar la nómina» se vuelve «Cierre la nómina»; lo que no parte con un verbo queda igual. */
export function comoOrden(titulo: string): string {
  const [verbo, ...resto] = titulo.split(' ');
  return [ORDENES[verbo] ?? verbo, ...resto].join(' ');
}

export const enMinuscula = (texto: string): string =>
  texto.charAt(0).toLowerCase() + texto.slice(1);

const enMayuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);

const parteFecha = (fecha: string, opciones: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('es-CL', { ...opciones, timeZone: 'UTC' }).format(new Date(fecha));

/** «Miércoles 13» o, si es de otro mes, «Lunes 15 de febrero». */
export function diaCorto(fecha: string, hoy: string): string {
  const dia = `${enMayuscula(parteFecha(fecha, { weekday: 'long' }))} ${Number(fecha.slice(8))}`;
  return fecha.slice(0, 7) === hoy.slice(0, 7)
    ? dia
    : `${dia} de ${parteFecha(fecha, { month: 'long' })}`;
}

export function cuandoVence(fecha: string, hoy: string): string {
  const dias = diasEntre(hoy, fecha);
  if (dias === 0) return 'Vence hoy';
  return dias === 1 ? 'Vence mañana' : `${diaCorto(fecha, hoy)}, en ${dias} días`;
}

/** El mes pasado se entiende sin el año, también en enero. */
function mesCercano(periodo: string, hoy: string): string {
  const nombre = nombreMes(periodo, hoy);
  return periodo === moverPeriodo(hoy.slice(0, 7), -1) ? nombre.split(' ')[0] : nombre;
}

function deAtencion(
  atencion: readonly ResumenAtencionItem[],
  id: string,
  titulo: (cantidad: number) => string,
  accion: string,
  detalle?: string,
): TareaHilo[] {
  const item = atencion.find((uno) => uno.id === id);
  if (!item) return [];
  const [ruta, query] = item.ruta.split('?');
  return [
    {
      id,
      titulo: titulo(item.cantidad ?? 1),
      detalle: detalle ?? item.detalle,
      accion,
      ruta,
      ...(query && { queryParams: Object.fromEntries(new URLSearchParams(query)) }),
    },
  ];
}

const varios = (n: number, uno: string, muchos: string): string => `${n} ${n === 1 ? uno : muchos}`;

/** «9 activos y 5 en alta»: el resto de la frase ya lo dice el título. */
const detalleFichas = (atencion: readonly ResumenAtencionItem[]): string | undefined =>
  atencion.find(({ id }) => id === 'fichas')?.detalle.split(' con la ficha')[0];

/** La fila ya cuelga del mes: «enero 2027» se dice «enero». */
const sinAnio = (texto: string): string => texto.replace(/ de ([a-z]+) \d{4}(?=\.?$)/, ' de $1');

const deEtapa = ({ id, titulo, detalle, accion, ruta, queryParams }: EtapaMes): TareaHilo => ({
  id,
  titulo: sinAnio(titulo),
  detalle: sinAnio(detalle),
  accion,
  ruta,
  ...(queryParams && { queryParams }),
});

interface TareasDelMes {
  listas: TareaHilo[];
  espera: TareaHilo | null;
}

/** Lo que falta para pagar los sueldos del mes de hoy, en el orden en que se hace. */
function tareasDelMes({ avance, atencion, nominas, hoy, plazos }: EntradaHilos): TareasDelMes {
  if (!avance) return { listas: [], espera: null };
  const listas: TareaHilo[] = [];
  const esperan: TareaHilo[] = [];
  const mes = hoy.slice(0, 7);

  for (const etapa of avance.etapas) {
    // Previred y el Libro tienen su propio plazo; sin calendario no hay dónde más decirlo.
    if (etapa.id === 'declaraciones' && plazos) continue;
    if (etapa.id === 'movimientos') {
      listas.push(
        ...deAtencion(
          atencion,
          'fichas',
          (n) => `Completar ${varios(n, 'ficha', 'fichas')}`,
          'Ir a Empleados',
          detalleFichas(atencion),
        ),
        ...deAtencion(
          atencion,
          'movimientos',
          (n) => `Aprobar ${varios(n, 'movimiento', 'movimientos')}`,
          'Ir a Movimientos',
          'Sin aprobarlos no entran al cálculo del mes.',
        ),
        ...deAtencion(
          atencion,
          'licencias',
          (n) => `Revisar ${varios(n, 'licencia médica', 'licencias médicas')}`,
          'Ir a Licencias médicas',
          'Cambian los días trabajados del mes.',
        ),
      );
      continue;
    }
    if (etapa.estado === 'pendiente') {
      const tarea = deEtapa(etapa);
      if (etapa.dependeDeOtra) {
        const cuando = 'Después de autorizar las liquidaciones';
        esperan.push({ ...tarea, espera: { cuando, antes: null } });
        continue;
      }
      if (etapa.alFinal) {
        esperan.push({ ...tarea, espera: { cuando: 'Al terminar lo demás', antes: null } });
        continue;
      }
      const liquido = etapa.id === 'pagos' ? nominaLegalDelMes(nominas, mes)?.totalLiquido : 0;
      listas.push(liquido ? { ...tarea, monto: liquido } : tarea);
      continue;
    }
    if (etapa.id === 'nomina') {
      // La nómina del mes ya cuenta sus errores; esto cubre los de otras nóminas del período.
      listas.push(
        ...deAtencion(
          atencion,
          'nominas-criticas',
          (n) => `Corregir ${varios(n, 'nómina con errores', 'nóminas con errores')}`,
          'Ir a Nóminas',
        ),
      );
    }
    if (etapa.estado === 'espera' && (etapa.id === 'liquidaciones' || etapa.id === 'pagos')) {
      const esPago = etapa.id === 'pagos';
      esperan.push({
        ...deEtapa(etapa),
        titulo: esPago ? 'Pagar los sueldos' : 'Generar las liquidaciones',
        espera: {
          cuando: esPago ? 'Después de generar las liquidaciones' : 'Al cerrar la nómina',
          antes: null,
        },
      });
    }
  }

  const sinLeer = avance.etapas.find((etapa) => etapa.estado === 'sin-datos' && !etapa.sinAcceso);
  if (sinLeer) {
    listas.push({ ...deEtapa(sinLeer), id: 'falla', titulo: sinLeer.detalle, falla: true });
  }
  const frena = listas.find((tarea) => !tarea.falla) ?? null;
  const [primera] = esperan;
  if (!frena && !sinLeer && primera) {
    // Nada la frena: cerrar la nómina cuando ya se pagó y declaró.
    const { espera: _sinEspera, ...lista } = primera;
    return { listas: [lista], espera: null };
  }
  return {
    listas,
    espera: primera
      ? { ...primera, espera: { cuando: primera.espera!.cuando, antes: frena } }
      : null,
  };
}

function cerrarNomina(nomina: NominaPeriodoResumen, hoy: string) {
  const mes = mesCercano(nomina.periodo, hoy);
  const rectificacion = nomina.naturaleza === 'rectificacion';
  const conLiquidaciones = nomina.estado === 'liquidada';
  return {
    periodo: nomina.periodo,
    conLiquidaciones,
    etiqueta: enMayuscula(mes) + (rectificacion ? ' (rectificación)' : ''),
    tarea: {
      id: `cerrar-${nomina.id}`,
      titulo: `Cerrar la ${rectificacion ? 'rectificación' : 'nómina'} de ${mes}`,
      detalle: conLiquidaciones
        ? 'Ya tiene liquidaciones y sigue sin cerrar.'
        : 'Sin cerrarla no se puede declarar Previred ni el Libro.',
      accion: 'Ir a la nómina',
      ruta: `/remuneraciones/nominas/${nomina.id}`,
    } satisfies TareaHilo,
  };
}

type CierrePendiente = ReturnType<typeof cerrarNomina>;

/** Declarar, enviar o pagar: se puede cuando el mes ya tiene liquidaciones. */
function tareaDelPlazo(plazo: PlazoMensual, hoy: string, antes: TareaHilo | null): TareaHilo[] {
  if (!plazo.destino) return [];
  const { ruta, queryParams } = plazo.destino;
  const mes = mesCercano(plazo.periodo, hoy);
  const frenada = ruta.startsWith('/remuneraciones/nominas');
  return [
    {
      id: plazo.id,
      titulo: TAREA_PLAZO[plazo.obligacion],
      detalle: `Las liquidaciones de ${mes} ya están listas.`,
      accion: accionDePlazo(plazo.destino),
      ruta,
      queryParams,
      ...(frenada && { espera: { cuando: `Cuando se cierre la nómina de ${mes}`, antes } }),
    },
  ];
}

export function construirHilos(entrada: EntradaHilos): GrupoHilo[] {
  const { hoy, plazos, vencimientos, nominas } = entrada;
  const mes = hoy.slice(0, 7);
  const delMes = tareasDelMes(entrada);
  const cierres = nominasAnterioresAbiertas(nominas, mes, '').map((n) => cerrarNomina(n, hoy));
  const sinPlazo = new Set(cierres);
  const sueldosDelMes = (plazos ?? []).find(
    ({ obligacion, periodo, destino }) => obligacion === 'sueldos' && periodo === mes && destino,
  );

  const deFecha = (plazo: PlazoMensual): GrupoHilo => {
    const base = {
      id: plazo.id,
      tipo: 'plazo' as const,
      titulo: `${NOMBRE_PLAZO[plazo.obligacion]} de ${mesCercano(plazo.periodo, hoy)}`,
      cuando: cuandoVence(plazo.fecha, hoy),
      pronto: plazo.dias <= 1,
      fecha: plazo.fecha,
    };
    if (plazo === sueldosDelMes) return { ...base, ...delMes };
    const suyo = cierres.find(({ periodo }) => periodo === plazo.periodo) ?? null;
    const antes =
      suyo?.tarea ?? (plazo.periodo === mes ? delMes.listas.find((t) => !t.falla) : null);
    const propias = tareaDelPlazo(plazo, hoy, antes ?? null);
    const listas = propias.filter((tarea) => !tarea.espera);
    // El cierre se dice una sola vez, en el primer plazo de su mes.
    if (suyo && sinPlazo.delete(suyo)) {
      listas.push(suyo.tarea);
    }
    return { ...base, listas, espera: propias.find((tarea) => tarea.espera) ?? null };
  };

  const grupos = (plazos ?? []).map(deFecha).filter(conTareas);
  const vencidos = vencimientos.filter((item) => item.estado === 'vencido');
  const sueldosVencidos = vencidos.some(
    ({ mensual }) => mensual?.obligacion === 'sueldos' && mensual.periodo === mes,
  );

  const atraso = grupoAtraso(vencidos, [...sinPlazo], sueldosVencidos ? delMes : null);
  const suelto: GrupoHilo = {
    id: 'suelto',
    tipo: 'suelto',
    titulo: plazos ? 'Sin plazo cercano' : 'Pendiente hoy',
    cuando: plazos ? 'Se puede hacer cuando quiera' : 'Fecha no disponible',
    pronto: false,
    fecha: null,
    ...(sueldosDelMes || sueldosVencidos ? { listas: [], espera: null } : delMes),
  };
  return [atraso, ...grupos, suelto].filter(conTareas);
}

const conTareas = (grupo: GrupoHilo): boolean => grupo.listas.length > 0 || grupo.espera !== null;

/** Lo vencido y las nóminas de meses anteriores que ya no tienen un plazo por delante. */
function grupoAtraso(
  vencidos: readonly Vencimiento[],
  cierres: readonly CierrePendiente[],
  delMes: TareasDelMes | null,
): GrupoHilo {
  const listas = [...(delMes?.listas ?? [])];
  const [primero, ...otros] = cierres;
  if (primero) {
    const detalle = otros.length
      ? `La más antigua de ${cierres.length} sin cerrar.`
      : 'Es de un mes anterior y sigue sin cerrar.';
    listas.push({ ...primero.tarea, detalle });
  }
  if (vencidos.length) {
    // Llegan del más antiguo al más lejano.
    listas.push({
      id: 'vencidos',
      titulo: vencidos.length === 1 ? 'Revisar el plazo vencido' : 'Revisar los plazos vencidos',
      detalle:
        vencidos.length === 1
          ? vencidos[0].titulo
          : `El más antiguo: ${enMinuscula(vencidos[0].titulo)}`,
      accion: 'Ir a Vencimientos',
      ruta: '/vencimientos',
    });
  }
  if (otros.length) {
    // Si son todas del mismo año se dice una vez, en el título.
    const anios = new Set(otros.map(({ periodo }) => periodo.slice(0, 4)));
    const anio = anios.size === 1 ? ` de ${[...anios][0]}` : '';
    listas.push({
      id: 'otras-nominas',
      titulo: `Otras ${varios(otros.length, 'nómina', 'nóminas')}${anio} sin cerrar`.replace(
        'Otras 1',
        'Otra',
      ),
      detalle: '',
      accion: 'Ir a Nóminas',
      ruta: '/remuneraciones/nominas',
      partes: otros.map(({ etiqueta, tarea }) => ({
        etiqueta: anio ? etiqueta.replace(anio, '') : etiqueta,
        nombre: tarea.titulo,
        ruta: tarea.ruta,
      })),
    });
  }
  const desde = vencidos[0]?.fecha;
  return {
    id: 'atraso',
    tipo: 'atraso',
    titulo: vencidos.length
      ? varios(vencidos.length, 'plazo vencido', 'plazos vencidos')
      : 'Meses anteriores',
    cuando: desde
      ? `Desde el ${Number(desde.slice(8))} de ${parteFecha(desde, { month: 'long' })} de ${desde.slice(0, 4)}`
      : 'Nóminas sin cerrar',
    pronto: false,
    fecha: null,
    listas,
    espera: delMes?.espera ?? null,
  };
}

export interface HitoCalendario {
  fecha: string;
  columna: number;
  /** Una palabra, bajo el número. */
  etiqueta: string;
  /** Para quien no ve el calendario. */
  descripcion: string;
  /** Grupo que abre; `null` si no queda nada por hacer. */
  grupo: string | null;
  cumplido: boolean;
}

/** Un hito por día con plazo de la empresa: lo pendiente y también lo ya cumplido. */
export function hitosCalendario(
  hoy: string,
  plazos: readonly PlazoMensual[],
  vencimientos: readonly Vencimiento[],
  grupos: readonly GrupoHilo[],
): HitoCalendario[] {
  const abiertos = new Set(grupos.map(({ id }) => id));
  const todos = [
    ...plazos.map((plazo) => ({ ...plazo, cumplido: false })),
    ...vencimientos.flatMap(({ id, fecha, titulo, mensual, listo }) =>
      listo && mensual ? [{ id, fecha, titulo, ...mensual, cumplido: true }] : [],
    ),
  ];
  const porDia = new Map<string, HitoCalendario>();
  for (const { id, fecha, titulo, obligacion, cumplido } of todos) {
    const columna = columnaDe(hoy, fecha);
    if (columna === null) continue;
    const grupo = abiertos.has(id) ? id : null;
    const descripcion = `${titulo}, ${cumplido ? 'cumplido' : enMinuscula(cuandoVence(fecha, hoy))}`;
    const otro = porDia.get(fecha);
    if (otro) {
      porDia.set(fecha, {
        ...otro,
        descripcion: `${otro.descripcion}. ${descripcion}`,
        grupo: otro.grupo ?? grupo,
        cumplido: otro.cumplido && cumplido,
      });
    } else {
      const etiqueta = NOMBRE_PLAZO[obligacion];
      porDia.set(fecha, { fecha, columna, etiqueta, descripcion, grupo, cumplido });
    }
  }
  return [...porDia.values()].sort((a, b) => a.columna - b.columna);
}

/** Qué es la línea que cuelga del calendario, para leerlo al pasar el mouse. */
export function queEsLaLinea({ tipo, titulo, cuando }: GrupoHilo): string {
  const texto = `${titulo}: ${enMinuscula(cuando)}`;
  return tipo === 'atraso' ? `Atrasado de antes de hoy. ${texto}` : texto;
}
