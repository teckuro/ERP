import type {
  ProcesoMensualAccionPrincipalVm,
  ProcesoMensualEstadoClave,
  ProcesoMensualEstadoOperativoVm,
} from './proceso-mensual-estado-operativo.rules';
import type {
  AlertasPeriodoResumenVm,
  BitacoraEtapaVm,
  BitacoraRailEtapaVm,
  BitacoraSubpasoMarca,
  BitacoraSubpasoVm,
  NominaResumenSuperiorVm,
  NominaVisualFrame,
  NominaVisualFrameView,
  NominaDetalleMensualVista,
  NominaWorkspaceTab,
  NominaWorkspaceTabVisible,
} from '../containers/proceso-mensual-container/models/proceso-mensual-container.vm';

export interface NominaVisualFrameInput {
  validando: boolean;
  generandoPreNomina: boolean;
  calculandoPreliminar: boolean;
  rehidratandoPeriodo: boolean;
  preparacionNominaUnificada?: boolean;
  estadoClave: ProcesoMensualEstadoClave;
}

export type PreparacionNominaEtapaClave = 'verificar' | 'borrador' | 'calculo' | 'guardar' | 'bitacora';

export interface PreparacionNominaProgresoEtapaVm {
  clave: PreparacionNominaEtapaClave;
  etiqueta: string;
  marca: BitacoraSubpasoMarca;
}

export interface PreparacionNominaProgresoVm {
  titulo: string;
  subtitulo: string | null;
  etapas: PreparacionNominaProgresoEtapaVm[];
}

function asArray<T>(value: readonly T[] | null | undefined): T[] {
  return Array.isArray(value) ? [...value] : [];
}

export function resolveNominaVisualFrame(input: NominaVisualFrameInput): NominaVisualFrame {
  if (
    input.preparacionNominaUnificada
    || input.validando
    || input.generandoPreNomina
    || input.calculandoPreliminar
    || input.rehidratandoPeriodo
  ) {
    return 'generando';
  }

  const estado = input.estadoClave;
  if (estado === 'liquidaciones_disponibles') return 'liquidaciones_generadas';
  if (estado === 'nomina_cerrada') return 'confirmada';
  if (
    estado === 'aprobado_operativamente' ||
    estado === 'resultado_guardado' ||
    estado === 'resultado_listo_para_guardar'
  ) {
    return 'lista_para_confirmar';
  }
  if (estado === 'periodo_con_pendientes' || estado === 'resultado_con_bloqueos') return 'con_pendientes';
  if (estado === 'base_lista' || estado === 'resultado_preliminar_revisable') return 'en_revision';
  return 'sin_generar';
}

const PREPARACION_ETAPAS_ORDEN: readonly { clave: PreparacionNominaEtapaClave; etiqueta: string }[] = [
  { clave: 'verificar', etiqueta: 'Verificar período' },
  { clave: 'borrador', etiqueta: 'Generar borrador' },
  { clave: 'calculo', etiqueta: 'Calcular remuneraciones' },
  { clave: 'guardar', etiqueta: 'Guardar versión revisable' },
  { clave: 'bitacora', etiqueta: 'Actualizar detalle del período' },
];

const PREPARACION_SUBTITULOS: Record<PreparacionNominaEtapaClave, string> = {
  verificar: 'Revisamos parámetros, movimientos y trabajadores del período.',
  borrador: 'Armamos el borrador preliminar de la nómina mensual.',
  calculo: 'Procesamos tramos de impuesto único y cotizaciones obligatorias.',
  guardar: 'Dejamos una versión revisable antes de confirmar.',
  bitacora: 'Cargamos el detalle por trabajador en la consola.',
};

function indiceEtapaPreparacion(clave: PreparacionNominaEtapaClave | null): number {
  if (!clave) return -1;
  return PREPARACION_ETAPAS_ORDEN.findIndex((e) => e.clave === clave);
}

export function buildPreparacionNominaProgresoVm(input: {
  titulo: string;
  etapaActiva: PreparacionNominaEtapaClave | null;
}): PreparacionNominaProgresoVm {
  const activoIdx = indiceEtapaPreparacion(input.etapaActiva);
  const etapas: PreparacionNominaProgresoEtapaVm[] = PREPARACION_ETAPAS_ORDEN.map((def, idx) => {
    let marca: BitacoraSubpasoMarca = 'pendiente';
    if (activoIdx < 0) {
      marca = 'pendiente';
    } else if (idx < activoIdx) {
      marca = 'hecho';
    } else if (idx === activoIdx) {
      marca = 'actual';
    }
    return { clave: def.clave, etiqueta: def.etiqueta, marca };
  });
  const subtitulo =
    input.etapaActiva != null ? PREPARACION_SUBTITULOS[input.etapaActiva] : null;
  return {
    titulo: input.titulo,
    subtitulo,
    etapas,
  };
}

export function suggestNominaWorkspaceTab(frame: NominaVisualFrame): NominaWorkspaceTab {
  if (frame === 'con_pendientes') return 'trabajadores';
  if (frame === 'liquidaciones_generadas') return 'liquidaciones';
  if (frame === 'confirmada') return 'historial';
  if (frame === 'en_revision' || frame === 'lista_para_confirmar') return 'trabajadores';
  return 'parametros';
}

export interface NominaWorkspaceNavigationSugerida {
  tabVisible: NominaWorkspaceTabVisible;
  detalleVista: NominaDetalleMensualVista;
  legacyTab: NominaWorkspaceTab;
}

export function suggestNominaWorkspaceNavigation(frame: NominaVisualFrame): NominaWorkspaceNavigationSugerida {
  if (frame === 'confirmada') {
    return { tabVisible: 'historial', detalleVista: 'todos', legacyTab: 'historial' };
  }
  return { tabVisible: 'detalle_mensual', detalleVista: 'trabajadores', legacyTab: 'trabajadores' };
}

export interface NominaResumenSuperiorInput {
  trabajadoresAptos: number | null;
  parametrosListos: boolean | null;
  movimientosAprobados: number;
  movimientosPendientes: number;
  asignacionesAplicables: number | null;
  advertenciasCount: number;
  bloqueosCount: number;
  snapshotTotalAdvertencias: number;
  snapshotTotalBloqueados: number;
}

export function buildNominaResumenSuperior(input: NominaResumenSuperiorInput): NominaResumenSuperiorVm {
  return {
    trabajadores:
      input.trabajadoresAptos == null
        ? 'Sin evaluar'
        : `${input.trabajadoresAptos} listo${input.trabajadoresAptos === 1 ? '' : 's'}`,
    parametros:
      input.parametrosListos == null ? 'Sin evaluar' : input.parametrosListos ? 'Revisados' : 'Por revisar',
    movimientos: `${input.movimientosAprobados} aprobados · ${input.movimientosPendientes} pendientes`,
    recurrentes:
      input.asignacionesAplicables == null
        ? 'Sin evaluar'
        : `${input.asignacionesAplicables} vigente${input.asignacionesAplicables === 1 ? '' : 's'}`,
    cambios: input.advertenciasCount + input.snapshotTotalAdvertencias,
    bloqueos: input.bloqueosCount + input.snapshotTotalBloqueados,
  };
}

export interface BuildNominaFrameViewInput {
  frame: NominaVisualFrame;
  estadoClave: ProcesoMensualEstadoClave;
  accion: ProcesoMensualAccionPrincipalVm;
  periodoEtiqueta: string;
  bloqueosCount: number;
  advertenciasCount: number;
  trabajadoresCount: number;
  resumenRevisionTrabajadores: string;
  accionPeriodoEnCurso: boolean;
  preparacionNominaUnificada?: boolean;
}

export interface ResumenRevisionTrabajadoresInput {
  listos: number;
  porRevisar: number;
  bloqueados: number;
  tieneDatos: boolean;
}

export function buildResumenRevisionTrabajadores(input: ResumenRevisionTrabajadoresInput): string {
  if (!input.tieneDatos) return 'sin observaciones disponibles';
  return `${input.listos} listos, ${input.porRevisar} por revisar y ${input.bloqueados} bloqueados`;
}

export type NominaGuiaPanelVariant = 'confirmar' | 'en_curso' | 'antes_generar';

export interface NominaGuiaPanelCopy {
  variant: NominaGuiaPanelVariant;
  titulo: string;
  parrafo?: string;
  items: string[];
  asideTitulo?: string;
  asideTexto?: string;
}

export interface NominaDetallePanelCopy {
  titulo: string;
  oficial: boolean;
  campo1: string;
  campo2: string;
  campo3: string;
  campo4: string;
  estadoOficialLabel?: string;
}

export function buildNominaGuiaPanelCopy(
  frame: NominaVisualFrame,
  periodoEtiqueta: string,
  estadoClave?: string,
): NominaGuiaPanelCopy {
  if (frame === 'lista_para_confirmar') {
    const pendienteCierre =
      estadoClave === 'aprobado_operativamente';
    return {
      variant: 'confirmar',
      titulo: 'Resumen',
      items: [],
      asideTitulo: pendienteCierre
        ? `Cerrar proceso mensual de ${periodoEtiqueta}`
        : `Aprobar nómina de ${periodoEtiqueta}`,
      asideTexto: pendienteCierre
        ? 'Cierre el período tras emitir las liquidaciones.'
        : 'Registre la revisión de RRHH antes de emitir liquidaciones.',
    };
  }
  if (frame === 'generando') {
    return {
      variant: 'en_curso',
      titulo: 'Proceso en curso',
      items: [
        'Revisión del período activo.',
        'Lectura de trabajadores habilitados.',
        'Cruce de movimientos y recurrentes.',
        'Preparación del borrador por trabajador.',
      ],
    };
  }
  return {
    variant: 'antes_generar',
    titulo: 'Antes de generar',
    parrafo:
      'Primero verifique el período y luego genere la nómina mensual. Después podrá revisar trabajador por trabajador antes de confirmar.',
    items: [
      'Trabajadores habilitados para el período.',
      'Parámetros mensuales.',
      'Movimientos aprobados y pendientes.',
      'Asignaciones recurrentes vigentes.',
    ],
  };
}

export function buildNominaDetallePanelCopy(frame: NominaVisualFrame): NominaDetallePanelCopy {
  if (frame === 'confirmada' || frame === 'liquidaciones_generadas') {
    return {
      titulo: 'Versión oficial del período',
      oficial: true,
      campo1: 'Versión cerrada',
      campo2: 'Trabajadores',
      campo3: 'Bloqueos críticos',
      campo4: 'Estado',
      estadoOficialLabel: 'Base oficial para liquidaciones',
    };
  }
  return {
    titulo: 'Detalle del período',
    oficial: false,
    campo1: 'Trabajadores considerados',
    campo2: 'Movimientos incluidos',
    campo3: 'Recurrentes considerados',
    campo4: 'Total líquido estimado',
  };
}

export function buildNominaFrameView(input: BuildNominaFrameViewInput): NominaVisualFrameView {
  const {
    frame,
    estadoClave,
    accion,
    periodoEtiqueta,
    bloqueosCount,
    advertenciasCount,
    trabajadoresCount,
    resumenRevisionTrabajadores,
  } = input;

  const base = (
    data: Omit<NominaVisualFrameView, 'frame' | 'ctaLabel' | 'ctaDisabled' | 'ctaTipo' | 'ctaRuta' | 'ctaAccion'>,
  ): NominaVisualFrameView => ({
    frame,
    ...data,
    ctaLabel: accion.label,
    ctaDisabled: !!accion.disabled || input.accionPeriodoEnCurso,
    ctaTipo: accion.tipo,
    ctaRuta: accion.ruta,
    ctaAccion: accion.accionLocal,
  });

  switch (frame) {
    case 'generando':
      return base(
        input.preparacionNominaUnificada
          ? {
              chip: 'En curso',
              titulo: 'Verificando y generando la nómina mensual.',
              texto:
                'Revisamos trabajadores, parámetros, movimientos y recurrentes, y armamos el borrador preliminar del período en un solo paso.',
              info: 'Al terminar verá el detalle por trabajador. Aún no es la confirmación oficial.',
            }
          : {
              chip: 'Generando',
              titulo: 'Estamos preparando la nómina mensual.',
              texto:
                'Estamos revisando trabajadores, parámetros, movimientos y recurrentes para armar el borrador del período.',
              info: 'Este paso genera una versión de trabajo. Todavía no es la base oficial.',
            },
      );
    case 'en_revision': {
      const esBorrador = estadoClave === 'base_lista';
      return base({
        chip: esBorrador ? 'Borrador generado' : 'En revisión',
        titulo: esBorrador ? 'Borrador de nómina mensual generado.' : 'Nómina en revisión.',
        texto: esBorrador
          ? 'Revise trabajadores listos para nómina, movimientos y recurrentes antes de continuar.'
          : 'Revise trabajadores con cambios, advertencias o bloqueos antes de confirmar la nómina mensual.',
        info: `Hay ${trabajadoresCount} trabajadores en revisión: ${resumenRevisionTrabajadores}.`,
      });
    }
    case 'con_pendientes':
      return base({
        chip: 'Con pendientes',
        titulo: 'Hay trabajadores con datos obligatorios pendientes.',
        texto: 'Resuelve los bloqueos críticos antes de confirmar la nómina mensual del período.',
        info:
          bloqueosCount > 0
            ? `${bloqueosCount} bloqueo${bloqueosCount === 1 ? '' : 's'} crítico${bloqueosCount === 1 ? '' : 's'} requiere${bloqueosCount === 1 ? '' : 'n'} revisión.`
            : 'Los cambios no confirmados quedarán registrados en el historial operativo.',
      });
    case 'lista_para_confirmar': {
      const pendienteCierre = estadoClave === 'aprobado_operativamente';
      const pendienteRegistrar = estadoClave === 'resultado_guardado';
      const pendienteGuardar = estadoClave === 'resultado_listo_para_guardar';
      return base({
        chip: pendienteCierre ? 'Revisión registrada' : pendienteRegistrar ? 'Revisión guardada' : 'Lista para guardar',
        titulo: pendienteCierre
          ? 'Nómina aprobada. Falta emitir liquidaciones o cerrar el período según el paso actual.'
          : pendienteRegistrar
            ? 'Versión guardada. Falta aprobar la nómina del período.'
            : pendienteGuardar
              ? 'La nómina está lista para guardar la revisión del período.'
              : 'La nómina mensual está lista para guardar la revisión.',
        texto: pendienteCierre
          ? 'Use el botón superior para generar liquidaciones o cerrar el proceso mensual.'
          : pendienteRegistrar
            ? 'Apruebe la nómina del período antes de emitir liquidaciones.'
            : pendienteGuardar
              ? 'Guarde la versión revisada. Luego podrá aprobar la nómina.'
              : 'Todos los bloqueos críticos fueron resueltos. Siga el paso indicado en la barra superior.',
        info: pendienteCierre
          ? 'El cierre del período es el paso final, después de emitir liquidaciones.'
          : 'Apruebe la nómina antes de emitir liquidaciones y cerrar el período.',
      });
    }
    case 'confirmada':
      return base({
        chip: 'Cerrada',
        titulo: 'Proceso mensual cerrado.',
        texto: 'El período quedó cerrado operativamente. La nómina no admite cambios en este estado.',
        info: 'Si cambian datos posteriores, se requerirá reapertura del período en una fase posterior.',
      });
    case 'liquidaciones_generadas':
      return base({
        chip: 'Liquidaciones emitidas',
        titulo: 'Liquidaciones emitidas desde la nómina aprobada.',
        texto: 'Las liquidaciones del período ya fueron emitidas. Puede cerrar el proceso mensual si aún no lo hizo.',
        info: `La trazabilidad queda asociada a la versión aprobada de ${periodoEtiqueta}.`,
      });
    case 'sin_generar':
    default:
      return base({
        chip: 'Sin generar',
        titulo: `Todavía no existe una nómina mensual para ${periodoEtiqueta}.`,
        texto: 'Verifique el período y genere la nómina para revisar trabajadores, parámetros, movimientos y recurrentes antes de confirmar.',
        info:
          advertenciasCount > 0
            ? `El período tiene ${advertenciasCount} advertencia${advertenciasCount === 1 ? '' : 's'} revisable${advertenciasCount === 1 ? '' : 's'} antes de generar.`
            : 'Tras aprobar, emita liquidaciones y luego cierre el proceso mensual.',
      });
  }
}

export function buildAlertasPeriodoResumen(input: {
  validando: boolean;
  tieneResultado: boolean;
  nominaGenerada: boolean;
  bloqueosCount: number;
  advertenciasCount: number;
}): AlertasPeriodoResumenVm {
  const mostrarBloque = input.nominaGenerada;

  if (input.validando) {
    return {
      modo: 'evaluando',
      mensaje: 'Preparando revisión del período...',
      criticas: 0,
      advertencias: 0,
      mostrarDetalle: false,
      mostrarBloque,
    };
  }

  if (!input.tieneResultado) {
    return {
      modo: 'sin-evaluar',
      mensaje: 'Verifique el período o genere la nómina para ver trabajadores que requieren revisión.',
      criticas: 0,
      advertencias: 0,
      mostrarDetalle: false,
      mostrarBloque,
    };
  }

  if (!input.bloqueosCount && !input.advertenciasCount) {
    return {
      modo: 'ok',
      mensaje: 'Sin bloqueos críticos para continuar.',
      criticas: 0,
      advertencias: 0,
      mostrarDetalle: false,
      mostrarBloque,
    };
  }

  return {
    modo: 'alertas',
    criticas: input.bloqueosCount,
    advertencias: input.advertenciasCount,
    mostrarDetalle: true,
    mostrarBloque,
  };
}

export interface BitacoraEtapasInput {
  estado: ProcesoMensualEstadoOperativoVm;
  tieneResultado: boolean;
  tienePreNomina: boolean;
  tieneCalculo: boolean;
  tieneSnapshot: boolean;
  tieneAprobacion: boolean;
  nominaCerrada: boolean;
}

export function buildBitacoraEtapas(input: BitacoraEtapasInput): BitacoraEtapaVm[] {
  const estado = input.estado;
  const etapaActiva = estado.etapaActiva;
  const validado = input.tieneResultado;
  const baseLista = input.tienePreNomina;
  const calculoListo = input.tieneCalculo;
  const guardado = input.tieneSnapshot;
  const aprobado = input.tieneAprobacion;
  const cerrada = input.nominaCerrada;
  const advertencias = asArray(estado.advertencias).length;
  const bloqueos = asArray(estado.bloqueos).length;

  const marca = (hecho: boolean, actual: boolean): BitacoraSubpasoMarca =>
    hecho ? 'hecho' : actual ? 'actual' : 'pendiente';

  const etapaCalculoActiva = etapaActiva === 'calculo' || etapaActiva === 'guardar';
  const calculoBloqueada = estado.estadoClave === 'resultado_con_bloqueos';

  const resumenValidar = (): string => {
    if (validado && etapaActiva !== 'validar') return 'Período verificado';
    if (etapaActiva === 'validar') return validado ? 'Período verificado' : 'Verificación en curso';
    return 'Sin verificar';
  };

  const resumenBase = (): string => {
    if (baseLista) return 'Borrador generado';
    if (etapaActiva === 'base') return 'Generar nómina mensual';
    return validado ? 'Pendiente de generar' : 'Requiere verificación previa';
  };

  const resumenCalculo = (): string => {
    if (calculoBloqueada) return bloqueos === 1 ? '1 bloqueo por resolver' : `${bloqueos} bloqueos por resolver`;
    if (guardado && !etapaCalculoActiva) return 'Lista para aprobar';
    if (advertencias && (calculoListo || etapaCalculoActiva)) {
      return advertencias === 1 ? '1 advertencia revisable' : `${advertencias} advertencias revisables`;
    }
    if (calculoListo) return 'Trabajadores en revisión';
    if (etapaCalculoActiva) return 'Revisión de trabajadores en curso';
    return baseLista ? 'Pendiente de revisión' : 'Requiere nómina generada';
  };

  const resumenAprobar = (): string => {
    if (cerrada || aprobado) return 'Nómina aprobada';
    if (guardado) return 'Pendiente de aprobar';
    if (etapaActiva === 'aprobar_cerrar' && !aprobado) return 'Aprobación en curso';
    return 'Pendiente de revisión completa';
  };

  const resumenCierre = (): string => {
    if (cerrada) return 'Proceso cerrado';
    if (aprobado && estado.estadoClave === 'liquidaciones_disponibles') return 'Pendiente de cierre';
    if (aprobado && etapaActiva === 'aprobar_cerrar') return 'Cierre en curso';
    return 'Pendiente';
  };

  const resumenLiquidaciones = (): string => {
    if (estado.estadoClave === 'liquidaciones_disponibles') return 'Liquidaciones emitidas';
    if (cerrada && estado.estadoClave === 'nomina_cerrada') return 'Sin emitir';
    if (etapaActiva === 'liquidaciones') return 'Emisión disponible';
    return 'Disponible tras aprobar';
  };

  const subpasosValidar = (): BitacoraSubpasoVm[] => {
    if (etapaActiva !== 'validar' && etapaActiva !== 'base') return [];
    if (baseLista) return [];
    return [{ marca: validado ? 'actual' : 'pendiente', etiqueta: 'Verificar y generar nómina' }];
  };

  const subpasosBase = (): BitacoraSubpasoVm[] => {
    if (etapaActiva !== 'base') return [];
    return [
      { marca: marca(baseLista, !baseLista), etiqueta: 'Generar borrador' },
      { marca: marca(false, baseLista), etiqueta: 'Revisar trabajadores' },
    ];
  };

  const subpasosCalculo = (): BitacoraSubpasoVm[] => {
    if (!etapaCalculoActiva) return [];
    return [
      { marca: marca(calculoListo, !calculoListo), etiqueta: 'Revisar trabajadores' },
      {
        marca: !advertencias ? 'hecho' : calculoListo ? 'actual' : 'pendiente',
        etiqueta: 'Resolver advertencias',
      },
      { marca: marca(guardado, calculoListo && !guardado), etiqueta: 'Guardar revisión' },
    ];
  };

  const subpasosAprobar = (): BitacoraSubpasoVm[] => {
    if (etapaActiva !== 'aprobar_cerrar' || aprobado) return [];
    return [{ marca: marca(aprobado, !aprobado), etiqueta: 'Aprobar nómina' }];
  };

  const subpasosCierre = (): BitacoraSubpasoVm[] => {
    if (etapaActiva !== 'aprobar_cerrar' || !aprobado) return [];
    return [{ marca: marca(cerrada, !cerrada), etiqueta: 'Cerrar proceso mensual' }];
  };

  const subpasosLiquidaciones = (): BitacoraSubpasoVm[] => {
    if (etapaActiva !== 'liquidaciones') return [];
    const emitidas = estado.estadoClave === 'liquidaciones_disponibles';
    return [
      { marca: marca(emitidas, !emitidas), etiqueta: 'Generar liquidaciones' },
      { marca: emitidas ? 'hecho' : 'pendiente', etiqueta: 'Ver liquidaciones' },
    ];
  };

  return [
    {
      clave: 'validar',
      etiqueta: baseLista ? 'Verificar período' : 'Verificar y generar nómina',
      resumen: baseLista ? resumenValidar() : (validado ? resumenBase() : resumenValidar()),
      activa: !baseLista && (etapaActiva === 'validar' || etapaActiva === 'base'),
      completada: baseLista,
      bloqueada: false,
      subpasos: subpasosValidar(),
    },
    {
      clave: 'base',
      etiqueta: 'Generar nómina',
      resumen: resumenBase(),
      activa: baseLista && etapaActiva === 'base',
      completada: baseLista && etapaActiva !== 'validar' && etapaActiva !== 'base',
      bloqueada: false,
      subpasos: subpasosBase(),
    },
    {
      clave: 'calculo',
      etiqueta: 'Revisar trabajadores',
      resumen: resumenCalculo(),
      activa: etapaCalculoActiva,
      completada: guardado && !etapaCalculoActiva,
      bloqueada: calculoBloqueada,
      subpasos: subpasosCalculo(),
    },
    {
      clave: 'aprobar',
      etiqueta: 'Aprobar nómina',
      resumen: resumenAprobar(),
      activa: etapaActiva === 'aprobar_cerrar' && !aprobado,
      completada: aprobado,
      bloqueada: false,
      subpasos: subpasosAprobar(),
    },
    {
      clave: 'liquidaciones',
      etiqueta: 'Generar liquidaciones',
      resumen: resumenLiquidaciones(),
      activa: etapaActiva === 'liquidaciones',
      completada: estado.estadoClave === 'liquidaciones_disponibles',
      bloqueada: !aprobado,
      subpasos: subpasosLiquidaciones(),
    },
    {
      clave: 'cierre',
      etiqueta: 'Cerrar proceso mensual',
      resumen: resumenCierre(),
      activa: etapaActiva === 'aprobar_cerrar' && aprobado && !cerrada,
      completada: cerrada,
      bloqueada: !aprobado,
      subpasos: subpasosCierre(),
    },
  ];
}

export function mapBitacoraRailEtapas(etapas: BitacoraEtapaVm[]): BitacoraRailEtapaVm[] {
  return etapas
    .filter((etapa) => etapa.clave !== 'base' || etapa.completada || etapa.activa)
    .map((etapa) => ({
    clave: etapa.clave,
    etiqueta: etapa.etiqueta,
    estadoCorto: etapa.bloqueada
      ? 'Bloqueado'
      : etapa.completada && !etapa.activa
        ? 'Listo'
        : etapa.activa
          ? 'En curso'
          : 'Pendiente',
    marca: etapa.bloqueada
      ? 'bloqueado'
      : etapa.completada && !etapa.activa
        ? 'hecho'
        : etapa.activa
          ? 'actual'
          : 'pendiente',
    activa: etapa.activa,
  }));
}
