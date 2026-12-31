import { Injectable, inject } from '@angular/core';

import type { BorradorValidacionIssue } from '../utils/empleado-alta-modal.presenter';
import {
  buildFieldItemsFromBorradorIssues,
  buildFieldItemsFromRules,
  buildModalSectionsBitacora,
  buildNextStepBlockingModalContent,
  etiquetasCampoPendienteDesdeFieldItems,
  ETIQUETA_ACCION_REVISAR_PRIMER_PENDIENTE,
} from '../utils/empleado-alta-modal.presenter';
import type {
  AccionCoherenciaAlta,
  InconsistenciaCoherenciaAlta,
} from '../rules/empleado-alta-coherencia.rules';
import type {
  AccionModalAccionAvanzada,
  ModalAccionAvanzada,
  ReglaValidacionEvaluada,
} from '../models/empleado-alta-avanzada.vm';
import { EmpleadoAltaAvanzadaPresentacionFacade } from './empleado-alta-avanzada-presentacion.facade';

/** Delegación de navegación, formulario y foco desde `FormEmpleadoComponent`. */
export interface DelegadoModalAltaEmpleado {
  pasoWizardActivo(): number;
  buscarPrimerPasoAsistenteConBloqueos(): number | null;
  etiquetaCortaPasoAsistente(indicePaso: number): string;
  esModoHonorarios(): boolean;
  cerrarModalYEnfocarPrimerPendiente(
    modal: ModalAccionAvanzada | null,
    pasoFallback: number,
  ): void;
  avanzarPasoSiguienteAsistente(): void;
  enviarModoAvanzado(): Promise<void>;
  guardarYCerrar(): Promise<void>;
  seleccionarPasoAsistente(indicePaso: number): void;
  sincronizarPestanasCompletadasDesdeValidez(): void;
  marcarTodasPestanasValidasComoCompletadas(): void;
  obtenerPendientesValidacionFinalizacion(): readonly ReglaValidacionEvaluada[];
  aplicarAccionCoherencia(
    accion: AccionCoherenciaAlta | undefined,
    valor: boolean | number | undefined,
  ): void;
  confirmarCambioHonorariosDesdeModal(): void;
  cancelarCambioModoHonorarios(): void;
  irAListadoEmpleados(): void;
  pasoSugeridoError(mensaje: string): string | null;
  mensajeErrorNormalizado(mensaje: string): string;
  accionRecomendadaError(mensaje: string): string;
}

@Injectable()
export class EmpleadoAltaModalOrquestador {
  private readonly presentacion = inject(EmpleadoAltaAvanzadaPresentacionFacade);

  abrirModalAccionAvanzada(modal: ModalAccionAvanzada): void {
    this.presentacion.mensajeError.set(null);
    this.presentacion.rutModalRutDuplicado.set(null);
    this.presentacion.mensajeExito.set(null);
    this.presentacion.modalAccionAvanzada.set(modal);
  }

  abrirModalEsperaCatalogosBorrador(): void {
    this.abrirModalAccionAvanzada({
      kind: 'draft-catalog-wait',
      variant: 'warning',
      title: 'El formulario todavía se está cargando',
      message: 'Intente guardar el borrador en unos segundos.',
      primaryLabel: 'Aceptar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      primaryAction: 'dismiss',
    });
  }

  abrirModalExitoBasico(idEmpleado: number): void {
    this.presentacion.flujoExito.set('basico');
    this.presentacion.idEmpleadoCreado.set(idEmpleado);
    this.abrirModalAccionAvanzada({
      kind: 'basic-success',
      variant: 'success',
      eyebrow: 'Registro actualizado',
      title: 'Empleado registrado correctamente',
      message:
        'La ficha quedó en estado «En proceso». Puede completar contrato, previsión y banco desde la ficha del empleado.',
      sections: buildModalSectionsBitacora({
        pendientePrincipal:
          'La creación básica quedó registrada con los datos personales y de contacto ingresados.',
        detailItems: [`Ficha N° ${idEmpleado}`],
        porQueImporta:
          'El alta parcial queda trazable. Hasta completar contrato y previsión, la ficha no está lista para liquidar.',
        accionRecomendada:
          'Ir al listado para continuar con otras fichas o abrir la ficha del empleado para completar datos laborales.',
        pendienteTone: 'success',
      }),
      primaryLabel: 'Ir al listado',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      primaryAction: 'go-to-list',
    });
  }

  abrirModalErrorBasico(delegado: DelegadoModalAltaEmpleado, mensaje: string): void {
    const pasoSugerido = delegado.pasoSugeridoError(mensaje);
    this.abrirModalAccionAvanzada({
      kind: 'basic-error',
      variant: 'danger',
      eyebrow: 'Error de guardado',
      title: 'No fue posible registrar la ficha',
      message:
        'El registro no se completó. Revise el detalle y vuelva a intentarlo.',
      sections: buildModalSectionsBitacora({
        pendientePrincipal: delegado.mensajeErrorNormalizado(mensaje),
        detailItems: pasoSugerido ? [`Revisar: ${pasoSugerido}`] : undefined,
        porQueImporta:
          'Sin corregir el problema no se puede dejar la ficha registrada en el sistema.',
        accionRecomendada: delegado.accionRecomendadaError(mensaje),
      }),
      primaryLabel: 'Cerrar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      primaryAction: 'dismiss',
    });
  }

  abrirModalRutDuplicadoBasico(rut: string): void {
    this.abrirModalAccionAvanzada({
      kind: 'basic-duplicate-rut',
      variant: 'danger',
      eyebrow: 'Revisión administrativa',
      title: 'Ficha ya registrada',
      message: `Ya existe un empleado registrado con el RUT ${rut}.`,
      sections: buildModalSectionsBitacora({
        pendientePrincipal:
          'No se puede crear una nueva ficha con un RUT ya registrado en el sistema.',
        detailItems: [`RUT ${rut}`],
        porQueImporta:
          'Evita duplicar la identificación del trabajador y mantiene coherencia en nómina y remuneraciones.',
        accionRecomendada:
          'Revisar el listado de empleados o editar la ficha existente antes de intentar de nuevo.',
      }),
      primaryLabel: 'Cerrar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      primaryAction: 'dismiss',
    });
  }

  abrirModalEsperaCatalogosBasico(): void {
    this.abrirModalAccionAvanzada({
      kind: 'basic-catalog-wait',
      variant: 'warning',
      eyebrow: 'Revisión administrativa',
      title: 'Formulario en preparación',
      message:
        'Los catálogos y datos base aún se están cargando. Espere unos segundos e intente guardar de nuevo.',
      sections: buildModalSectionsBitacora({
        pendientePrincipal:
          'Esperar a que termine la carga de catálogos antes de registrar la ficha.',
        porQueImporta:
          'Sin catálogos no se puede validar ni guardar datos personales de forma trazable.',
        accionRecomendada:
          'Reintentar el guardado cuando el formulario muestre los datos listos.',
        pendienteTone: 'info',
      }),
      primaryLabel: 'Cerrar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      primaryAction: 'dismiss',
    });
  }

  abrirModalDecisionCoherencia(
    inconsistencia: InconsistenciaCoherenciaAlta,
    contexto: 'next' | 'finish',
  ): void {
    this.presentacion.decisionCoherenciaPendiente.set({
      issue: inconsistencia,
      context: contexto,
    });
    this.abrirModalAccionAvanzada({
      kind: 'coherence-decision',
      variant: 'warning',
      title: inconsistencia.title,
      message: inconsistencia.detail,
      primaryLabel:
        inconsistencia.recommendedActionLabel ?? 'Aplicar corrección sugerida',
      secondaryLabel:
        contexto === 'finish' ? 'Dejar en revisión y finalizar' : 'Dejar en revisión y continuar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      targetStep: inconsistencia.stepIndex,
      primaryAction: 'apply-coherence-suggestion',
      secondaryAction: 'keep-coherence-review',
    });
  }

  abrirModalRevisionPasoSiguiente(
    delegado: DelegadoModalAltaEmpleado,
    indicePaso: number,
    pendientes: readonly ReglaValidacionEvaluada[],
  ): void {
    const bloqueantes = pendientes.filter(
      (item) => item.blocking && item.severity === 'error',
    );
    const etiqueta = delegado.etiquetaCortaPasoAsistente(indicePaso);
    const hayBloqueantes = bloqueantes.length > 0;
    const soloNormativa =
      !hayBloqueantes &&
      pendientes.length > 0 &&
      pendientes.every((item) => item.id.startsWith('aplicabilidad.'));
    const origenCampos = hayBloqueantes ? bloqueantes : pendientes;
    const fieldItems = buildFieldItemsFromRules(origenCampos, {
      shortStepLabelFor: (wizardStep) =>
        delegado.etiquetaCortaPasoAsistente(wizardStep),
    });

    if (hayBloqueantes) {
      const contenido = buildNextStepBlockingModalContent(etiqueta, fieldItems);
      this.abrirModalAccionAvanzada({
        kind: 'next-step-review',
        variant: 'warning',
        title: contenido.title,
        message: contenido.message,
        sections: contenido.sections,
        primaryLabel: ETIQUETA_ACCION_REVISAR_PRIMER_PENDIENTE,
        secondaryLabel: 'Continuar con pendiente',
        blockingItems: [],
        warningItems: [],
        infoItems: [],
        fieldItems,
        targetStep: fieldItems[0]?.wizardStep ?? indicePaso,
        primaryAction: 'focus-current-step',
        secondaryAction: 'continue-next',
      });
      return;
    }

    this.abrirModalAccionAvanzada({
      kind: 'next-step-review',
      variant: 'info',
      title: soloNormativa ? 'Hay una revisión legal en este paso' : 'Hay datos por revisar en este paso',
      message: `Puede continuar: «${etiqueta}» queda en los pendientes del alta.`,
      sections: [
        { items: [...etiquetasCampoPendienteDesdeFieldItems(fieldItems)], tone: 'neutral' },
      ],
      primaryLabel: 'Continuar',
      secondaryLabel: 'Corregir ahora',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      fieldItems,
      targetStep: fieldItems[0]?.wizardStep ?? indicePaso,
      primaryAction: 'continue-next',
      secondaryAction: 'focus-current-step',
    });
  }

  abrirModalBorradorInvalido(issues: readonly BorradorValidacionIssue[]): void {
    const fieldItems = buildFieldItemsFromBorradorIssues(issues);
    const primero = fieldItems[0];

    this.abrirModalAccionAvanzada({
      kind: 'draft-invalid',
      variant: 'warning',
      title: 'No se puede guardar el borrador',
      message: 'Para guardarlo faltan estos datos:',
      sections: [{ items: fieldItems.map((item) => item.detail), tone: 'neutral' }],
      primaryLabel: ETIQUETA_ACCION_REVISAR_PRIMER_PENDIENTE,
      secondaryLabel: 'Cerrar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      fieldItems,
      targetStep: primero?.wizardStep ?? 0,
      primaryAction: 'focus-draft-minimum',
      secondaryAction: 'dismiss',
    });
  }

  /** Con lo mínimo escrito se guarda en «En alta»; si no alcanza, se dice qué falta y se puede salir igual. */
  abrirModalCerrarAlta(nombre: string, issues: readonly BorradorValidacionIssue[]): void {
    const title = nombre ? `¿Cerrar el alta de ${nombre}?` : '¿Cerrar el alta?';
    if (issues.length === 0) {
      this.abrirModalAccionAvanzada({
        kind: 'close-confirm',
        variant: 'info',
        title,
        message: 'Lo que lleva escrito queda guardado en «En alta» y puede continuarlo después.',
        primaryLabel: 'Guardar y cerrar',
        secondaryLabel: 'Seguir editando',
        blockingItems: [],
        warningItems: [],
        infoItems: [],
        primaryAction: 'save-and-close',
        secondaryAction: 'dismiss',
      });
      return;
    }

    const fieldItems = buildFieldItemsFromBorradorIssues(issues);
    this.abrirModalAccionAvanzada({
      kind: 'close-confirm',
      variant: 'warning',
      title,
      message: 'Lo que lleva escrito se perderá. Para guardarlo en «En alta» faltan estos datos:',
      sections: [{ items: fieldItems.map((item) => item.detail), tone: 'neutral' }],
      primaryLabel: 'Seguir editando',
      secondaryLabel: 'Cerrar sin guardar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      fieldItems,
      primaryAction: 'dismiss',
      secondaryAction: 'go-to-list',
      disableClose: true,
    });
  }

  abrirModalFinalizarInvalido(
    delegado: DelegadoModalAltaEmpleado,
    primerPasoConError: number,
  ): void {
    const pendientes = delegado.obtenerPendientesValidacionFinalizacion();
    const bloqueantes = pendientes.filter(
      (item) => item.blocking && item.severity === 'error',
    );
    const fieldItems = buildFieldItemsFromRules(bloqueantes, {
      shortStepLabelFor: (wizardStep) =>
        delegado.etiquetaCortaPasoAsistente(wizardStep),
    });
    const pasoDestino = fieldItems[0]?.wizardStep ?? primerPasoConError;

    this.abrirModalAccionAvanzada({
      kind: 'finish-invalid',
      variant: 'error',
      title: 'La ficha no está lista para finalizar',
      message:
        fieldItems.length === 1
          ? 'Falta un dato obligatorio en este paso:'
          : `Faltan ${fieldItems.length} datos obligatorios en estos pasos:`,
      sections: [
        {
          items: [
            ...new Set(
              fieldItems.map((item) => delegado.etiquetaCortaPasoAsistente(item.wizardStep)),
            ),
          ],
          tone: 'neutral',
        },
      ],
      primaryLabel: ETIQUETA_ACCION_REVISAR_PRIMER_PENDIENTE,
      secondaryLabel: 'Cerrar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      fieldItems,
      targetStep: pasoDestino,
      primaryAction: 'focus-first-blocking',
      secondaryAction: 'dismiss',
    });
  }

  abrirModalConfirmarFinalizar(delegado: DelegadoModalAltaEmpleado): void {
    const honorarios = delegado.esModoHonorarios();
    this.abrirModalAccionAvanzada({
      kind: 'finish-confirm',
      variant: 'info',
      title: honorarios ? 'Finalizar boleta de honorarios' : 'Finalizar alta del trabajador',
      message: honorarios
        ? 'La ficha queda activa. No entra a las nóminas de trabajadores con contrato.'
        : 'La ficha queda activa y el trabajador entra en las próximas nóminas.',
      primaryLabel: honorarios ? 'Finalizar honorarios' : 'Finalizar alta',
      secondaryLabel: 'Cancelar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      primaryAction: 'execute-finish',
      secondaryAction: 'dismiss',
    });
  }

  abrirModalConfirmarHonorarios(): void {
    this.abrirModalAccionAvanzada({
      kind: 'honorarios-confirm',
      variant: 'warning',
      title: 'Cambiar a boleta de honorarios',
      message:
        'Se borran los datos de jornada, gratificación, previsión, salud y APVI: no corresponden a una boleta de honorarios.',
      primaryLabel: 'Confirmar cambio',
      secondaryLabel: 'Cancelar',
      blockingItems: [],
      warningItems: [],
      infoItems: [],
      primaryAction: 'confirm-honorarios',
      secondaryAction: 'cancel-honorarios',
      disableClose: true,
    });
  }

  manejarAccion(
    delegado: DelegadoModalAltaEmpleado,
    accion: AccionModalAccionAvanzada,
  ): void {
    const modal = this.presentacion.modalAccionAvanzada();

    switch (accion) {
      case 'apply-coherence-suggestion':
        this.aplicarSugerenciaCoherenciaPendiente(delegado);
        break;
      case 'keep-coherence-review':
        this.mantenerRevisionCoherenciaPendiente(delegado);
        break;
      case 'continue-next':
        this.presentacion.modalAccionAvanzada.set(null);
        delegado.avanzarPasoSiguienteAsistente();
        break;
      case 'focus-current-step':
        delegado.cerrarModalYEnfocarPrimerPendiente(modal, delegado.pasoWizardActivo());
        break;
      case 'focus-draft-minimum':
        delegado.cerrarModalYEnfocarPrimerPendiente(modal, 0);
        break;
      case 'focus-first-blocking':
        delegado.cerrarModalYEnfocarPrimerPendiente(
          modal,
          modal?.targetStep ??
            delegado.buscarPrimerPasoAsistenteConBloqueos() ??
            0,
        );
        break;
      case 'save-and-close':
        this.presentacion.modalAccionAvanzada.set(null);
        void delegado.guardarYCerrar();
        break;
      case 'execute-finish':
        this.presentacion.modalAccionAvanzada.set(null);
        void delegado.enviarModoAvanzado();
        break;
      case 'confirm-honorarios':
        delegado.confirmarCambioHonorariosDesdeModal();
        this.presentacion.modalAccionAvanzada.set(null);
        break;
      case 'cancel-honorarios':
        this.presentacion.modalAccionAvanzada.set(null);
        delegado.cancelarCambioModoHonorarios();
        break;
      case 'go-to-list':
        this.presentacion.modalAccionAvanzada.set(null);
        delegado.irAListadoEmpleados();
        break;
      case 'dismiss':
      default:
        this.presentacion.modalAccionAvanzada.set(null);
        break;
    }
  }

  private aplicarSugerenciaCoherenciaPendiente(
    delegado: DelegadoModalAltaEmpleado,
  ): void {
    const pendiente = this.presentacion.decisionCoherenciaPendiente();
    if (!pendiente) {
      this.presentacion.modalAccionAvanzada.set(null);
      return;
    }

    delegado.aplicarAccionCoherencia(
      pendiente.issue.action,
      pendiente.issue.actionValue,
    );
    this.presentacion.decisionCoherenciaPendiente.set(null);
    this.presentacion.modalAccionAvanzada.set(null);
    this.presentacion.idsInconsistenciasCoherenciaReconocidas.update((prev) => {
      const next = new Set(prev);
      next.delete(pendiente.issue.id);
      return next;
    });
    delegado.sincronizarPestanasCompletadasDesdeValidez();
    delegado.seleccionarPasoAsistente(pendiente.issue.stepIndex);
  }

  private mantenerRevisionCoherenciaPendiente(
    delegado: DelegadoModalAltaEmpleado,
  ): void {
    const pendiente = this.presentacion.decisionCoherenciaPendiente();
    if (!pendiente) {
      this.presentacion.modalAccionAvanzada.set(null);
      return;
    }

    this.presentacion.idsInconsistenciasCoherenciaReconocidas.update(
      (prev) => new Set([...prev, pendiente.issue.id]),
    );
    this.presentacion.decisionCoherenciaPendiente.set(null);
    this.presentacion.modalAccionAvanzada.set(null);
    delegado.sincronizarPestanasCompletadasDesdeValidez();

    if (pendiente.context === 'finish') {
      delegado.marcarTodasPestanasValidasComoCompletadas();
      this.abrirModalConfirmarFinalizar(delegado);
      return;
    }

    delegado.avanzarPasoSiguienteAsistente();
  }
}
