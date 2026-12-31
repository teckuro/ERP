import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  output,
  signal,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import {
  mensajeErrorAccion,
  mensajeErrorParaUsuario,
} from '../../../../core/errors/erp-supabase-user-message';
import { PlanEmpresaStore } from '../../../../core/plan-empresa/plan-empresa.store';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { HojaPlantillaComponent } from '../../components/hoja-plantilla/hoja-plantilla.component';
import { IndicePlantillasComponent } from '../../components/indice-plantillas/indice-plantillas.component';
import { MatrizCambiosComponent } from '../../components/matriz-cambios/matriz-cambios.component';
import { PegarContratoComponent } from '../../components/pegar-contrato/pegar-contrato.component';
import type {
  Clausula,
  PlantillasEmpresa,
  TipoPlantilla,
} from '../../models/plantilla-contrato.model';
import { filasCambios } from '../../presenters/cambios-plantilla.presenter';
import {
  DATOS_DE_EJEMPLO,
  NOMBRES_PLANTILLA,
  estadoRevision,
  filasClausula,
  notaRevision,
} from '../../presenters/plantillas-contrato.presenter';
import { plantillaDesdePegado } from '../../rules/pegar-contrato.rules';
import {
  MAXIMO_CLAUSULAS,
  agregarDebajo,
  claveNueva,
  marcasQueFaltan,
  moverClausula,
} from '../../rules/plantilla-contrato.rules';
import { cambiosPlantilla, deshacerCambio } from '../../rules/cambios-plantilla.rules';
import { PlantillasContratoService } from '../../services/plantillas-contrato.service';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Textos de los contratos de trabajo: cambiarlos, ordenarlos y anotar quién los revisó. */
@Component({
  selector: 'app-plantillas-contrato-container',
  imports: [
    IconoAccionComponent,
    AvisoBreveComponent,
    AvisoInfoComponent,
    FormsModule,
    HojaPlantillaComponent,
    IndicePlantillasComponent,
    MatrizCambiosComponent,
    PanelLateralComponent,
    PegarContratoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plantillas-contrato-container.html',
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './plantillas-contrato-container.css',
  ],
})
export class PlantillasContratoContainer implements OnInit {
  private readonly servicio = inject(PlantillasContratoService);
  private readonly cambiosSinGuardar = inject(CambiosSinGuardarService);
  private readonly plan = inject(PlanEmpresaStore);
  /** Sin plantillas propias en el plan, el texto base se lee y se marca como revisado (PLAN-01). */
  readonly puedeCambiarTexto = computed(() => this.plan.incluye('plantillas'));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Hay textos sin guardar: la pantalla pregunta antes de cambiar de pestaña. */
  readonly sinGuardar = output<boolean>();

  private readonly datos = signal<PlantillasEmpresa | null>(null);
  readonly errorCarga = signal('');
  readonly tipo = signal<TipoPlantilla>('INDEFINIDO');
  /** Lo que se está cambiando; `null`: igual a lo guardado. */
  private readonly borrador = signal<readonly Clausula[] | null>(null);
  /** Clave de la cláusula abierta. */
  readonly editando = signal('');
  readonly intentado = signal(false);
  /** Abierto para escribir quién la revisó. */
  readonly revisando = signal(false);
  readonly revisor = signal('');
  readonly errorRevisor = signal('');
  /** Abierto para pegar un contrato que la empresa ya usa. */
  readonly pegando = signal(false);
  /** Muestra valores inventados en vez del nombre de cada dato. */
  readonly conEjemplo = signal(false);
  readonly guardando = signal(false);
  /** Queda a la vista, sobre los botones de guardar. */
  readonly error = signal('');
  readonly avisoBreve = signal('');
  /** La última cláusula que se quitó, para poder deshacerlo. */
  readonly quitada = signal<{ titulo: string; antes: readonly Clausula[] } | null>(null);
  /** Abierta la matriz de lo que cambió. */
  readonly viendoCambios = signal(false);

  readonly tipos = computed(() =>
    (this.datos()?.plantillas ?? []).map((plantilla) => ({
      id: plantilla.tipo,
      nombre: NOMBRES_PLANTILLA[plantilla.tipo],
      estado: estadoRevision(plantilla),
      revisada: plantilla.revisadaEl !== null,
    })),
  );
  readonly exigirRevision = computed(() => this.datos()?.exigirRevision ?? false);
  readonly plantilla = computed(() =>
    this.datos()?.plantillas.find(({ tipo }) => tipo === this.tipo()),
  );
  readonly nombre = computed(() => NOMBRES_PLANTILLA[this.tipo()]);
  readonly nota = computed(() => {
    const plantilla = this.plantilla();
    return plantilla ? notaRevision(plantilla) : '';
  });
  readonly revisada = computed(() => !!this.plantilla()?.revisadaEl);
  private readonly clausulas = computed(() => this.borrador() ?? this.plantilla()?.clausulas ?? []);
  readonly marcas = computed(() => this.plantilla()?.marcas ?? []);
  readonly filas = computed(() =>
    filasClausula(this.clausulas(), this.marcas(), this.conEjemplo() ? DATOS_DE_EJEMPLO : null),
  );
  readonly modificada = computed(
    () =>
      this.borrador() !== null &&
      JSON.stringify(this.borrador()) !== JSON.stringify(this.plantilla()?.clausulas),
  );
  readonly cambios = computed(() =>
    filasCambios(cambiosPlantilla(this.plantilla()?.clausulas ?? [], this.clausulas())),
  );
  readonly faltan = computed(() =>
    marcasQueFaltan(this.clausulas(), this.plantilla()?.exigidas ?? []).map(({ marca }) => marca),
  );
  readonly llena = computed(() => this.clausulas().length >= MAXIMO_CLAUSULAS);

  constructor() {
    this.cambiosSinGuardar.registrar(() => this.modificada());
    effect(() => this.sinGuardar.emit(this.modificada()));
  }

  ngOnInit(): Promise<void> {
    return this.cargar();
  }

  async cargar(): Promise<void> {
    this.errorCarga.set('');
    try {
      this.datos.set(await this.servicio.listar());
    } catch (error: unknown) {
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar las plantillas de contrato'));
    }
  }

  elegirTipo(tipo: TipoPlantilla): void {
    if (tipo === this.tipo() || this.guardando()) return;
    this.cambiosSinGuardar.antesDePerder(this.modificada(), () => {
      this.descartar();
      this.error.set('');
      this.tipo.set(tipo);
    });
  }

  mover(clave: string, paso: -1 | 1): void {
    this.cambiar(moverClausula(this.clausulas(), clave, paso));
    // En el borde ese botón se deshabilita: el foco pasa al otro.
    const botones = [paso, -paso].map((lado) => `[data-mover="${clave}:${lado}"]:enabled`);
    this.mostrar(clave, 'nearest', ...botones);
  }

  escribir(clave: string, cambio: Partial<Clausula>): void {
    this.cambiar(
      this.clausulas().map((clausula) =>
        clausula.clave === clave ? { ...clausula, ...cambio } : clausula,
      ),
    );
  }

  /** Debajo de otra, o al final. La pantalla llega a su título. */
  agregar(debajoDe = ''): void {
    const clausulas = this.clausulas();
    const clave = claveNueva(clausulas);
    const nueva: Clausula = { clave, titulo: '', texto: '', cuando: 'opcional' };
    this.intentado.set(false);
    this.cambiar(agregarDebajo(clausulas, nueva, debajoDe));
    this.editando.set(clave);
    this.mostrar(clave, 'start', `[data-clausula="${clave}"] input`);
  }

  alternarEditor(clave: string): void {
    if (this.editando() === clave) {
      this.cerrarEditor(clave);
      return;
    }
    this.editando.set(clave);
    this.mostrar(clave, 'nearest', '#clausula-texto');
  }

  /** Reemplaza el borrador; lo guardado no cambia hasta «Guardar plantilla». */
  usarPegado(pegadas: readonly Pick<Clausula, 'titulo' | 'texto'>[]): void {
    const nuevas = plantillaDesdePegado(pegadas, this.plantilla()?.clausulas ?? []);
    if (nuevas.length > MAXIMO_CLAUSULAS) {
      this.error.set(
        `Quedaría con ${nuevas.length} cláusulas y el máximo es ${MAXIMO_CLAUSULAS}. Una algunas y vuelva a pegarlo.`,
      );
      return;
    }
    this.editando.set('');
    this.pegando.set(false);
    this.cambiar(nuevas);
    this.avisoBreve.set(
      pegadas.length === 1 ? 'Se agregó 1 cláusula' : `Se separaron ${pegadas.length} cláusulas`,
    );
    this.enfocar('.lienzo');
  }

  cancelarPegado(): void {
    this.error.set('');
    this.pegando.set(false);
    this.enfocar('[data-testid="plantilla-pegar"]');
  }

  irAClausula(clave: string): void {
    if (clave) this.mostrar(clave, 'start', `[data-editar="${clave}"]`);
  }

  quitar(clave: string): void {
    const antes = this.clausulas();
    const lugar = antes.findIndex((clausula) => clausula.clave === clave);
    if (lugar < 0) return;
    const { titulo, texto } = antes[lugar];
    const quedan = antes.filter((clausula) => clausula.clave !== clave);
    if (this.editando() === clave) this.editando.set('');
    this.cambiar(quedan);
    if (titulo || texto) this.quitada.set({ titulo: titulo || 'Cláusula nueva', antes });
    const vecina = quedan[Math.min(lugar, quedan.length - 1)]?.clave;
    if (vecina) this.mostrar(vecina, 'nearest', `[data-editar="${vecina}"]`);
  }

  /** Vuelve justo antes de quitarla, con lo que tenía escrito. */
  deshacerQuitar(): void {
    const antes = this.quitada()?.antes;
    if (!antes) return;
    const quedan = new Set(this.clausulas().map(({ clave }) => clave));
    this.cambiar(antes);
    const vuelve = antes.find(({ clave }) => !quedan.has(clave))?.clave;
    if (vuelve) this.mostrar(vuelve, 'nearest', `[data-editar="${vuelve}"]`);
  }

  /** Desde la matriz: deja una cláusula como está guardada, sin tocar las demás. */
  dejarComoEstaba(clave: string): void {
    const guardadas = this.plantilla()?.clausulas ?? [];
    if (!guardadas.some((una) => una.clave === clave)) {
      // Era nueva: se puede recuperar con «Deshacer».
      this.quitar(clave);
    } else {
      if (this.editando() === clave) this.editando.set('');
      this.cambiar(deshacerCambio(guardadas, this.clausulas(), clave));
      this.mostrar(clave, 'nearest');
    }
    if (this.cambios().length) this.enfocar('[data-deshacer]');
    else this.viendoCambios.set(false);
  }

  /** Una cláusula nueva que quedó en blanco no se agrega. */
  cerrarEditor(clave: string): void {
    const clausula = this.clausulas().find((una) => una.clave === clave);
    const guardada = this.plantilla()?.clausulas.some((una) => una.clave === clave);
    if (!guardada && !clausula?.titulo.trim() && !clausula?.texto.trim()) {
      this.quitar(clave);
      return;
    }
    this.editando.set('');
    this.mostrar(clave, 'nearest', `[data-editar="${clave}"]`);
  }

  descartar(): void {
    this.borrador.set(null);
    this.editando.set('');
    this.intentado.set(false);
    this.quitada.set(null);
    this.viendoCambios.set(false);
    this.pegando.set(false);
    this.cerrarRevision();
  }

  descartarCambios(): void {
    this.error.set('');
    this.descartar();
  }

  async guardar(): Promise<void> {
    const plantilla = this.plantilla();
    if (!plantilla || !this.modificada()) return;
    this.viendoCambios.set(false);
    this.intentado.set(true);
    const mala = this.filas().find(({ problema }) => problema);
    if (mala) {
      const { clave } = mala.clausula;
      this.editando.set(clave);
      this.error.set(`Revise «${mala.titulo}» para guardar.`);
      this.mostrar(clave, 'nearest', `#clausula-${mala.campoProblema}`);
      return;
    }
    const faltan = this.faltan();
    if (faltan.length) {
      this.error.set(`Para guardar falta poner: ${faltan.join(', ')}.`);
      return;
    }
    await this.ejecutar('Plantilla guardada', 'guardar la plantilla', () =>
      this.servicio.guardar(plantilla, this.clausulas()),
    );
  }

  abrirRevision(): void {
    this.error.set('');
    this.revisando.set(true);
    this.enfocar('#plantilla-revisor');
  }

  cerrarRevision(): void {
    this.revisando.set(false);
    this.revisor.set('');
    this.errorRevisor.set('');
  }

  async guardarRevision(): Promise<void> {
    const plantilla = this.plantilla();
    if (!plantilla) return;
    if (!this.revisor().trim()) {
      this.errorRevisor.set('Escriba el nombre de quien la revisó.');
      this.enfocar('#plantilla-revisor');
      return;
    }
    await this.ejecutar('Revisión anotada', 'guardar la revisión', () =>
      this.servicio.marcarRevisada(plantilla, this.revisor()),
    );
  }

  /** Es un ajuste aparte del texto: se guarda al marcarlo y no toca lo que se está escribiendo. */
  async cambiarExigencia(evento: Event): Promise<void> {
    const casilla = evento.target as HTMLInputElement;
    const exigir = casilla.checked;
    const listo = await this.ejecutar(
      exigir
        ? 'Desde ahora un contrato no se emite con una plantilla sin revisar'
        : 'Desde ahora una plantilla sin revisar solo se avisa',
      'cambiar la exigencia de revisión',
      () => this.servicio.exigirRevision(exigir),
      true,
    );
    if (!listo) casilla.checked = this.exigirRevision();
  }

  private cambiar(clausulas: readonly Clausula[]): void {
    if (this.guardando()) return;
    this.error.set('');
    this.quitada.set(null);
    this.cerrarRevision();
    this.borrador.set(clausulas);
  }

  /** Si falla, queda lo escrito y el motivo. */
  private async ejecutar(
    exito: string,
    accion: string,
    tarea: () => Promise<void>,
    conservar = false,
  ): Promise<boolean> {
    if (this.guardando()) return false;
    this.guardando.set(true);
    this.error.set('');
    try {
      await tarea();
      if (!conservar) this.descartar();
      this.avisoBreve.set(exito);
      await this.cargar();
      return true;
    } catch (error: unknown) {
      this.error.set(mensajeErrorAccion(error, accion));
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  /** Lleva la pantalla a una cláusula y el foco al primer elemento que exista. */
  private mostrar(clave: string, block: ScrollLogicalPosition, ...foco: string[]): void {
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        const elemento = foco
          .map((selector) => host.querySelector<HTMLElement>(selector))
          .find((encontrado) => encontrado !== null);
        // Se desplaza la cláusula entera: el foco solo alcanza a mostrar el borde del campo.
        elemento?.focus({ preventScroll: true });
        host.querySelector(`[data-clausula="${clave}"]`)?.scrollIntoView?.({ block });
      },
      { injector: this.injector },
    );
  }

  private enfocar(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
