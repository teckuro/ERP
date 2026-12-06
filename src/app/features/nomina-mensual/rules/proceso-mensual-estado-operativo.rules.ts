export type ProcesoMensualEstadoClave =
  | 'pendiente_validacion'
  | 'periodo_con_pendientes'
  | 'listo_para_generar_base'
  | 'base_lista'
  | 'resultado_con_bloqueos'
  | 'resultado_preliminar_revisable'
  | 'resultado_listo_para_guardar'
  | 'resultado_guardado'
  | 'aprobado_operativamente'
  | 'nomina_cerrada'
  | 'liquidaciones_disponibles';

export type ProcesoMensualEtapaClave = 'validar' | 'base' | 'calculo' | 'guardar' | 'aprobar_cerrar' | 'liquidaciones';
export type ProcesoMensualDisclosureClave = 'base' | 'calculo' | 'guardado' | 'aprobacion' | 'cierre' | 'liquidaciones';
export type ProcesoMensualEstadoSeveridad = 'neutral' | 'info' | 'warning' | 'danger' | 'success';
export type ProcesoMensualTimelineEstado = 'Actual' | 'Completo' | 'Pendiente' | 'Bloqueada';

export type ProcesoMensualAccionLocal =
  | 'validarPeriodo'
  | 'generarBase'
  | 'actualizarBase'
  | 'calcularPreliminar'
  | 'guardarResultado'
  | 'aprobarResultado'
  | 'cerrarNomina'
  | 'confirmarNomina'
  | 'revisarBloqueos';

export interface ProcesoMensualPendienteVm {
  codigo: string;
  titulo: string;
  descripcion: string;
  severidad: ProcesoMensualEstadoSeveridad;
  ruta?: string;
  accionLocal?: ProcesoMensualAccionLocal;
  accionLabel?: string;
}

export interface ProcesoMensualAccionPrincipalVm {
  label: string;
  descripcion: string;
  tipo: 'local' | 'ruta' | 'ninguna';
  ruta?: string;
  accionLocal?: ProcesoMensualAccionLocal;
  disabled?: boolean;
  disabledReason?: string;
}

export interface ProcesoMensualTimelineItemVm {
  numero: string;
  titulo: string;
  estado: ProcesoMensualTimelineEstado;
  descripcion: string;
}

export interface ProcesoMensualEstadoOperativoVm {
  estadoClave: ProcesoMensualEstadoClave;
  titulo: string;
  descripcion: string;
  severidad: ProcesoMensualEstadoSeveridad;
  accionPrincipal: ProcesoMensualAccionPrincipalVm;
  etapaActiva: ProcesoMensualEtapaClave;
  disclosureActivo: ProcesoMensualDisclosureClave;
  timeline: ProcesoMensualTimelineItemVm[];
  queFaltaAhora: ProcesoMensualPendienteVm[];
  accionesRapidas: ProcesoMensualPendienteVm[];
  bloqueos: ProcesoMensualPendienteVm[];
  advertencias: ProcesoMensualPendienteVm[];
  informaciones: ProcesoMensualPendienteVm[];
}

export interface ProcesoMensualEstadoOperativoInput {
  periodoValido: boolean;
  tienePrevalidacion: boolean;
  /** Calendario + fila parametros_generales del período listos (prevalidación). */
  parametrosOperativos: boolean;
  bloqueosPrevalidacion: ProcesoMensualPendienteVm[];
  advertenciasPrevalidacion: ProcesoMensualPendienteVm[];
  informacionesPrevalidacion: ProcesoMensualPendienteVm[];
  baseGenerada: boolean;
  calculoGenerado: boolean;
  calculoConBloqueos: boolean;
  calculoConAdvertencias: boolean;
  bloqueosCalculo: ProcesoMensualPendienteVm[];
  advertenciasCalculo: ProcesoMensualPendienteVm[];
  resultadoGuardado: boolean;
  aprobadoOperativamente: boolean;
  cerradoOperativamente: boolean;
  liquidacionesDisponibles: boolean;
  puedeGenerarBase: boolean;
  puedeCalcular: boolean;
  puedeGuardarResultado: boolean;
  puedeAprobar: boolean;
  puedeCerrar: boolean;
  razonNoPuedeGuardar?: string;
  razonNoPuedeAprobar?: string;
  razonNoPuedeCerrar?: string;
  /** Sin bloqueados ni observaciones en el panel masivo (cuando hay filas). */
  revisionTrabajadoresCompleta?: boolean;
}

const ACCESOS_RAPIDOS: ProcesoMensualPendienteVm[] = [
  {
    codigo: 'MOVIMIENTOS_REMUNERACION',
    titulo: 'Movimientos de remuneración',
    descripcion: 'Revisar bonos, descuentos, anticipos, recurrentes y cuotas que impactan el período.',
    severidad: 'neutral',
    ruta: '/remuneraciones/novedades-mensuales',
    accionLabel: 'Revisar movimientos',
  },
  {
    codigo: 'MOVIMIENTOS_RECURRENTES',
    titulo: 'Vista recurrente',
    descripcion: 'Administrar movimientos vigentes que se repiten mes a mes.',
    severidad: 'neutral',
    ruta: '/remuneraciones/haberes-descuentos',
    accionLabel: 'Revisar recurrentes',
  },
  {
    codigo: 'PARAMETROS',
    titulo: 'Parámetros',
    descripcion: 'Revisar parámetros operativos del período.',
    severidad: 'neutral',
    ruta: '/parametros',
    accionLabel: 'Revisar parámetros',
  },
];

const CODIGOS_PENDIENTE_CRITICO_PRE_GENERACION = new Set([
  'PERIODO_FORMATO_INVALIDO',
  'PARAMETROS_LECTURA_ERROR',
  'PARAMETROS_SIN_FILA',
  'PARAMETROS_CALENDARIO_LECTURA',
  'PARAMETROS_ESTADO_PERIODO_INOPERATIVO',
  'TRABAJADORES_BLOQUEADOS_NOMINA',
  'EMPLEADOS_SIN_ACTIVOS_APTOS',
  'ENTRADAS_BLOQUEANTES',
  'BLOQ-001',
  'BLOQ-002',
  'BLOQ-004',
  'BLOQ-006',
]);

function pendienteCriticoAntesDeGenerarNomina(codigo: string): boolean {
  if (CODIGOS_PENDIENTE_CRITICO_PRE_GENERACION.has(codigo)) {
    return true;
  }
  return codigo.startsWith('PARAMETROS_') && !codigo.startsWith('PARAM_MIN_');
}

export function filtrarBloqueosCriticosPrevalidacion(
  input: Pick<ProcesoMensualEstadoOperativoInput, 'bloqueosPrevalidacion' | 'parametrosOperativos'>,
): ProcesoMensualPendienteVm[] {
  return input.bloqueosPrevalidacion.filter((bloqueo) => {
    if (bloqueo.codigo === 'BLOQ-005') {
      return false;
    }
    if (bloqueo.codigo === 'BLOQ-004' && input.parametrosOperativos) {
      return false;
    }
    return pendienteCriticoAntesDeGenerarNomina(bloqueo.codigo);
  });
}

export function hayPendientesRevisionTrabajadores(
  pendientes: readonly ProcesoMensualPendienteVm[],
): boolean {
  return pendientes.some(
    (pendiente) => bloqueoDestinoTrabajadores(pendiente) || pendienteRequiereRevisionTrabajador(pendiente),
  );
}

function pendienteRequiereRevisionTrabajador(pendiente: ProcesoMensualPendienteVm): boolean {
  const codigo = pendiente.codigo.toUpperCase();
  return codigo === 'ADV-003' || codigo === 'BLOQ-003';
}

export function resolverEstadoOperativoProcesoMensual(
  input: ProcesoMensualEstadoOperativoInput,
): ProcesoMensualEstadoOperativoVm {
  const bloqueosCriticosPrevalidacion = filtrarBloqueosCriticosPrevalidacion(input);

  if (input.cerradoOperativamente && input.liquidacionesDisponibles) {
    return buildEstado(input, {
      estadoClave: 'nomina_cerrada',
      titulo: 'Proceso mensual cerrado',
      descripcion: 'El período quedó cerrado operativamente y las liquidaciones emitidas quedan disponibles para consulta.',
      severidad: 'success',
      accionPrincipal: ruta('Ver liquidaciones', 'Consulta las liquidaciones emitidas del período cerrado.', '/remuneraciones/liquidaciones'),
      etapaActiva: 'liquidaciones',
      disclosureActivo: 'liquidaciones',
      queFaltaAhora: [info('PROCESO_CERRADO', 'Proceso mensual cerrado', 'Consulta las liquidaciones emitidas. PDF, firma, envío, Previred, LRE, banco y contabilidad siguen fuera de alcance.')],
    });
  }

  if (input.cerradoOperativamente) {
    return buildEstado(input, {
      estadoClave: 'nomina_cerrada',
      titulo: 'Proceso cerrado',
      descripcion: 'El proceso mensual del período quedó cerrado. La nómina no admite cambios operativos.',
      severidad: 'success',
      accionPrincipal: input.liquidacionesDisponibles
        ? ruta('Ver liquidaciones', 'Consulta las liquidaciones emitidas del período.', '/remuneraciones/liquidaciones')
        : { label: 'Proceso cerrado', descripcion: 'Período cerrado sin liquidaciones emitidas.', tipo: 'ninguna' },
      etapaActiva: 'liquidaciones',
      disclosureActivo: 'liquidaciones',
      queFaltaAhora: [info('NOMINA_CERRADA', 'Proceso cerrado', 'El período quedó cerrado operativamente.')],
    });
  }

  if (input.aprobadoOperativamente) {
    // Orden del flujo: aprobar -> emitir -> cerrar. Tras aprobar, primero se emiten liquidaciones.
    if (!input.liquidacionesDisponibles) {
      return buildEstado(input, {
        estadoClave: 'aprobado_operativamente',
        titulo: 'Revisión registrada',
        descripcion: 'La nómina quedó aprobada. Genere las liquidaciones del período antes de cerrarlo.',
        severidad: 'info',
        accionPrincipal: ruta(
          'Generar liquidaciones',
          'Emita las liquidaciones desde la nómina aprobada. El cierre del período es el paso final.',
          '/remuneraciones/liquidaciones',
        ),
        etapaActiva: 'liquidaciones',
        disclosureActivo: 'liquidaciones',
        queFaltaAhora: [info('FALTA_EMISION', 'Generar liquidaciones', 'Con la nómina aprobada, emite las liquidaciones del período. El cierre queda como bloqueo final.')],
      });
    }
    return buildEstado(input, {
      estadoClave: 'aprobado_operativamente',
      titulo: 'Liquidaciones emitidas',
      descripcion: 'Las liquidaciones del período ya están emitidas. Cierre el proceso mensual para finalizar el período.',
      severidad: 'success',
      accionPrincipal: local(
        'Cerrar proceso mensual',
        'Cierre el período como base oficial. Es el paso final del flujo.',
        'cerrarNomina',
        !input.puedeCerrar,
        input.razonNoPuedeCerrar,
      ),
      etapaActiva: 'aprobar_cerrar',
      disclosureActivo: 'cierre',
      queFaltaAhora: [info('FALTA_CIERRE', 'Cerrar proceso mensual', 'El cierre operativo es el paso final del período.')],
    });
  }

  if (input.resultadoGuardado) {
    return buildEstado(input, {
      estadoClave: 'resultado_guardado',
      titulo: 'Revisión guardada',
      descripcion: 'La versión revisada quedó guardada. Falta aprobar la nómina del período.',
      severidad: 'info',
      accionPrincipal: local(
        'Aprobar nómina',
        'Registre la revisión de RRHH. Luego se emiten las liquidaciones y se cierra el período.',
        'aprobarResultado',
        !input.puedeAprobar,
        input.razonNoPuedeAprobar,
      ),
      etapaActiva: 'aprobar_cerrar',
      disclosureActivo: 'aprobacion',
      queFaltaAhora: [info('FALTA_APROBACION_CIERRE', 'Aprobar nómina', 'Registre la revisión para dejar la versión lista para emitir liquidaciones.')],
    });
  }

  if (input.calculoGenerado) {
    if (input.calculoConBloqueos || input.bloqueosCalculo.length > 0) {
      return buildEstado(input, {
        estadoClave: 'resultado_con_bloqueos',
        titulo: 'En revisión',
        descripcion: 'Hay trabajadores o datos del período con bloqueos. Resuélvelos antes de aprobar la nómina.',
        severidad: 'danger',
        accionPrincipal: local('Revisar trabajadores', 'Corrija bloqueos y advertencias antes de aprobar la nómina mensual.', 'revisarBloqueos', false),
        etapaActiva: 'calculo',
        disclosureActivo: 'calculo',
        queFaltaAhora: [...input.bloqueosCalculo, ...input.advertenciasCalculo],
      });
    }

    const conAdvertencias = input.calculoConAdvertencias || input.advertenciasCalculo.length > 0;
    return buildEstado(input, {
      estadoClave: conAdvertencias ? 'resultado_preliminar_revisable' : 'resultado_listo_para_guardar',
      titulo: conAdvertencias ? 'En revisión' : 'Lista para guardar revisión',
      descripcion: conAdvertencias
        ? 'La nómina tiene advertencias revisables, pero no bloqueos críticos.'
        : 'La nómina mensual puede quedar guardada como versión revisada antes de aprobarse.',
      severidad: conAdvertencias ? 'warning' : 'success',
      accionPrincipal: local(
        conAdvertencias ? 'Revisar trabajadores' : 'Guardar revisión',
        conAdvertencias
          ? 'Revise advertencias por trabajador antes de confirmar.'
          : 'Guarde esta versión revisada del período antes de registrar la revisión de RRHH.',
        conAdvertencias ? 'revisarBloqueos' : 'confirmarNomina',
        !input.puedeGuardarResultado,
        input.razonNoPuedeGuardar,
      ),
      etapaActiva: 'guardar',
      disclosureActivo: 'calculo',
      queFaltaAhora: conAdvertencias
        ? [...input.advertenciasCalculo, info('GUARDADO_PERMITIDO', 'Advertencias revisables', 'Las advertencias no bloquean el guardado salvo que una regla existente lo indique.')]
        : [info('LISTO_GUARDAR', 'Guardar revisión', 'La versión revisada queda lista para registrar la revisión de remuneraciones.')],
    });
  }

  if (input.baseGenerada) {
    const accionBorrador = accionPrincipalBorradorGenerado(input);
    return buildEstado(input, {
      estadoClave: 'base_lista',
      titulo: 'Borrador generado',
      descripcion: accionBorrador.accionLocal === 'confirmarNomina'
        ? 'La revisión por trabajador está al día. Calcule la nómina preliminar para guardar la revisión.'
        : 'La nómina preliminar del período está calculada. Revise trabajadores, montos y movimientos antes de confirmar.',
      severidad: 'info',
      accionPrincipal: accionBorrador,
      etapaActiva: 'calculo',
      disclosureActivo: 'calculo',
      queFaltaAhora: [
        accionBorrador.accionLocal === 'confirmarNomina'
          ? info('LISTO_CALCULO', 'Calcular nómina preliminar', 'Con la revisión al día, calcule para ver montos y guardar la revisión.')
          : info('FALTA_CALCULO', 'Revisar trabajadores', 'Revise trabajadores listos para nómina y continúe la revisión del período.'),
      ],
    });
  }

  if (!input.periodoValido || !input.tienePrevalidacion) {
    return buildEstado(input, {
      estadoClave: 'pendiente_validacion',
      titulo: 'Sin verificar',
      descripcion: 'Verifique trabajadores, parámetros, movimientos y recurrentes del período antes de generar la nómina.',
      severidad: 'neutral',
      accionPrincipal: local('Verificar y generar nómina', 'Revise el período y, si no hay bloqueos críticos, genere el borrador de nómina.', 'validarPeriodo', !input.periodoValido),
      etapaActiva: 'validar',
      disclosureActivo: 'base',
      queFaltaAhora: [info('VERIFICAR_PERIODO', 'Verificar período', 'Revise el período activo antes de generar la nómina mensual.')],
    });
  }

  if (bloqueosCriticosPrevalidacion.length > 0) {
    const accion = resolverAccionPrincipalPeriodoConPendientes(input, bloqueosCriticosPrevalidacion);
    return buildEstado(input, {
      estadoClave: 'periodo_con_pendientes',
      titulo: 'En revisión',
      descripcion: 'Hay trabajadores o datos obligatorios que RRHH debe revisar antes de continuar.',
      severidad: 'danger',
      accionPrincipal: accion,
      etapaActiva: 'validar',
      disclosureActivo: 'base',
      queFaltaAhora: [...bloqueosCriticosPrevalidacion, ...input.advertenciasPrevalidacion],
    });
  }

  return buildEstado(input, {
    estadoClave: 'listo_para_generar_base',
    titulo: 'Período verificado',
    descripcion: 'El período está verificado. Puede generarse el borrador de nómina mensual en el mismo paso.',
    severidad: input.advertenciasPrevalidacion.length ? 'warning' : 'success',
    accionPrincipal: local(
      'Verificar y generar nómina',
      'Consolida trabajadores, movimientos del mes y calcula la nómina preliminar del período.',
      'generarBase',
      !input.puedeGenerarBase,
    ),
    etapaActiva: 'base',
    disclosureActivo: 'base',
    queFaltaAhora: [
      info('FALTA_NOMINA', 'Generar nómina', 'La nómina mensual consolida trabajadores listos para nómina y movimientos del período.'),
      ...input.advertenciasPrevalidacion,
    ],
  });
}

function buildEstado(
  input: ProcesoMensualEstadoOperativoInput,
  estado: Omit<ProcesoMensualEstadoOperativoVm, 'timeline' | 'accionesRapidas' | 'bloqueos' | 'advertencias' | 'informaciones'>,
): ProcesoMensualEstadoOperativoVm {
  const bloqueos = [...input.bloqueosPrevalidacion, ...input.bloqueosCalculo].filter((b) => b.codigo !== 'BLOQ-005');
  const advertencias = [...input.advertenciasPrevalidacion, ...input.advertenciasCalculo];
  return {
    ...estado,
    timeline: construirTimeline(input, estado.etapaActiva),
    accionesRapidas: ACCESOS_RAPIDOS,
    bloqueos,
    advertencias,
    informaciones: input.informacionesPrevalidacion,
  };
}

function construirTimeline(
  input: ProcesoMensualEstadoOperativoInput,
  etapaActiva: ProcesoMensualEtapaClave,
): ProcesoMensualTimelineItemVm[] {
  const preparacionCompleta = input.tienePrevalidacion && input.baseGenerada;
  const preparacionActual = etapaActiva === 'validar' || etapaActiva === 'base';
  const revisionCompleta = input.resultadoGuardado;
  const revisionActual = etapaActiva === 'calculo' || etapaActiva === 'guardar';
  const aprobacionCompleta = input.aprobadoOperativamente || input.cerradoOperativamente;
  const aprobacionActual =
    etapaActiva === 'aprobar_cerrar' && !input.aprobadoOperativamente && input.resultadoGuardado;
  const liquidacionesCompletas = input.liquidacionesDisponibles;
  const liquidacionesActual = etapaActiva === 'liquidaciones' && input.aprobadoOperativamente && !liquidacionesCompletas;
  const cierreCompleto = input.cerradoOperativamente;
  const cierreActual =
    input.aprobadoOperativamente && liquidacionesCompletas && !cierreCompleto && etapaActiva === 'aprobar_cerrar';

  return [
    {
      numero: '1',
      titulo: input.tienePrevalidacion && !input.baseGenerada ? 'Generar nómina' : 'Verificar período',
      estado: preparacionCompleta ? 'Completo' : preparacionActual ? 'Actual' : 'Pendiente',
      descripcion: preparacionCompleta
        ? 'Nómina generada'
        : input.tienePrevalidacion && !input.baseGenerada
          ? 'Período verificado'
          : 'Sin verificar',
    },
    {
      numero: '2',
      titulo: 'Revisar trabajadores',
      estado: input.calculoConBloqueos
        ? 'Bloqueada'
        : revisionCompleta
          ? 'Completo'
          : revisionActual
            ? 'Actual'
            : 'Pendiente',
      descripcion: revisionCompleta
        ? 'Trabajadores revisados'
        : input.calculoGenerado
          ? 'Revisión pendiente'
          : revisionActual
            ? 'Trabajadores por revisar'
            : 'Pendiente',
    },
    {
      numero: '3',
      titulo: 'Aprobar nómina',
      estado: aprobacionCompleta ? 'Completo' : aprobacionActual ? 'Actual' : 'Pendiente',
      descripcion: input.cerradoOperativamente || input.aprobadoOperativamente
        ? 'Nómina aprobada'
        : aprobacionActual
          ? 'Pendiente de aprobar'
          : 'Pendiente',
    },
    {
      numero: '4',
      titulo: 'Generar liquidaciones',
      estado: liquidacionesCompletas ? 'Completo' : liquidacionesActual ? 'Actual' : 'Pendiente',
      descripcion: liquidacionesCompletas
        ? 'Liquidaciones emitidas'
        : input.aprobadoOperativamente
          ? 'Pendiente de emitir'
          : 'Pendiente',
    },
    {
      numero: '5',
      titulo: 'Cerrar proceso mensual',
      estado: cierreCompleto ? 'Completo' : cierreActual ? 'Actual' : 'Pendiente',
      descripcion: cierreCompleto ? 'Proceso cerrado' : cierreActual ? 'Pendiente de cierre' : 'Pendiente',
    },
  ];
}

export function bloqueoDestinoParametros(bloqueo: ProcesoMensualPendienteVm): boolean {
  return bloqueo.ruta === '/parametros' || bloqueo.codigo === 'BLOQ-004';
}

export function bloqueoDestinoTrabajadores(bloqueo: ProcesoMensualPendienteVm): boolean {
  const codigo = bloqueo.codigo.toUpperCase();
  return (
    bloqueo.accionLocal === 'revisarBloqueos' ||
    codigo === 'BLOQ-003' ||
    codigo === 'BLOQ-006' ||
    codigo.includes('TRABAJ')
  );
}

export function bloqueoDestinoNominaPeriodo(bloqueo: ProcesoMensualPendienteVm): boolean {
  return !bloqueoDestinoParametros(bloqueo) && !bloqueoDestinoTrabajadores(bloqueo);
}

export interface BloqueosConfiguracionPeriodoConteo {
  trabajadores: number;
  nomina: number;
}

export function contarBloqueosConfiguracionPeriodo(
  bloqueos: readonly ProcesoMensualPendienteVm[],
): BloqueosConfiguracionPeriodoConteo {
  let trabajadores = 0;
  let nomina = 0;
  for (const bloqueo of bloqueos) {
    if (bloqueoDestinoParametros(bloqueo)) {
      continue;
    }
    if (bloqueoDestinoTrabajadores(bloqueo)) {
      trabajadores += 1;
    } else {
      nomina += 1;
    }
  }
  return { trabajadores, nomina };
}

function accionPrincipalBorradorGenerado(
  input: ProcesoMensualEstadoOperativoInput,
): ProcesoMensualAccionPrincipalVm {
  const pendientes = [
    ...input.bloqueosPrevalidacion,
    ...input.advertenciasPrevalidacion,
    ...input.bloqueosCalculo,
    ...input.advertenciasCalculo,
  ];
  const revisionAlDia =
    !hayPendientesRevisionTrabajadores(pendientes)
    && (input.revisionTrabajadoresCompleta ?? false);

  if (revisionAlDia) {
    return local(
      'Calcular nómina preliminar',
      'La revisión por trabajador está al día. Calcule para ver montos y guardar la revisión del período.',
      'confirmarNomina',
      !input.puedeCalcular,
    );
  }
  return local(
    'Revisar trabajadores',
    'Revise el borrador y continúe con la revisión por trabajador.',
    'calcularPreliminar',
    !input.puedeCalcular,
  );
}

function resolverAccionPrincipalPeriodoConPendientes(
  input: ProcesoMensualEstadoOperativoInput,
  bloqueosCriticos: readonly ProcesoMensualPendienteVm[],
): ProcesoMensualAccionPrincipalVm {
  const bloqueoTrabajadores = bloqueosCriticos.find(bloqueoDestinoTrabajadores);
  if (bloqueoTrabajadores) {
    return local(
      'Revisar trabajadores',
      'Resuelve los bloqueos antes de confirmar la nómina mensual.',
      'revisarBloqueos',
    );
  }
  const bloqueoNomina = bloqueosCriticos.find(bloqueoDestinoNominaPeriodo);
  if (bloqueoNomina) {
    return local(
      'Revisar nómina',
      'Resuelve los bloqueos del período antes de confirmar la nómina mensual.',
      'revisarBloqueos',
    );
  }
  if (!input.parametrosOperativos && bloqueosCriticos.some(bloqueoDestinoParametros)) {
    return ruta('Revisar parámetros', 'Corrija los parámetros bloqueantes antes de avanzar.', '/parametros');
  }
  const bloqueoConRuta = bloqueosCriticos.find((bloqueo) => bloqueo.ruta?.trim());
  if (bloqueoConRuta?.ruta) {
    return ruta(
      bloqueoConRuta.accionLabel ?? bloqueoConRuta.titulo,
      bloqueoConRuta.descripcion,
      bloqueoConRuta.ruta,
    );
  }
  if (!input.baseGenerada && input.puedeGenerarBase) {
    return local(
      'Generar nómina',
      'Arma la nómina mensual con trabajadores, movimientos y asignaciones del período.',
      'generarBase',
      false,
    );
  }
  return local(
    'Revisar nómina',
    'Resuelve los bloqueos del período antes de confirmar la nómina mensual.',
    'revisarBloqueos',
  );
}

function local(
  label: string,
  descripcion: string,
  accionLocal: ProcesoMensualAccionLocal,
  disabled = false,
  disabledReason?: string,
): ProcesoMensualAccionPrincipalVm {
  return { label, descripcion, tipo: 'local', accionLocal, disabled, disabledReason };
}

function ruta(label: string, descripcion: string, ruta: string): ProcesoMensualAccionPrincipalVm {
  return { label, descripcion, tipo: 'ruta', ruta };
}

function info(codigo: string, titulo: string, descripcion: string): ProcesoMensualPendienteVm {
  if (codigo === 'LISTO_GUARDAR') {
    return {
      codigo: 'LISTO_GUARDAR_REVISION',
      titulo: 'Guardar revisión',
      descripcion: 'La versión revisada queda lista para registrar la revisión de remuneraciones.',
      severidad: 'info',
    };
  }
  return { codigo, titulo, descripcion, severidad: 'info' };
}
