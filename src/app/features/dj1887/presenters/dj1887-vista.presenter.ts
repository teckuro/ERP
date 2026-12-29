import { textoBusqueda } from '../../../shared/dominio/busqueda';
import { formatearClp } from '../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../shared/dominio/periodo';
import { formatRut } from '../../../shared/dominio/rut';
import type {
  AvisoDj,
  DeclaracionDj,
  MesesPendientes,
  MontosDj,
  TrabajadorDj,
} from '../models/dj1887.model';
import { porCorregirDj } from '../rules/dj1887-archivo.rules';

export type EstadoFilaDj = 'corregir' | 'revisar' | 'listo';

export interface FilaDj {
  id: string;
  nombre: string;
  rut: string;
  estado: EstadoFilaDj;
  estadoTexto: string;
  ordenEstado: number;
  /** Qué hacer con la persona, para el botón de la fila. */
  accion: string;
  meses: number;
  renta: number;
  impuesto: number;
  noGravada: number;
  busqueda: string;
}

export interface ParDj {
  nombre: string;
  nota?: string;
  valor: string;
}

export interface BloqueDj {
  titulo: string;
  pares: readonly ParDj[];
}

export const ETIQUETAS_ESTADO_DJ: Readonly<Record<EstadoFilaDj, string>> = {
  corregir: 'Falta corregir',
  revisar: 'Por revisar',
  listo: 'Listo',
};
const ORDEN_ESTADO: Readonly<Record<EstadoFilaDj, number>> = { corregir: 0, revisar: 1, listo: 2 };

const NOMBRES_CODIGO = { C: 'Jornada completa', P: 'Jornada parcial', F: 'Finiquitado' } as const;

const nombreMes = (periodo: string): string => formatearPeriodo(periodo).split(' ')[0];

function lista(periodos: readonly string[]): string {
  const meses = periodos.map((p) => nombreMes(p).toLowerCase());
  return meses.length < 2 ? meses.join('') : `${meses.slice(0, -1).join(', ')} y ${meses.at(-1)}`;
}

function avisosDelAnio(pendientes: MesesPendientes): AvisoDj[] {
  const { sinNomina, sinLiquidar, extraordinarios } = pendientes;
  const aviso = (titulo: string, detalle: string): AvisoDj => ({
    nivel: 'revisar',
    titulo,
    detalle,
  });
  const avisos: AvisoDj[] = [];
  if (sinNomina.length) {
    avisos.push(
      aviso(
        `Sin nómina en ${lista(sinNomina)}`,
        'Si pagó sueldos esos meses fuera del ERP, el archivo queda incompleto.',
      ),
    );
  }
  if (sinLiquidar.length) {
    avisos.push(
      aviso(
        `Nómina sin terminar en ${lista(sinLiquidar)}`,
        'Genere sus liquidaciones para incluirla.',
      ),
    );
  }
  if (extraordinarios.length) {
    avisos.push(
      aviso(
        `No incluye los pagos extraordinarios de ${lista(extraordinarios)}`,
        'Agréguelos a mano en el sitio del SII.',
      ),
    );
  }
  return avisos;
}

const personas = (n: number): string => (n === 1 ? '1 persona' : `${n} personas`);

export function tituloAviso(porCorregir: number): string {
  if (!porCorregir) return 'Revise la DJ 1887 y descargue el archivo';
  return `${porCorregir === 1 ? 'Falta' : 'Faltan'} ${personas(porCorregir)} para la DJ 1887`;
}

/** Lo que impide descargar, primero; después, lo que puede dejar incompleto el archivo. */
export function avisosDeTotales(declaracion: DeclaracionDj): AvisoDj[] {
  const faltan = porCorregirDj(declaracion).length;
  const porRevisar = declaracion.trabajadores.filter((t) => estadoDe(t) === 'revisar').length;
  const avisos: AvisoDj[] = [];
  if (faltan) {
    avisos.push({
      nivel: 'corregir',
      titulo: `${personas(faltan)} por corregir`,
      detalle: 'El archivo se puede descargar cuando a nadie le falte corregir nada.',
    });
  }
  avisos.push(...avisosDelAnio(declaracion.pendientes));
  if (porRevisar) {
    avisos.push({
      nivel: 'revisar',
      titulo: `${personas(porRevisar)} por revisar`,
      detalle: 'El motivo está en la columna Estado de cada una.',
    });
  }
  return avisos;
}

function estadoDe({ avisos }: TrabajadorDj): EstadoFilaDj {
  if (avisos.some((a) => a.nivel === 'corregir')) return 'corregir';
  return avisos.length ? 'revisar' : 'listo';
}

export function filasDj(declaracion: DeclaracionDj | null): FilaDj[] {
  return (declaracion?.trabajadores ?? [])
    .map((t): FilaDj => {
      const estado = estadoDe(t);
      const rut = formatRut(t.rut, t.dv);
      const [primero] = t.avisos;
      return {
        id: t.clave,
        nombre: t.nombre,
        rut,
        estado,
        estadoTexto: ETIQUETAS_ESTADO_DJ[estado],
        ordenEstado: ORDEN_ESTADO[estado],
        accion: primero
          ? `${estado === 'corregir' ? 'Corregir' : 'Revisar'}: ${primero.titulo}`
          : 'Ver lo que se informa',
        meses: t.meses.filter((mes) => mes.codigo !== '').length,
        renta: t.actualizado.renta,
        impuesto: t.actualizado.impuesto,
        noGravada: t.actualizado.noGravada,
        busqueda: textoBusqueda([t.nombre], rut),
      };
    })
    .sort((a, b) => a.ordenEstado - b.ordenEstado || a.nombre.localeCompare(b.nombre, 'es'));
}

const NOMBRES_MONTO: readonly [keyof MontosDj, string][] = [
  ['renta', 'Renta total neta pagada'],
  ['impuesto', 'Impuesto único retenido'],
  ['mayorRetencion', 'Mayor retención solicitada'],
  ['noGravada', 'Renta total no gravada'],
  ['zonaExtrema', 'Rebaja por zonas extremas'],
];

const montos = (valores: MontosDj): ParDj[] =>
  NOMBRES_MONTO.map(([campo, nombre]) => ({ nombre, valor: formatearClp(valores[campo]) }));

export function bloquesTrabajador(t: TrabajadorDj, anio: number): BloqueDj[] {
  if (!t.informa) return [];
  const meses = t.meses.flatMap((mes, i): ParDj[] => {
    if (mes.codigo === '') return [];
    const extras = [
      NOMBRES_CODIGO[mes.codigo],
      mes.impuesto ? `Impuesto ${formatearClp(mes.impuesto)}` : '',
      mes.noGravada ? `No gravada ${formatearClp(mes.noGravada)}` : '',
    ];
    return [
      {
        nombre: nombreMes(`${anio}-${String(i + 1).padStart(2, '0')}`),
        nota: extras.filter(Boolean).join('. '),
        valor: formatearClp(mes.renta),
      },
    ];
  });
  return [
    {
      titulo: 'Montos del año, actualizados',
      pares: [
        ...montos(t.actualizado),
        {
          nombre: 'N° de certificado',
          valor: String(t.certificado),
          nota: 'Úselo en el certificado anual de sueldos del trabajador.',
        },
      ],
    },
    { titulo: 'Renta neta por mes, sin actualizar', pares: meses },
  ];
}

/** En el orden del formulario: son los que se escriben a mano en el sitio del SII. */
export function bloquesTotales({ totales }: DeclaracionDj): BloqueDj[] {
  const { anual, actualizado, leyesSociales, imponible, casos } = totales;
  const pesos = (nombre: string, valor: number, nota?: string): ParDj => ({
    nombre,
    nota,
    valor: formatearClp(valor),
  });
  return [
    {
      titulo: 'Montos anuales sin actualizar',
      pares: [
        pesos('Renta total neta pagada', anual.renta),
        pesos('Impuesto único retenido durante el año', anual.impuesto),
        pesos(
          'Impuesto por rentas accesorias',
          0,
          'Solo si pagó bonos o gratificaciones del año entre enero y abril del siguiente.',
        ),
        pesos('Renta total no gravada', anual.noGravada),
        pesos('Renta total exenta', 0),
        pesos('Rebaja por zonas extremas', anual.zonaExtrema),
        pesos(
          'Leyes sociales',
          leyesSociales,
          'Cotizaciones de los trabajadores y de la empresa. Sume los seguros complementarios.',
        ),
        pesos('Remuneración imponible, actualizada', imponible),
      ],
    },
    {
      titulo: 'Cuadro resumen, actualizado',
      pares: [
        ...montos(actualizado),
        pesos('Renta total exenta', 0),
        { nombre: 'Total de casos informados', valor: String(casos) },
      ],
    },
  ];
}
