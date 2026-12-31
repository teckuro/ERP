/**
 * USO-01: qué usa la empresa. Sirve solo para no mostrar lo que no le hace falta: no es un permiso
 * ni cambia ningún cálculo. La base valida los mismos temas en `empresa_uso_valido()`.
 */
export const TEMAS_USO = [
  'variables',
  'trabajo_pesado',
  'zona_extrema',
  'casa_particular',
  'tecnico_extranjero',
  'honorarios',
] as const;

export type TemaUso = (typeof TEMAS_USO)[number];

/** Un tema que falta es un «No sé»: no oculta nada. */
export type RespuestasUso = Readonly<Partial<Record<TemaUso, boolean>>>;

export const GRUPOS_USO = ['Sueldos', 'Tipos de contratación'] as const;
export type GrupoUso = (typeof GRUPOS_USO)[number];

export interface PreguntaUso {
  readonly tema: TemaUso;
  readonly pregunta: string;
  readonly grupo: GrupoUso;
  /** Qué deja de verse si responde que no. */
  readonly oculta: string;
}

export const PREGUNTAS_USO: readonly PreguntaUso[] = [
  {
    tema: 'variables',
    grupo: 'Sueldos',
    pregunta: '¿Paga por día, comisiones u otros montos variables?',
    oculta: 'Con «No» se ocultan el sueldo variable y la semana corrida en la ficha.',
  },
  {
    tema: 'trabajo_pesado',
    grupo: 'Sueldos',
    pregunta: '¿Tiene puestos calificados como trabajo pesado?',
    oculta: 'Con «No» se ocultan el trabajo pesado en la ficha y sus tasas en Parámetros.',
  },
  {
    tema: 'zona_extrema',
    grupo: 'Sueldos',
    pregunta: '¿Alguien vive y trabaja en una zona extrema?',
    oculta:
      'Por ejemplo, Arica, Aysén o Magallanes. Con «No» se oculta en la ficha la rebaja de impuesto por zona extrema.',
  },
  {
    tema: 'casa_particular',
    grupo: 'Tipos de contratación',
    pregunta: '¿Contrata a trabajadores de casa particular?',
    oculta: 'Con «No» se ocultan ese tipo de contrato y sus valores en Parámetros.',
  },
  {
    tema: 'tecnico_extranjero',
    grupo: 'Tipos de contratación',
    pregunta: '¿Contrata a técnicos extranjeros con previsión en su país?',
    oculta: 'Con «No» se oculta esa condición especial en la ficha.',
  },
  {
    tema: 'honorarios',
    grupo: 'Tipos de contratación',
    pregunta: '¿Trabaja con personas a honorarios?',
    oculta: 'Son las que emiten boleta. Con «No» se oculta esa opción al crear una persona.',
  },
];

/** Lo que llega de la base. Un tema desconocido o un valor que no es sí o no se descarta. */
export function normalizarRespuestasUso(valor: unknown): RespuestasUso {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return {};
  const crudo = valor as Record<string, unknown>;
  return Object.fromEntries(
    TEMAS_USO.filter((tema) => typeof crudo[tema] === 'boolean').map((tema) => [tema, crudo[tema]]),
  );
}

export const mismasRespuestas = (a: RespuestasUso, b: RespuestasUso): boolean =>
  TEMAS_USO.every((tema) => a[tema] === b[tema]);
