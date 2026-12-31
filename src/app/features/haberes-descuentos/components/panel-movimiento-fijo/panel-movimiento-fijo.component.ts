import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import {
  PERIODICIDADES_HD,
  TIPOS_VALOR_HD,
  type ConceptoListado,
  type ContratoResumenPersona,
  type HaberDescuentoTipoValor,
} from '../../models/haber-descuento-asignacion.model';
import type { FilaGridHaberDescuento } from '../../models/haber-descuento-asignacion-listado.vm';
import type { FormularioMovimientoFijo } from '../../models/movimiento-fijo.model';
import {
  formularioDesdeAsignacion,
  formularioNuevoMovimientoFijo,
  validarMovimientoFijo,
  type ErroresMovimientoFijo,
} from '../../rules/movimiento-fijo-formulario.rules';
import {
  debeMostrarCuotasRecurrente,
  esOperativa,
  etiquetaNaturalezaConcepto,
  etiquetaPeriodicidad,
  etiquetaTipoConceptoHd,
} from '../../utils/haber-descuento-asignacion-listado.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Registrar, editar o consultar un movimiento fijo de una persona. */
@Component({
  selector: 'app-panel-movimiento-fijo',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    CalendarInputComponent,
    FormsModule,
    PanelLateralComponent,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../../../finiquitos/components/panel-finiquitos.css',
  ],
  templateUrl: './panel-movimiento-fijo.component.html',
})
export class PanelMovimientoFijoComponent {
  /** `null`: se registra uno nuevo. */
  readonly movimiento = input<FilaGridHaberDescuento | null>(null);
  readonly persona = input('');
  readonly conceptos = input<readonly ConceptoListado[]>([]);
  readonly contratos = input<readonly ContratoResumenPersona[]>([]);
  /** Primer día del mes de trabajo: desde ahí parte uno nuevo. */
  readonly desdeInicial = input.required<string>();
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');
  readonly guardar = output<FormularioMovimientoFijo>();
  readonly cerrar = output<void>();

  readonly tiposValor = TIPOS_VALOR_HD;
  readonly periodicidades = PERIODICIDADES_HD;
  readonly etiquetaPeriodicidad = etiquetaPeriodicidad;
  readonly fecha = formatearFecha;

  private readonly inicial = computed(() => {
    const movimiento = this.movimiento();
    return movimiento
      ? formularioDesdeAsignacion(movimiento)
      : formularioNuevoMovimientoFijo(this.desdeInicial());
  });
  readonly formulario = linkedSignal(() => this.inicial());
  readonly intento = signal(false);

  readonly editable = computed(() => {
    const movimiento = this.movimiento();
    return this.puedeEditar() && (!movimiento || esOperativa(movimiento));
  });
  readonly conCambios = computed(
    () => this.editable() && JSON.stringify(this.formulario()) !== JSON.stringify(this.inicial()),
  );
  readonly titulo = computed(
    () => this.movimiento()?.nombreConcepto ?? 'Registrar movimiento fijo',
  );
  readonly errores = computed((): ErroresMovimientoFijo =>
    this.intento() ? validarMovimientoFijo(this.formulario()) : {},
  );
  readonly opcionesConcepto = computed((): SearchSelectOption<number>[] =>
    this.conceptos().map((concepto) => ({
      value: concepto.idConcepto,
      label: `${concepto.nombre} (${concepto.codigo})`,
      description: concepto.tipo ? etiquetaTipoConceptoHd(concepto.tipo) : undefined,
    })),
  );
  /** Lo que se sabe del concepto elegido, también si ya no se puede asignar. */
  private readonly concepto = computed(() => {
    const movimiento = this.movimiento();
    if (movimiento) {
      return {
        codigo: movimiento.codigoConcepto,
        nombre: movimiento.nombreConcepto,
        tipo: movimiento.tipoConcepto,
        naturaleza: movimiento.naturalezaConcepto,
        codigoLre: movimiento.codigoLre,
      };
    }
    const { idConcepto } = this.formulario();
    return this.conceptos().find((concepto) => concepto.idConcepto === idConcepto) ?? null;
  });
  readonly datosConcepto = computed(() => {
    const concepto = this.concepto();
    if (!concepto) return [];
    return [
      { nombre: 'Tipo', valor: etiquetaTipoConceptoHd(concepto.tipo) },
      { nombre: 'Naturaleza', valor: etiquetaNaturalezaConcepto(concepto.naturaleza) },
      { nombre: 'Código interno', valor: concepto.codigo },
      { nombre: 'Código del libro', valor: concepto.codigoLre || '—' },
    ];
  });
  readonly notaConcepto = computed(() =>
    this.datosConcepto()
      .filter(({ valor }) => valor !== '—')
      .map(({ nombre, valor }) => (nombre.startsWith('Código') ? `${nombre} ${valor}` : valor))
      .join(' · '),
  );
  readonly conceptoNoDisponible = computed(() => {
    const movimiento = this.movimiento();
    const conceptos = this.conceptos();
    return (
      !!movimiento &&
      conceptos.length > 0 &&
      !conceptos.some(({ idConcepto }) => idConcepto === movimiento.idConcepto)
    );
  });
  readonly enCuotas = computed(() => debeMostrarCuotasRecurrente(this.concepto()));
  readonly etiquetaValor = computed(() => {
    const { tipoValor } = this.formulario();
    if (tipoValor === 'FIJO') return 'Monto';
    return tipoValor === 'PORCENTAJE' ? 'Porcentaje' : `Cantidad en ${tipoValor}`;
  });
  readonly notaValor = computed(() => {
    const { tipoValor } = this.formulario();
    return tipoValor === 'UF' || tipoValor === 'UTM'
      ? `Se pasa a pesos con la ${tipoValor} de cada mes.`
      : '';
  });
  readonly contrato = computed(() => {
    const id = this.movimiento()?.idContrato;
    return this.contratos().find(({ idContrato }) => idContrato === id)?.etiqueta ?? '';
  });

  cambiar(cambios: Partial<FormularioMovimientoFijo>): void {
    this.formulario.update((actual) => ({ ...actual, ...cambios }));
  }

  cambiarTipoValor(tipoValor: HaberDescuentoTipoValor): void {
    this.cambiar({ tipoValor, valor: '' });
  }

  enviar(): void {
    if (this.guardando()) return;
    this.intento.set(true);
    if (!Object.keys(this.errores()).length) this.guardar.emit(this.formulario());
  }
}
