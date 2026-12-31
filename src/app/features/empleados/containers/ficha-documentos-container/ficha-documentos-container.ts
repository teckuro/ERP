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
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Eye, Printer, Trash2, Upload } from 'lucide-angular/src/icons';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { PlanEmpresaStore } from '../../../../core/plan-empresa/plan-empresa.store';
import {
  AccionesFilaComponent,
  EstadoFilaComponent,
} from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { EstadoVacioComponent } from '../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { fechaLocalIso } from '../../../../shared/dominio/fecha';
import { ImpresionContratoComponent } from '../../components/impresion-contrato/impresion-contrato.component';
import type { AnexoEmitido } from '../../models/contrato-anexo.model';
import type { ContratoEmitido, HojaContrato } from '../../models/contrato-documento.model';
import {
  DOCUMENTOS_FIRMADOS,
  type CambioDocumento,
  type DocumentoTrabajador,
  type TipoDocumento,
} from '../../models/documento-trabajador.model';
import { ContratosAnexoService } from '../../services/contratos-anexo.service';
import { ContratosDocumentoService } from '../../services/contratos-documento.service';
import { DocumentosTrabajadorService } from '../../services/documentos-trabajador.service';
import { enlaceAnexo, filasAnexo } from '../../utils/contrato-anexo.presenter';
import {
  enlaceContrato,
  filasContrato,
  type FilaContrato,
} from '../../utils/contrato-documento.presenter';
import {
  filasHistorico,
  gruposDocumentos,
  opcionesTipoDocumento,
  tamanoTexto,
  type FilaDocumento,
} from '../../utils/documentos-ficha.presenter';
import { abrirEnOtraVentana } from '../../utils/ventana-documento.util';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Cuántos cambios del histórico se ven sin pedir el resto. */
const HISTORICO_A_LA_VISTA = 5;

type PapelFila = FilaContrato & { papel: 'contrato' | 'anexo' };

/** Documentos guardados de una persona, dentro de su ficha. */
@Component({
  selector: 'app-ficha-documentos',
  imports: [
    IconoAccionComponent,
    AccionesFilaComponent,
    CalendarInputComponent,
    EstadoFilaComponent,
    EstadoVacioComponent,
    FormsModule,
    ImpresionContratoComponent,
    LucideAngularModule,
    MessageBoxComponent,
    RouterLink,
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
  private readonly servicioContratos = inject(ContratosDocumentoService);
  private readonly servicioAnexos = inject(ContratosAnexoService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly plan = inject(PlanEmpresaStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly idPersona = input.required<number>();
  /** Contrato que puede tener su documento; `null` en honorarios o si ya no trabaja. */
  readonly idContrato = input<number | null>(null);
  /** Hay un documento a medio agregar: la ficha pregunta antes de cambiar de pestaña. */
  readonly sinGuardar = output<boolean>();
  /** Se agregó o eliminó uno: el historial de la ficha quedó atrasado. */
  readonly cambio = output<void>();

  readonly verIcon = Eye;
  readonly eliminarIcon = Trash2;
  readonly imprimirIcon = Printer;
  readonly subirIcon = Upload;

  private readonly documentos = signal<DocumentoTrabajador[]>([]);
  readonly cargando = signal(true);
  readonly mensajeError = signal('');
  readonly aviso = signal<{ texto: string; error: boolean } | null>(null);
  readonly grupos = computed(() => gruposDocumentos(this.documentos(), fechaLocalIso(new Date())));

  /** `null`: no se han podido leer. */
  private readonly emitidos = signal<ContratoEmitido[] | null>(null);
  private readonly anexosEmitidos = signal<AnexoEmitido[]>([]);
  readonly errorContratos = signal('');
  readonly contratos = computed(() =>
    filasContrato(this.emitidos() ?? [], fechaLocalIso(new Date())),
  );
  readonly anexos = computed(() => filasAnexo(this.anexosEmitidos(), fechaLocalIso(new Date())));
  /** Los papeles que arma el sistema: primero los anexos, que son lo más nuevo. */
  readonly papeles = computed(() => [
    ...this.anexos().map((fila) => ({ ...fila, papel: 'anexo' as const })),
    ...this.contratos().map((fila) => ({ ...fila, papel: 'contrato' as const })),
  ]);
  /** Con el contrato ya firmado, aquí o fuera del sistema, y sin otro anexo por firmar. */
  readonly enlaceAnexo = computed(() => {
    const idContrato = this.idContrato();
    const emitidos = this.emitidos();
    if (idContrato === null || !emitidos || !this.puedeEditar()) return null;
    const contrato = emitidos.find((emitido) => emitido.idContrato === idContrato);
    const firmado = contrato
      ? contrato.rutaFirmado !== null
      : this.documentos().some(({ tipo }) => tipo === 'contrato');
    const pendiente = this.anexosEmitidos().some(
      (anexo) => anexo.idContrato === idContrato && !anexo.rutaFirmado,
    );
    return firmado && !pendiente ? enlaceAnexo(this.idPersona(), idContrato) : null;
  });
  /** Solo si se sabe que no hay uno vigente. */
  readonly enlaceCrear = computed(() => {
    const idContrato = this.idContrato();
    return idContrato !== null &&
      this.puedeEditar() &&
      this.emitidos()?.every((emitido) => emitido.idContrato !== idContrato)
      ? enlaceContrato(this.idPersona(), idContrato)
      : null;
  });
  readonly imprimiendo = signal<{ hoja: HojaContrato; papel: PapelFila['papel'] } | null>(null);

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
  /** Sin documentos en el plan, igual se guardan los que exige la ley (PLAN-01). */
  readonly soloFirmados = computed(() => !this.plan.incluye('documentos'));
  readonly tipos = computed(() =>
    opcionesTipoDocumento(this.permisos.permisosModulos().licencias.ver).filter(
      ({ id }) => !this.soloFirmados() || DOCUMENTOS_FIRMADOS.includes(id),
    ),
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
    const aparte = Promise.all([this.cargarHistorico(), this.cargarContratos()]);
    try {
      this.documentos.set(await this.servicio.listar(this.idPersona()));
      await aparte;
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

  /** Aparte de la lista, igual que el histórico. */
  async cargarContratos(): Promise<void> {
    this.errorContratos.set('');
    try {
      const [emitidos, anexos] = await Promise.all([
        this.servicioContratos.listar(this.idPersona()),
        this.servicioAnexos.listar(this.idPersona()),
      ]);
      this.anexosEmitidos.set(anexos);
      this.emitidos.set(emitidos);
    } catch (error: unknown) {
      this.emitidos.set(null);
      this.anexosEmitidos.set([]);
      this.errorContratos.set(mensajeErrorParaUsuario(error, 'cargar los contratos'));
    }
  }

  async imprimirPapel({ id, papel }: PapelFila): Promise<void> {
    this.aviso.set(null);
    try {
      const servicio = papel === 'anexo' ? this.servicioAnexos : this.servicioContratos;
      this.imprimiendo.set({ hoja: await servicio.hoja(id), papel });
    } catch (error: unknown) {
      this.aviso.set({
        texto: mensajeErrorParaUsuario(error, `imprimir el ${papel}`),
        error: true,
      });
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
    try {
      const texto = await abrirEnOtraVentana(() => this.servicio.enlace(documento.ruta));
      if (texto) this.aviso.set({ texto, error: true });
    } catch (error: unknown) {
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
