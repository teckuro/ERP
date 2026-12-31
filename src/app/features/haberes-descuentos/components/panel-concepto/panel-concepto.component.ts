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
import { FieldHelpTipComponent } from '../../../../shared/components/ui/forms/field-help-tip.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type {
  ConceptoVista,
  FormularioConcepto,
  GrupoConcepto,
} from '../../models/concepto-vista.model';
import type { CatalogoLreOpcion } from '../../models/haber-descuento-asignacion.model';
import {
  avisoClasificacion,
  ejemploConcepto,
  MONTO_EJEMPLO,
  NOMBRES_GRUPO,
} from '../../presenters/conceptos-vista.presenter';
import {
  clasificacionDelLibro,
  codigosParaGrupo,
  formularioDesdeConcepto,
  formularioNuevoConcepto,
  validarConcepto,
  type ErroresConcepto,
} from '../../rules/concepto-formulario.rules';
import { MARCAS_CONCEPTO, type MarcaConcepto } from '../tabla-conceptos/columnas-conceptos';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Crear, editar o consultar un concepto. */
@Component({
  selector: 'app-panel-concepto',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    CalendarInputComponent,
    FieldHelpTipComponent,
    FormsModule,
    MessageBoxComponent,
    PanelLateralComponent,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-concepto.component.css',
  ],
  templateUrl: './panel-concepto.component.html',
})
export class PanelConceptoComponent {
  /** `null`: se crea uno nuevo. */
  readonly concepto = input<ConceptoVista | null>(null);
  /** Todos: para avisar nombres repetidos. */
  readonly conceptos = input<readonly ConceptoVista[]>([]);
  readonly catalogo = input<readonly CatalogoLreOpcion[]>([]);
  readonly grupoInicial = input<GrupoConcepto>('haber');
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly guardar = output<FormularioConcepto>();
  readonly activar = output<boolean>();
  readonly cerrar = output<void>();

  readonly marcas = MARCAS_CONCEPTO;
  readonly montoEjemplo = formatearClp(MONTO_EJEMPLO);
  readonly grupos = (['haber', 'descuento'] as const).map((id) => ({
    id,
    nombre: NOMBRES_GRUPO[id],
  }));
  private readonly inicial = computed(() => {
    const concepto = this.concepto();
    return concepto
      ? formularioDesdeConcepto(concepto.concepto)
      : formularioNuevoConcepto(this.grupoInicial() === 'descuento' ? 'descuento' : 'haber');
  });
  readonly formulario = linkedSignal(() => this.inicial());
  readonly conCambios = computed(
    () => JSON.stringify(this.formulario()) !== JSON.stringify(this.inicial()),
  );
  readonly errores = signal<ErroresConcepto>({});
  readonly confirmando = signal(false);

  readonly editable = computed(() => this.puedeEditar() && !this.concepto()?.concepto.esSistema);
  /** Los automáticos solo cambian de nombre o de código: su cálculo no depende de esto. */
  readonly automatico = computed(() => this.concepto()?.concepto.calculoAutomatico ?? false);
  readonly editaMarcas = computed(() => this.formulario().grupo === 'haber' && !this.automatico());
  readonly titulo = computed(() => {
    const concepto = this.concepto();
    if (!concepto) return 'Nuevo concepto';
    return this.editable() ? 'Editar concepto' : concepto.nombre;
  });
  readonly subtitulo = computed(() => {
    const concepto = this.concepto();
    if (!concepto) return 'Queda disponible en Movimientos';
    const tipo = NOMBRES_GRUPO[concepto.grupo];
    return concepto.origen === 'Sistema' ? `${tipo} del sistema` : tipo;
  });
  readonly sePuedeActivar = computed(() => this.concepto()?.sePuedeActivar ?? false);
  readonly observacion = computed(() => this.concepto()?.concepto.observacionNormativaLre ?? '');
  readonly datos = computed(() => {
    const concepto = this.concepto();
    if (!concepto) return [];
    const codigo = [concepto.codigoLibro, concepto.nombreLibro].filter(Boolean).join(', ');
    return [
      { nombre: 'Estado', valor: concepto.estadoTexto },
      { nombre: 'Código del libro', valor: codigo || 'Sin código' },
      ...(concepto.grupo === 'haber'
        ? this.marcas.map(({ id, nombre }) => ({ nombre, valor: concepto[id] ? 'Sí' : 'No' }))
        : []),
      { nombre: 'Cómo se registra', valor: concepto.registro },
    ];
  });

  readonly opcionesCodigo = computed((): SearchSelectOption<number>[] =>
    codigosParaGrupo(this.catalogo(), this.formulario().grupo).map((codigo) => ({
      value: codigo.idCatalogoLre,
      label: `${codigo.codigoLre}, ${codigo.nombreLre}`,
    })),
  );
  private readonly codigo = computed(
    () => this.catalogo().find((c) => c.idCatalogoLre === this.formulario().idCatalogoLre) ?? null,
  );
  readonly aviso = computed(() =>
    this.editaMarcas() ? avisoClasificacion(this.formulario(), this.codigo()) : '',
  );
  readonly ejemplo = computed(() => ejemploConcepto(this.formulario(), this.codigo()?.codigoLre));
  readonly cambiaCalculo = computed(() => {
    const concepto = this.concepto();
    const formulario = this.formulario();
    return (
      !!concepto &&
      (concepto.imponible !== formulario.imponible ||
        concepto.tributable !== formulario.tributable ||
        concepto.segunDias !== formulario.segunDias)
    );
  });

  constructor() {
    // Si falla, el mensaje queda en el panel: la ventana no debe taparlo.
    effect(() => {
      if (this.mensajeError()) this.confirmando.set(false);
    });
  }

  cambiar(cambio: Partial<FormularioConcepto>): void {
    this.formulario.update((actual) => ({ ...actual, ...cambio }));
    const pendientes = { ...this.errores() };
    for (const campo of Object.keys(cambio) as (keyof FormularioConcepto)[]) {
      delete pendientes[campo];
    }
    this.errores.set(pendientes);
  }

  marcar(marca: MarcaConcepto, valor: boolean): void {
    this.cambiar({ [marca]: valor });
  }

  /** Cada tipo tiene sus códigos y sus marcas: solo se conserva el nombre. */
  elegirGrupo(grupo: GrupoConcepto): void {
    this.cambiar({ ...formularioNuevoConcepto(grupo), nombre: this.formulario().nombre });
  }

  /** En uno nuevo, el código ya dice si es imponible y tributable. En uno en uso, solo se avisa. */
  elegirCodigo(idCatalogoLre: number | null): void {
    const codigo = this.catalogo().find((c) => c.idCatalogoLre === idCatalogoLre);
    const delLibro =
      !this.concepto() && this.editaMarcas()
        ? clasificacionDelLibro(codigo?.codigoLre ?? null)
        : null;
    this.cambiar({ idCatalogoLre, ...delLibro });
  }

  enviar(): void {
    if (this.guardando() || !this.editable()) return;
    const errores = validarConcepto(
      this.formulario(),
      this.conceptos().map(({ concepto }) => concepto),
      this.concepto()?.concepto ?? null,
    );
    this.errores.set(errores);
    if (Object.keys(errores).length === 0) this.guardar.emit(this.formulario());
  }

  desactivar(): void {
    this.confirmando.set(false);
    this.activar.emit(false);
  }
}
