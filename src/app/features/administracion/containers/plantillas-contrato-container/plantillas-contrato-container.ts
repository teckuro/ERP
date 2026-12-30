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
import { LucideAngularModule } from 'lucide-angular';
import { ArrowDown, ArrowUp, Pencil } from 'lucide-angular/src/icons';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import {
  mensajeErrorAccion,
  mensajeErrorParaUsuario,
} from '../../../../core/errors/erp-supabase-user-message';
import {
  AccionesFilaComponent,
  EstadoFilaComponent,
} from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { EditorClausulaComponent } from '../../components/editor-clausula/editor-clausula.component';
import type {
  Clausula,
  PlantillasEmpresa,
  TipoPlantilla,
} from '../../models/plantilla-contrato.model';
import {
  NOMBRES_PLANTILLA,
  NOTA_CUANDO,
  estadoRevision,
  notaRevision,
} from '../../presenters/plantillas-contrato.presenter';
import {
  MAXIMO_CLAUSULAS,
  claveNueva,
  moverClausula,
  problemaClausula,
  trozosClausula,
} from '../../rules/plantilla-contrato.rules';
import { PlantillasContratoService } from '../../services/plantillas-contrato.service';

/** Textos de los contratos de trabajo: cambiarlos, ordenarlos y anotar quién los revisó. */
@Component({
  selector: 'app-plantillas-contrato-container',
  imports: [
    AccionesFilaComponent,
    EditorClausulaComponent,
    EstadoFilaComponent,
    FormsModule,
    LucideAngularModule,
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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Hay textos sin guardar: la pantalla pregunta antes de cambiar de pestaña. */
  readonly sinGuardar = output<boolean>();

  readonly subirIcon = ArrowUp;
  readonly bajarIcon = ArrowDown;
  readonly editarIcon = Pencil;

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
  readonly guardando = signal(false);
  readonly aviso = signal<{ texto: string; error: boolean } | null>(null);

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
  readonly filas = computed(() => {
    const marcas = this.plantilla()?.marcas ?? [];
    const clausulas = this.clausulas();
    return clausulas.map((clausula, i) => ({
      clausula,
      numero: i + 1,
      primera: i === 0,
      ultima: i === clausulas.length - 1,
      titulo: clausula.titulo || 'Cláusula nueva',
      nota: NOTA_CUANDO[clausula.cuando],
      trozos: trozosClausula(clausula.texto, marcas),
      problema: problemaClausula(clausula, marcas),
    }));
  });
  readonly modificada = computed(
    () =>
      this.borrador() !== null &&
      JSON.stringify(this.borrador()) !== JSON.stringify(this.plantilla()?.clausulas),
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
      this.aviso.set(null);
      this.tipo.set(tipo);
    });
  }

  mover(clave: string, paso: -1 | 1): void {
    this.cambiar(moverClausula(this.clausulas(), clave, paso));
  }

  escribir(clave: string, cambio: Partial<Clausula>): void {
    this.cambiar(
      this.clausulas().map((clausula) =>
        clausula.clave === clave ? { ...clausula, ...cambio } : clausula,
      ),
    );
  }

  /** Antes de las cláusulas de cierre no hay un lugar mejor: queda al final y se puede subir. */
  agregar(): void {
    const clave = claveNueva(this.clausulas());
    this.cambiar([...this.clausulas(), { clave, titulo: '', texto: '', cuando: 'opcional' }]);
    this.editando.set(clave);
  }

  quitar(clave: string): void {
    this.cambiar(this.clausulas().filter((clausula) => clausula.clave !== clave));
    this.editando.set('');
  }

  cerrarEditor(clave: string): void {
    this.editando.set('');
    this.enfocar(`[data-editar="${clave}"]`);
  }

  descartar(): void {
    this.borrador.set(null);
    this.editando.set('');
    this.intentado.set(false);
    this.revisando.set(false);
    this.revisor.set('');
  }

  descartarCambios(): void {
    this.aviso.set(null);
    this.descartar();
  }

  async guardar(): Promise<void> {
    const plantilla = this.plantilla();
    if (!plantilla || !this.modificada()) return;
    this.intentado.set(true);
    const mala = this.filas().find(({ problema }) => problema);
    if (mala) {
      this.editando.set(mala.clausula.clave);
      this.aviso.set({ texto: 'Revise la cláusula marcada para guardar.', error: true });
      return;
    }
    await this.ejecutar('Plantilla guardada.', 'guardar la plantilla', () =>
      this.servicio.guardar(plantilla, this.clausulas()),
    );
  }

  abrirRevision(): void {
    this.aviso.set(null);
    this.revisando.set(true);
    this.enfocar('#plantilla-revisor');
  }

  async guardarRevision(): Promise<void> {
    const plantilla = this.plantilla();
    if (!plantilla) return;
    if (!this.revisor().trim()) {
      this.aviso.set({ texto: 'Escriba el nombre de quien la revisó.', error: true });
      this.enfocar('#plantilla-revisor');
      return;
    }
    await this.ejecutar('Revisión anotada.', 'guardar la revisión', () =>
      this.servicio.marcarRevisada(plantilla, this.revisor()),
    );
  }

  /** Es un ajuste aparte del texto: se guarda al marcarlo y no toca lo que se está escribiendo. */
  async cambiarExigencia(evento: Event): Promise<void> {
    const casilla = evento.target as HTMLInputElement;
    const exigir = casilla.checked;
    const listo = await this.ejecutar(
      exigir
        ? 'Desde ahora un contrato no se emite con una plantilla sin revisar.'
        : 'Desde ahora una plantilla sin revisar solo se avisa.',
      'cambiar la exigencia de revisión',
      () => this.servicio.exigirRevision(exigir),
      true,
    );
    if (!listo) casilla.checked = this.exigirRevision();
  }

  private cambiar(clausulas: readonly Clausula[]): void {
    if (this.guardando()) return;
    this.aviso.set(null);
    this.revisando.set(false);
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
    this.aviso.set(null);
    try {
      await tarea();
      if (!conservar) this.descartar();
      this.aviso.set({ texto: exito, error: false });
      await this.cargar();
      return true;
    } catch (error: unknown) {
      this.aviso.set({ texto: mensajeErrorAccion(error, accion), error: true });
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  private enfocar(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
