import type { PlazoDelMes } from './plazos-mes.rules';

/** Geometría de la ladera del acceso, en píxeles desde arriba a la izquierda. */
export interface Ladera {
  readonly ancho: number;
  readonly alto: number;
  /** Altura de la parte plana y del punto más alto, en el borde derecho. */
  readonly suelo: number;
  readonly cima: number;
  /** Parte del ancho que queda plana. */
  readonly plano: number;
  readonly diasDelMes: number;
}

export interface Punto {
  readonly x: number;
  readonly y: number;
}

export interface PlazoUbicado extends PlazoDelMes, Punto {
  /** Esquina del número, y la línea que lo une a su punto cuando tuvo que bajar. */
  readonly textoX: number;
  readonly textoY: number;
  readonly guia: number;
  readonly proximo: boolean;
}

export interface MarcaHoy extends Punto {
  /** El rótulo se omite si toparía con un plazo. */
  readonly conRotulo: boolean;
  /** En la subida el rótulo va a la izquierda del punto, donde no tapa la ladera. */
  readonly enSubida: boolean;
}

/** Mismos cortes que los `@container` de acceso-marco.css. */
const ANCHO_TABLETA = 600;
const ANCHO_PC = 900;

export const ALTO_NUMERO = 26;
export const ALTO_ROTULO = 20;
const ANCHO_LETRA = 7.5;
const MARGEN = 8;

const numero = (valor: number) => valor.toFixed(1);

export function crearLadera(ancho: number, alto: number, diasDelMes: number, baja = false): Ladera {
  const medidas = { ancho, alto, diasDelMes };
  if (ancho >= ANCHO_PC) {
    return { ...medidas, suelo: alto - 112, cima: Math.max(150, alto * 0.26), plano: 0.3 };
  }
  if (ancho >= ANCHO_TABLETA) {
    return { ...medidas, suelo: alto - 136, cima: alto - Math.min(alto * 0.34, 400), plano: 0.2 };
  }
  // En un celular corto, o con un formulario largo, sube menos para no tocar el botón.
  const subida = baja ? 156 : Math.min(alto * (alto < 700 ? 0.26 : 0.34), 270);
  return { ...medidas, suelo: alto - 112, cima: alto - subida, plano: 0.2 };
}

export function alturaEn(ladera: Ladera, x: number): number {
  const avance = Math.max(0, (x / ladera.ancho - ladera.plano) / (1 - ladera.plano));
  return ladera.suelo - (ladera.suelo - ladera.cima) * avance ** 2.2;
}

export function puntoDelDia(ladera: Ladera, dia: number): Punto {
  const uso = ladera.ancho < ANCHO_TABLETA ? 0.84 : 0.9;
  const x = ladera.ancho * (0.04 + (uso * (dia - 0.5)) / ladera.diasDelMes);
  return { x, y: alturaEn(ladera, x) };
}

/** Línea que sigue a `altura` de borde a borde. */
function trazo(ladera: Ladera, altura: (x: number) => number): string {
  const pasos = ladera.ancho >= ANCHO_PC ? 96 : 56;
  return Array.from({ length: pasos + 1 }, (_, i) => {
    const x = -4 + ((ladera.ancho + 8) * i) / pasos;
    return `${i ? 'L' : 'M'}${numero(x)} ${numero(altura(x))}`;
  }).join('');
}

export function trazoFilo(ladera: Ladera): string {
  return trazo(ladera, (x) => alturaEn(ladera, x));
}

/** Líneas finas, como el papel de un cheque: nacen juntas bajo los rótulos y se abren al subir. */
export function trazoGrabado(ladera: Ladera): string {
  const pc = ladera.ancho >= ANCHO_PC;
  const celular = ladera.ancho < ANCHO_TABLETA;
  const lineas = pc ? 56 : celular ? 34 : 44;
  const escala = ladera.alto / 768;
  const separacion = pc ? 9 * escala : 5;
  const onda = pc ? 70 * escala : 34;
  return Array.from({ length: lineas }, (_, i) =>
    trazo(ladera, (x) => {
      const parte = x / ladera.ancho;
      const apertura = parte ** 2;
      const vaiven = 1 + Math.sin(parte * Math.PI * 2.3 - 1.2 + i * 0.085);
      return (
        alturaEn(ladera, x) +
        (celular ? 100 : 114) +
        i * (5 + (separacion - 5) * apertura) +
        (4 + (onda - 4) * apertura) * vaiven
      );
    }),
  ).join('');
}

/** Una marca corta por día, de `desde` a `hasta`. */
export function trazoDias(ladera: Ladera, desde: number, hasta: number): string {
  let marcas = '';
  for (let dia = desde; dia <= hasta; dia++) {
    const { x, y } = puntoDelDia(ladera, dia);
    marcas += `M${numero(x)} ${numero(y + 8)}v6`;
  }
  return marcas;
}

export function altoTexto(plazo: PlazoDelMes): number {
  return ALTO_NUMERO + ALTO_ROTULO * plazo.rotulos.length;
}

export function anchoTexto(plazo: PlazoDelMes): number {
  return Math.max(28, ...plazo.rotulos.map((rotulo) => rotulo.length * ANCHO_LETRA));
}

/** Ubica cada plazo; si su texto toparía con el del siguiente, baja lo justo y queda unido por una guía. */
export function ubicarPlazos(
  ladera: Ladera,
  plazos: readonly PlazoDelMes[],
  hoy: number,
): readonly PlazoUbicado[] {
  const bajoElPunto = ladera.ancho >= ANCHO_PC ? 26 : 22;
  const proximo = plazos.find(({ dia }) => dia >= hoy)?.dia;
  const ubicados: PlazoUbicado[] = [];
  for (const plazo of [...plazos].reverse()) {
    const punto = puntoDelDia(ladera, plazo.dia);
    const ancho = anchoTexto(plazo);
    const textoX = Math.min(punto.x - 5, ladera.ancho - MARGEN - ancho);
    const natural = punto.y + bajoElPunto;
    const siguiente = ubicados[0];
    const topa =
      siguiente !== undefined &&
      textoX + ancho + MARGEN > siguiente.textoX &&
      natural + altoTexto(plazo) > siguiente.textoY;
    const textoY = topa ? Math.max(natural, siguiente.textoY + altoTexto(siguiente)) : natural;
    ubicados.unshift({
      ...plazo,
      ...punto,
      textoX,
      textoY,
      guia: textoY > natural ? textoY - punto.y - 14 : 0,
      proximo: plazo.dia === proximo,
    });
  }
  return ubicados;
}

/** `null` si hoy vence un plazo: su propio punto ya lo marca. */
export function ubicarHoy(
  ladera: Ladera,
  plazos: readonly PlazoDelMes[],
  hoy: number,
): MarcaHoy | null {
  if (plazos.some(({ dia }) => dia === hoy)) return null;
  const punto = puntoDelDia(ladera, hoy);
  const distancias = plazos.map(({ dia }) => Math.abs(puntoDelDia(ladera, dia).x - punto.x));
  return {
    ...punto,
    conRotulo: Math.min(...distancias) >= 24,
    enSubida: ladera.suelo - punto.y > 6,
  };
}
