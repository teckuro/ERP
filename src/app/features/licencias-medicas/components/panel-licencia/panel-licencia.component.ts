import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import { formatearFechaHora } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import {
  ETIQUETAS_TIPO_LICENCIA,
  LICENCIA_MEDICA_TIPOS,
  type LicenciaMedica,
  type LicenciaMedicaIngresoCorreo,
} from '../../models/licencia-medica.model';
import type { FormularioLicencia, NominaDelMes } from '../../models/licencia-vista.model';
import {
  efectoEnNomina,
  enDias,
  estadoLicencia,
  mesesLiquidados,
  SIN_PERSONA,
  TEXTOS_ESTADO_LICENCIA,
  vigencia,
} from '../../presenters/licencias-vista.presenter';
import {
  formularioDesdeLicencia,
  licenciaQueSeCruza,
  validarLicencia,
  validarParaGuardar,
  type ErroresLicencia,
} from '../../rules/licencia-formulario.rules';
import {
  calcularDiasLicenciaInclusive,
  etiquetaTipoLicenciaMedica,
} from '../../rules/licencia-medica-novedades.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Registrar, revisar o consultar una licencia. */
@Component({
  selector: 'app-panel-licencia',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    CalendarInputComponent,
    FormsModule,
    MessageBoxComponent,
    NgTemplateOutlet,
    PanelLateralComponent,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-licencia.component.css',
  ],
  templateUrl: './panel-licencia.component.html',
})
export class PanelLicenciaComponent {
  /** `null`: se registra una nueva. */
  readonly licencia = input<LicenciaMedica | null>(null);
  readonly correo = input<LicenciaMedicaIngresoCorreo | null>(null);
  readonly empleados = input<readonly EmpleadoListado[]>([]);
  /** Todas las de la empresa: para avisar folios repetidos y fechas que se cruzan. */
  readonly licencias = input<readonly LicenciaMedica[]>([]);
  readonly nominas = input<ReadonlyMap<string, NominaDelMes>>(new Map());
  readonly puedeEditar = input(false);
  /** Vincular crea movimientos: pide además permiso de Movimientos. */
  readonly puedeVincular = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly vincular = output<FormularioLicencia>();
  readonly guardar = output<FormularioLicencia>();
  readonly rechazar = output<string>();
  readonly desvincular = output<void>();
  readonly reabrir = output<void>();
  readonly informarSubsidio = output<number>();
  readonly cerrar = output<void>();

  readonly tipos = LICENCIA_MEDICA_TIPOS.map((id) => ({ id, nombre: ETIQUETAS_TIPO_LICENCIA[id] }));
  private readonly inicial = computed(() => formularioDesdeLicencia(this.licencia()));
  readonly formulario = linkedSignal(() => this.inicial());
  readonly conCambios = computed(
    () => JSON.stringify(this.formulario()) !== JSON.stringify(this.inicial()),
  );
  readonly errores = signal<ErroresLicencia>({});
  readonly confirmando = signal<'rechazar' | 'desvincular' | null>(null);
  readonly motivo = signal('');
  readonly errorMotivo = signal('');

  private readonly idLicencia = computed(() => this.licencia()?.idLicencia ?? null);
  readonly estado = computed(() => estadoLicencia(this.licencia()?.estado ?? ''));
  readonly editable = computed(() => this.puedeEditar() && this.estado() === 'revisar');
  readonly titulo = computed(() => {
    const licencia = this.licencia();
    if (!licencia) return 'Registrar licencia';
    return this.editable() ? 'Revisar licencia' : licencia.nombreTrabajador || SIN_PERSONA;
  });
  readonly subtitulo = computed(() => {
    if (this.licencia() && !this.editable()) return TEXTOS_ESTADO_LICENCIA[this.estado()];
    const correo = this.correo();
    if (correo) return `Llegó por correo el ${formatearFechaHora(correo.recibidoEn)}`;
    return this.licencia()?.origen === 'correo' ? 'Llegó por correo' : 'Ingreso manual';
  });
  readonly motivoRechazo = computed(() =>
    this.estado() === 'rechazada' ? (this.licencia()?.observacion ?? '') : '',
  );
  readonly editaSubsidio = computed(() => this.puedeEditar() && this.estado() === 'vinculada');
  readonly datos = computed(() => {
    const licencia = this.licencia();
    if (!licencia) return [];
    const { fechaInicio, fechaTermino, dias, montoSubsidio, observacion } = licencia;
    return [
      {
        nombre: 'Reposo',
        valor: vigencia(fechaInicio, fechaTermino),
        detalle: dias === null ? '' : enDias(dias),
      },
      { nombre: 'Tipo', valor: etiquetaTipoLicenciaMedica(licencia.tipo), detalle: '' },
      { nombre: 'Folio', valor: licencia.folio || '—', detalle: '' },
      // Si se puede anotar, ya se ve en su campo.
      ...(this.editaSubsidio()
        ? []
        : [
            {
              nombre: 'Subsidio',
              valor: montoSubsidio === null ? 'Sin informar' : formatearClp(montoSubsidio),
              detalle: '',
            },
          ]),
      ...(observacion && this.estado() !== 'rechazada'
        ? [{ nombre: 'Nota interna', valor: observacion, detalle: '' }]
        : []),
    ];
  });

  readonly opcionesPersona = computed((): SearchSelectOption<number>[] =>
    this.empleados().map((empleado) => ({
      value: empleado.id,
      label: empleado.nombre,
      description: empleado.rut,
    })),
  );
  private readonly persona = computed(
    () => this.empleados().find((e) => e.id === this.formulario().idPersona) ?? null,
  );
  readonly notaPersona = computed(() => {
    const persona = this.persona();
    return persona ? [persona.rut, persona.departamentoEmpresa].filter(Boolean).join(', ') : '';
  });
  readonly notaDias = computed(() => {
    const { desde, hasta } = this.formulario();
    const dias = calcularDiasLicenciaInclusive(desde, hasta);
    return dias ? `${enDias(dias)} de reposo` : '';
  });
  readonly notaSubsidio = computed(() => {
    const { subsidio } = this.formulario();
    return subsidio
      ? formatearClp(Number(subsidio))
      : 'Si aún no lo sabe, puede agregarlo después.';
  });
  readonly cruce = computed(() => {
    const otra = licenciaQueSeCruza(this.formulario(), this.licencias(), this.idLicencia());
    return otra ? vigencia(otra.fechaInicio, otra.fechaTermino) : '';
  });
  readonly efecto = computed(() => {
    const { desde, hasta } = this.formulario();
    return efectoEnNomina(desde, hasta, this.persona()?.nombre ?? null, this.nominas());
  });
  readonly liquidados = computed(() => {
    const licencia = this.licencia();
    return licencia && this.estado() === 'vinculada'
      ? mesesLiquidados(licencia, this.nominas()).join(' y ')
      : '';
  });
  /** Con las liquidaciones emitidas ya no: corresponde rectificar. */
  readonly puedeDesvincular = computed(
    () => this.puedeVincular() && this.estado() === 'vinculada' && !this.liquidados(),
  );
  readonly subsidioCambio = computed(() => {
    const { subsidio } = this.formulario();
    return (
      this.editaSubsidio() && subsidio !== '' && Number(subsidio) !== this.licencia()?.montoSubsidio
    );
  });

  constructor() {
    // Si falla, el mensaje queda en el panel: la ventana no debe taparlo.
    effect(() => {
      if (this.mensajeError()) this.confirmando.set(null);
    });
  }

  cambiar(cambio: Partial<FormularioLicencia>): void {
    this.formulario.update((actual) => ({ ...actual, ...cambio }));
    const pendientes = { ...this.errores() };
    for (const campo of Object.keys(cambio) as (keyof FormularioLicencia)[]) {
      delete pendientes[campo];
    }
    this.errores.set(pendientes);
  }

  cambiarSubsidio(texto: string): void {
    this.cambiar({ subsidio: texto.replace(/\D/g, '').replace(/^0+(?=\d)/, '') });
  }

  enviar(): void {
    if (this.guardando() || !this.editable() || !this.puedeVincular()) return;
    const errores = validarLicencia(this.formulario(), this.licencias(), this.idLicencia());
    this.errores.set(errores);
    if (Object.keys(errores).length > 0 || this.cruce()) return;
    this.vincular.emit(this.formulario());
  }

  guardarParaDespues(): void {
    if (this.guardando() || !this.editable()) return;
    const errores = validarParaGuardar(this.formulario(), this.licencias(), this.idLicencia());
    this.errores.set(errores);
    if (Object.keys(errores).length === 0) this.guardar.emit(this.formulario());
  }

  guardarSubsidio(): void {
    if (this.guardando() || !this.subsidioCambio()) return;
    this.informarSubsidio.emit(Number(this.formulario().subsidio));
  }

  preguntar(accion: 'rechazar' | 'desvincular'): void {
    this.motivo.set('');
    this.errorMotivo.set('');
    this.confirmando.set(accion);
  }

  confirmar(): void {
    if (this.guardando()) return;
    if (this.confirmando() === 'desvincular') {
      this.confirmando.set(null);
      this.desvincular.emit();
      return;
    }
    const motivo = this.motivo().trim();
    if (!motivo) {
      this.errorMotivo.set('Escriba el motivo.');
      return;
    }
    this.confirmando.set(null);
    this.rechazar.emit(motivo);
  }
}
