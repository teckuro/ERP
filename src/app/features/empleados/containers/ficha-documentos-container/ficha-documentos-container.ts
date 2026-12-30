import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { Eye, Trash2 } from 'lucide-angular/src/icons';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { AccionesFilaComponent } from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { EstadoVacioComponent } from '../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { fechaLocalIso } from '../../../../shared/dominio/fecha';
import type {
  CambioDocumento,
  DocumentoTrabajador,
  TipoDocumento,
} from '../../models/documento-trabajador.model';
import { DocumentosTrabajadorService } from '../../services/documentos-trabajador.service';
import {
  filasHistorico,
  gruposDocumentos,
  opcionesTipoDocumento,
  tamanoTexto,
  type FilaDocumento,
} from '../../utils/documentos-ficha.presenter';

/** Cuántos cambios del histórico se ven sin pedir el resto. */
const HISTORICO_A_LA_VISTA = 5;

/** Documentos guardados de una persona, dentro de su ficha. */
@Component({
  selector: 'app-ficha-documentos',
  imports: [
    AccionesFilaComponent,
    CalendarInputComponent,
    EstadoVacioComponent,
    FormsModule,
    LucideAngularModule,
    MessageBoxComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ficha-documentos-container.html',
  styleUrls: [
    '../../components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './ficha-documentos-container.css',
  ],
})
export class FichaDocumentosContainer implements OnInit {
  private readonly servicio = inject(DocumentosTrabajadorService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly idPersona = input.required<number>();
  /** Hay un documento a medio agregar: la ficha pregunta antes de cambiar de pestaña. */
  readonly sinGuardar = output<boolean>();
  /** Se agregó o eliminó uno: el historial de la ficha quedó atrasado. */
  readonly cambio = output<void>();

  readonly verIcon = Eye;
  readonly eliminarIcon = Trash2;

  private readonly documentos = signal<DocumentoTrabajador[]>([]);
  readonly cargando = signal(true);
  readonly mensajeError = signal('');
  readonly aviso = signal<{ texto: string; error: boolean } | null>(null);
  readonly grupos = computed(() => gruposDocumentos(this.documentos(), fechaLocalIso(new Date())));

  private readonly cambios = signal<CambioDocumento[]>([]);
  readonly errorHistorico = signal('');
  readonly todoElHistorico = signal(false);
  private readonly filasCambios = computed(() => filasHistorico(this.cambios()));
  readonly historico = computed(() =>
    this.todoElHistorico()
      ? this.filasCambios()
      : this.filasCambios().slice(0, HISTORICO_A_LA_VISTA),
  );
  readonly totalHistorico = computed(() => this.cambios().length);

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().empleados.editar);
  readonly tipos = computed(() =>
    opcionesTipoDocumento(this.permisos.permisosModulos().licencias.ver),
  );

  readonly agregando = signal(false);
  readonly archivo = signal<File | null>(null);
  readonly errorArchivo = signal('');
  readonly tipo = signal<TipoDocumento | ''>('');
  readonly detalle = signal('');
  readonly venceEl = signal('');
  readonly intentado = signal(false);
  readonly guardando = signal(false);
  readonly tamano = computed(() => tamanoTexto(this.archivo()?.size ?? 0));

  readonly porEliminar = signal<FilaDocumento | null>(null);
  readonly eliminando = signal<number | null>(null);

  private readonly conCambios = computed(
    () =>
      this.agregando() &&
      (!!this.archivo() || !!this.tipo() || !!this.detalle().trim() || !!this.venceEl()),
  );

  constructor() {
    inject(CambiosSinGuardarService).registrar(() => this.conCambios());
    effect(() => this.sinGuardar.emit(this.conCambios()));
  }

  ngOnInit(): Promise<void> {
    return this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.mensajeError.set('');
    const historico = this.cargarHistorico();
    try {
      this.documentos.set(await this.servicio.listar(this.idPersona()));
      await historico;
    } catch (error: unknown) {
      this.mensajeError.set(mensajeErrorParaUsuario(error, 'cargar los documentos'));
    } finally {
      this.cargando.set(false);
    }
  }

  /** Aparte de la lista: si falla, los documentos se ven igual. */
  async cargarHistorico(): Promise<void> {
    this.errorHistorico.set('');
    try {
      this.cambios.set(await this.servicio.historico(this.idPersona()));
    } catch (error: unknown) {
      this.errorHistorico.set(mensajeErrorParaUsuario(error, 'cargar el histórico de archivos'));
    }
  }

  abrirFormulario(): void {
    this.aviso.set(null);
    this.agregando.set(true);
    this.enfocar('#documento-archivo');
  }

  cancelar(): void {
    if (this.guardando()) return;
    this.cerrarFormulario();
    this.enfocar('[data-testid="documento-agregar"]');
  }

  async elegirArchivo(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const archivo = campo.files?.[0];
    // Permite volver a elegir el mismo archivo después de corregirlo.
    campo.value = '';
    if (!archivo) return;
    this.archivo.set(archivo);
    this.errorArchivo.set('');
    let problema: string;
    try {
      problema = await this.servicio.revisarArchivo(archivo);
    } catch {
      problema = 'No se pudo leer el archivo. Elíjalo de nuevo.';
    }
    if (this.archivo() === archivo) this.errorArchivo.set(problema);
  }

  async guardar(): Promise<void> {
    if (this.guardando()) return;
    this.intentado.set(true);
    const archivo = this.archivo();
    const tipo = this.tipo();
    if (!archivo || this.errorArchivo()) {
      this.enfocar('#documento-archivo');
      return;
    }
    if (!tipo) {
      this.enfocar('#documento-tipo');
      return;
    }

    this.guardando.set(true);
    this.aviso.set(null);
    try {
      await this.servicio.agregar(this.idPersona(), {
        archivo,
        tipo,
        detalle: this.detalle(),
        venceEl: this.venceEl() || null,
      });
      this.cerrarFormulario();
      this.aviso.set({ texto: 'Documento guardado.', error: false });
      this.cambio.emit();
      this.enfocar('[data-testid="documento-agregar"]');
      await this.cargar();
    } catch (error: unknown) {
      this.aviso.set({
        texto: mensajeErrorParaUsuario(error, 'guardar el documento'),
        error: true,
      });
    } finally {
      this.guardando.set(false);
    }
  }

  async ver({ documento }: FilaDocumento): Promise<void> {
    this.aviso.set(null);
    // Se abre antes de pedir el enlace: después, el navegador la bloquea como ventana emergente.
    const ventana = window.open('', '_blank');
    if (ventana) ventana.opener = null;
    try {
      const enlace = await this.servicio.enlace(documento.ruta);
      if (!ventana) {
        this.aviso.set({
          texto: 'El navegador bloqueó la ventana. Permita las ventanas emergentes de este sitio.',
          error: true,
        });
        return;
      }
      ventana.location.replace(enlace);
    } catch (error: unknown) {
      ventana?.close();
      this.aviso.set({ texto: mensajeErrorParaUsuario(error, 'abrir el documento'), error: true });
    }
  }

  async eliminar(): Promise<void> {
    const fila = this.porEliminar();
    this.porEliminar.set(null);
    if (!fila || this.eliminando() !== null) return;
    this.eliminando.set(fila.id);
    this.aviso.set(null);
    try {
      await this.servicio.eliminar(fila.documento);
      this.aviso.set({ texto: 'Documento eliminado.', error: false });
      this.cambio.emit();
      await this.cargar();
    } catch (error: unknown) {
      this.aviso.set({
        texto: mensajeErrorParaUsuario(error, 'eliminar el documento'),
        error: true,
      });
    } finally {
      this.eliminando.set(null);
    }
  }

  private cerrarFormulario(): void {
    this.agregando.set(false);
    this.archivo.set(null);
    this.errorArchivo.set('');
    this.tipo.set('');
    this.detalle.set('');
    this.venceEl.set('');
    this.intentado.set(false);
  }

  private enfocar(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
