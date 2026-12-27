/** Valores de parámetros que quedaron guardados con la nómina, dichos en palabras. */

import type { EventoTrazabilidadNomina } from '../models/nomina-trazabilidad.models';

export interface ValorParametroGuardado {
  grupo: string;
  clave: string;
  valor: string;
  vigencia: string | null;
  origen: string;
}

export interface FilaParametroGuardado {
  id: string;
  nombre: string;
  valor: string;
  /** De dónde salió y desde cuándo rige. */
  fuente: string;
}

export interface GrupoParametrosGuardados {
  titulo: string;
  filas: FilaParametroGuardado[];
}

export function agruparParametrosGuardados(
  valores: readonly ValorParametroGuardado[],
): GrupoParametrosGuardados[] {
  const grupos = new Map<string, FilaParametroGuardado[]>();
  for (const valor of valores) {
    const titulo = grupoVisible(valor.grupo);
    const filas = grupos.get(titulo) ?? [];
    filas.push({
      id: [valor.grupo, valor.clave, valor.vigencia ?? '', valor.origen].join('|'),
      nombre: nombreVisible(valor.clave),
      valor: valorVisible(valor.valor),
      fuente: [fuenteVisible(valor.origen), valor.vigencia].filter(Boolean).join(', '),
    });
    grupos.set(titulo, filas);
  }
  return [...grupos].map(([titulo, filas]) => ({ titulo, filas }));
}

/** Los guardados junto con el evento de Parámetros; vacío si el evento no los trae. */
export function parametrosGuardadosEnEventos(
  eventos: readonly EventoTrazabilidadNomina[],
): ValorParametroGuardado[] {
  const valores = eventos.find(
    (evento) =>
      evento.paso === 'parameters' &&
      evento.tipoEvento === 'PARAMETROS_CONGELADOS' &&
      Array.isArray(evento.metadataPublica?.['valoresParametrosBase']),
  )?.metadataPublica?.['valoresParametrosBase'];
  return Array.isArray(valores) ? valores.flatMap(leerValor) : [];
}

function grupoVisible(grupo: string): string {
  switch (normalizar(grupo)) {
    case 'uf_utm':
    case 'uf_utm_sueldo':
    case 'mensuales_uf_utm_sueldo':
      return 'Datos oficiales';
    case 'topes_base':
      return 'Topes imponibles';
    case 'catalogos_afp_impuesto':
      return 'AFP e impuesto';
    case 'salud_catalogo':
      return 'Salud';
    case 'mutualidad_ley16744_ccaf':
    case 'ccaf_mutual':
      return 'CCAF / Mutual';
    case 'afc_catalogo':
      return 'Seguro de cesantía';
    case 'sis_fila_mensual':
      return 'SIS mensual';
    case 'reforma_previsional':
      return 'Reforma previsional';
    case 'parametros_base':
      return 'Configuración del período';
    case 'parametros_generales':
      return 'Parámetros generales';
    default:
      return humanizar(grupo);
  }
}

function nombreVisible(clave: string): string {
  switch (normalizar(clave)) {
    case 'uf':
      return 'UF';
    case 'utm':
      return 'UTM';
    case 'uta':
      return 'UTA';
    case 'sueldo_minimo':
    case 'ingreso_minimo':
      return 'Sueldo mínimo';
    case 'sueldo_minimo_18a65':
      return 'Sueldo mínimo 18 a 65 años';
    case 'sueldo_minimo_menor18_mayor65':
      return 'Sueldo mínimo menor de 18 y mayor de 65 años';
    case 'sueldo_minimo_casa_particular':
      return 'Sueldo mínimo casa particular';
    case 'ingreso_minimo_no_remuneracional':
      return 'Ingreso mínimo no remuneracional';
    case 'gratificacion':
      return 'Gratificación legal';
    case 'imm_gratificacion':
      return 'Factor tope gratificación';
    case 'tope_imponible':
      return 'Tope imponible';
    case 'tope_imponible_afp':
    case 'tope_afp':
      return 'Tope AFP';
    case 'tope_afp_uf':
      return 'Tope AFP en UF';
    case 'tope_imponible_salud':
      return 'Tope salud';
    case 'tope_ips':
      return 'Tope IPS';
    case 'tope_ips_uf':
      return 'Tope IPS en UF';
    case 'tope_afc':
    case 'tope_cesantia':
      return 'Tope seguro de cesantía';
    case 'tope_cesantia_uf':
      return 'Tope seguro de cesantía en UF';
    case 'tope_apv_mensual':
      return 'Tope APV mensual';
    case 'tope_apv_mensual_uf':
      return 'Tope APV mensual en UF';
    case 'tope_apv_anual':
      return 'Tope APV anual';
    case 'tope_apv_anual_uf':
      return 'Tope APV anual en UF';
    case 'tope_deposito_convenido_anual':
      return 'Tope depósito convenido anual';
    case 'tope_deposito_convenido_anual_uf':
      return 'Tope depósito convenido anual en UF';
    case 'tope_afp_voluntario':
      return 'Tope ahorro previsional voluntario';
    case 'impuesto_unico':
      return 'Impuesto único';
    case 'afp':
      return 'AFP';
    case 'salud':
      return 'Salud';
    case 'salud_obligatoria':
      return 'Cotización obligatoria de salud';
    case 'salud_ccaf':
      return 'Salud CCAF';
    case 'salud_fonasa_con_ccaf':
      return 'FONASA con CCAF';
    case 'mutual':
      return 'Mutualidad';
    case 'ccaf':
      return 'Caja de compensación';
    case 'sis':
      return 'Seguro SIS';
    case 'sanna':
      return 'Seguro SANNA';
    case 'seguro_social_expectativa_vida':
      return 'Seguro social expectativa de vida';
    case 'aporte_empleador_afp':
      return 'Aporte empleador AFP';
    case 'descuentos_base_por_dia':
      return 'Descuentos base por día';
    case 'afc_empleador':
      return 'Aporte AFC empleador';
    case 'afc_trabajador':
      return 'Aporte AFC trabajador';
    case 'afc_trabajador_indefinido':
      return 'AFC trabajador contrato indefinido';
    case 'afc_empleador_indefinido':
      return 'AFC empleador contrato indefinido';
    case 'afc_empleador_plazo':
      return 'AFC empleador contrato a plazo';
    case 'afc_empleador_indefinido_once_anos_mas':
      return 'AFC empleador indefinido 11 años o más';
    case 'afc_empleador_casa_particular':
      return 'AFC empleador casa particular';
    case 'trabajo_pesado_empleador':
      return 'Trabajo pesado empleador';
    case 'trabajo_pesado_trabajador':
      return 'Trabajo pesado trabajador';
    case 'trabajo_menos_pesado_empleador':
      return 'Trabajo menos pesado empleador';
    case 'trabajo_menos_pesado_trabajador':
      return 'Trabajo menos pesado trabajador';
    default:
      return humanizar(clave);
  }
}

function valorVisible(valor: string): string {
  const limpio = valor.trim();
  if (!limpio) return 'Sin valor';
  switch (limpio.toLowerCase()) {
    case 'true':
      return 'Sí';
    case 'false':
      return 'No';
    default:
      return limpio;
  }
}

function fuenteVisible(origen: string): string {
  switch (normalizar(origen)) {
    case 'oficial':
      return 'Dato oficial';
    case 'manual':
      return 'Ingreso manual';
    case 'parametros_base':
      return 'Configuración guardada';
    case 'parametros_generales':
      return 'Mantenedor de parámetros';
    case 'evento_anterior':
      return 'Registro anterior';
    case 'sistema':
      return 'Sistema';
    case 'no_informado':
      return 'Sin fuente';
    default:
      return humanizar(origen);
  }
}

function leerValor(item: unknown): ValorParametroGuardado[] {
  if (typeof item === 'string' && item.trim().length > 0) {
    return [
      {
        grupo: 'Base',
        clave: item,
        valor: '',
        vigencia: null,
        origen: 'Evento anterior',
      },
    ];
  }
  if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
  const record = item as Record<string, unknown>;
  return [
    {
      grupo: comoTexto(record['grupo'], 'General'),
      clave: comoTexto(record['clave'], 'Parámetro'),
      valor: comoTexto(record['valor'], 'Sin valor'),
      vigencia:
        typeof record['vigencia'] === 'string' && record['vigencia'].trim()
          ? record['vigencia']
          : null,
      origen: comoTexto(record['origen'], 'No informado'),
    },
  ];
}

function normalizar(value: string): string {
  return value
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function humanizar(value: string): string {
  const limpio = value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!limpio) return 'Sin información';
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

function comoTexto(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim().length > 0) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}
