import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import {
  mensajeErrorAccion,
  mensajeErrorParaUsuario,
} from '../../../../core/errors/erp-supabase-user-message';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { fechaLocalIso } from '../../../../shared/dominio/fecha';
import { FormularioAnexoComponent } from '../../components/formulario-anexo/formulario-anexo.component';
import { HojaContratoComponent } from '../../components/hoja-contrato/hoja-contrato.component';
import { ImpresionContratoComponent } from '../../components/impresion-contrato/impresion-contrato.component';
import { PasosContratoComponent } from '../../components/pasos-contrato/pasos-contrato.component';
import type { AnexoEmitido, DatosAnexo, VistaAnexo } from '../../models/contrato-anexo.model';
import type { CampoContrato, HojaContrato } from '../../models/contrato-documento.model';
import { ContratosAnexoService } from '../../services/contratos-anexo.service';
import { DocumentosTrabajadorService } from '../../services/documentos-trabajador.service';
import { enlaceAnexo, pasosDelAnexo } from '../../utils/contrato-anexo.presenter';
import { repartirFaltas } from '../../utils/contrato-documento.presenter';
import { abrirEnOtraVentana } from '../../utils/ventana-documento.util';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Cuánto se espera sin teclear para pedir la vista previa. */
const ESPERA_MS = 400;

/** Anexo del contrato de una persona: crearlo, imprimirlo y guardar su copia firmada. */
@Component({
  selector: 'app-anexo-container',
  imports: [
    IconoAccionComponent,
    AvisoBreveComponent,
    FormsModule,
    FormularioAnexoComponent,
    HojaContratoComponent,
    ImpresionContratoComponent,
    MessageBoxComponent,
    PasosContratoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './anexo-container.html',
  styleUrl: '../contrato-container/contrato-container.css',
  // La ficha y la empresa se corrigen en otra pestaña: al volver, la vista previa se pide de nuevo.
  host: { '(window:focus)': 'alVolver()' },
})
export class AnexoContainer implements OnInit {
  private readonly servicio = inject(ContratosAnexoService);
  private readonly documentos = inject(DocumentosTrabajadorService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ruta = inject(ActivatedRoute).snapshot;

  private readonly idPersona = Number(this.ruta.paramMap.get('id'));
  private readonly idContrato = Number(this.ruta.paramMap.get('idContrato'));
  /** `null`: se está creando. */
  private idAnexo = this.leerIdAnexo();
  readonly hoy = fechaLocalIso(new Date());
  /** Quién puede abrir las pantallas donde se corrige lo que falta. */
  readonly puedeAbrir = computed(() => {
    const { empresas, administracion } = this.permisos.permisosModulos();
    return { empresa: empresas.ver, plantilla: administracion.ver };
  });
  readonly puedeEditar = computed(() => this.permisos.permisosModulos().empleados.editar);

  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  /** Ya emitido. Si no hay, se está creando. */
  readonly emitido = signal<AnexoEmitido | null>(null);
  readonly pasos = computed(() => {
    const emitido = this.emitido();
    return emitido && pasosDelAnexo(emitido, this.hoy);
  });
  private readonly hojaEmitida = signal<HojaContrato | null>(null);
  readonly vista = signal<VistaAnexo | null>(null);
  /** Lo escrito; `null`: todavía nada. */
  private readonly datos = signal<DatosAnexo | null>(null);
  /** La vista previa no corresponde a lo último que se escribió. */
  readonly errorVista = signal('');
  readonly intentado = signal(false);
  readonly mirando = signal<CampoContrato | null>(null);
  readonly ocupado = signal(false);
  readonly errorAccion = signal('');
  readonly avisoBreve = signal('');
  /** Lo que se está confirmando. Corregir también anula, pero sigue en el formulario. */
  readonly porAnular = signal<'anular' | 'corregir' | null>(null);
  readonly motivo = signal('');
  readonly errorMotivo = signal('');
  readonly imprimiendo = signal(false);
  /** En tableta y celular se ve una parte a la vez. */
  readonly parte = signal<'datos' | 'hoja'>('datos');

  readonly hoja = computed(() => this.hojaEmitida() ?? this.vista()?.documento ?? null);
  /** Quien firma por su lado es la persona trabajadora. */
  readonly nombre = computed(() => this.hojaEmitida()?.firmas[1]?.[1] ?? '');
  private readonly formulario = viewChild(FormularioAnexoComponent);

  /** Solo sirve la respuesta del último pedido. */
  private turno = 0;
  private espera: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const destroyRef = inject(DestroyRef);
    inject(CambiosSinGuardarService).registrar(() => this.datos() !== null);
    destroyRef.onDestroy(() => {
      clearTimeout(this.espera);
      this.turno++;
    });
    bindShellPageContext(destroyRef, () => ({
      breadcrumbs: [
        { label: 'Personas' },
        { label: 'Empleados', path: '/empleados' },
        { label: this.titulo() },
      ],
      cerrar: { label: 'Volver a la ficha', ejecutar: () => this.volver() },
    }));
  }

  async ngOnInit(): Promise<void> {
    await this.cargar();
    // Desde la ficha, «Guardar la copia firmada» llega directo al último paso.
    if (this.ruta.fragment !== 'copia') return;
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('#contrato-copia')?.focus(),
      { injector: this.injector },
    );
  }

  async cargar(): Promise<void> {
    if (!(this.idPersona > 0 && this.idContrato > 0 && (this.idAnexo ?? 1) > 0)) {
      this.errorCarga.set('El enlace no corresponde a un anexo.');
      this.cargando.set(false);
      return;
    }
    this.cargando.set(true);
    this.errorCarga.set('');
    try {
      await this.permisos.asegurarPermisosPerfil();
      const emitido =
        this.idAnexo === null
          ? null
          : await this.servicio.buscar(this.idPersona, this.idContrato, this.idAnexo);
      if (emitido) {
        this.hojaEmitida.set(await this.servicio.hoja(emitido.id));
        this.vista.set(null);
      } else {
        this.hojaEmitida.set(null);
        this.vista.set(
          this.puedeEditar() ? await this.servicio.vista(this.idContrato, null) : null,
        );
      }
      this.emitido.set(emitido);
    } catch (error: unknown) {
      this.errorCarga.set(mensajeErrorAccion(error, 'cargar el anexo'));
    } finally {
      this.cargando.set(false);
    }
  }

  // --- Crear ---

  escribir(datos: DatosAnexo): void {
    this.datos.set(datos);
    this.errorAccion.set('');
    clearTimeout(this.espera);
    this.espera = setTimeout(() => void this.actualizarVista(), ESPERA_MS);
  }

  alVolver(): void {
    if (this.vista() && !this.ocupado()) void this.actualizarVista();
  }

  /** `false` si no se pudo o si se escribió algo más mientras tanto. */
  async actualizarVista(): Promise<boolean> {
    const actual = this.vista();
    if (!actual) return false;
    clearTimeout(this.espera);
    const turno = ++this.turno;
    try {
      const vista = await this.servicio.vista(this.idContrato, this.datos() ?? actual.datos);
      if (turno !== this.turno) return false;
      this.vista.set(vista);
      this.errorVista.set('');
      return true;
    } catch (error: unknown) {
      if (turno === this.turno) {
        this.errorVista.set(mensajeErrorAccion(error, 'actualizar el documento'));
      }
      return false;
    }
  }

  async emitir(): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.errorAccion.set('');
    const datos = this.datos();
    try {
      // Lo que se emite es lo que se está viendo.
      if (!(await this.actualizarVista()) || datos !== this.datos()) {
        this.errorAccion.set(
          this.errorVista() || 'El documento cambió. Revíselo y emita de nuevo.',
        );
        return;
      }
      const vista = this.vista();
      if (!vista) return;
      this.intentado.set(true);
      if (vista.faltan.length) {
        this.mostrarFaltas(vista);
        return;
      }
      const id = await this.servicio.emitir(this.idContrato, datos ?? vista.datos);
      this.mostrar(id);
      this.datos.set(null);
      this.intentado.set(false);
      this.avisoBreve.set('Anexo emitido');
      await this.cargar();
    } catch (error: unknown) {
      this.errorAccion.set(mensajeErrorAccion(error, 'emitir el anexo'));
    } finally {
      this.ocupado.set(false);
    }
  }

  /** Desde el documento, al campo que lo escribe. */
  irAlCampo(campo: CampoContrato): void {
    this.parte.set('datos');
    this.formulario()?.enfocar(campo);
  }

  // --- Emitido ---

  async guardarFirmada(archivo: File): Promise<void> {
    const emitido = this.emitido();
    if (!emitido) return;
    await this.ejecutar('Copia firmada guardada', 'guardar la copia firmada', async () => {
      const problema = await this.documentos.revisarArchivo(archivo);
      if (problema) throw new Error(problema);
      await this.servicio.guardarFirmada(emitido, archivo);
    });
  }

  async registrar(registrado: boolean): Promise<void> {
    const emitido = this.emitido();
    if (!emitido) return;
    await this.ejecutar(
      registrado ? 'Anexo marcado como registrado' : 'Marca quitada',
      'marcar el registro',
      () => this.servicio.registrar(emitido.id, registrado),
    );
  }

  preguntarAnular(accion: 'anular' | 'corregir'): void {
    this.motivo.set('');
    this.errorMotivo.set('');
    this.porAnular.set(accion);
  }

  async anular(): Promise<void> {
    const emitido = this.emitido();
    if (!emitido) return;
    const motivo = this.motivo().trim();
    if (emitido.seFirmo && !motivo) {
      this.errorMotivo.set('Escriba el motivo.');
      this.host.nativeElement.querySelector<HTMLElement>('#contrato-motivo')?.focus();
      return;
    }
    const corregir = this.porAnular() === 'corregir';
    this.porAnular.set(null);
    await this.ejecutar(`Anexo N° ${emitido.numero} anulado`, 'anular el anexo', async () => {
      await this.servicio.anular(emitido.id, motivo);
      if (corregir) this.mostrar(null);
      else this.volver();
    });
  }

  /** Lo firmado no se corrige: se cambia con otro anexo. */
  async crearAnexo(): Promise<void> {
    this.mostrar(null);
    this.avisoBreve.set('');
    await this.cargar();
  }

  async verFirmado(): Promise<void> {
    const ruta = this.emitido()?.rutaFirmado;
    if (!ruta) return;
    this.errorAccion.set('');
    try {
      this.errorAccion.set(await abrirEnOtraVentana(() => this.documentos.enlace(ruta)));
    } catch (error: unknown) {
      this.errorAccion.set(mensajeErrorParaUsuario(error, 'abrir la copia firmada'));
    }
  }

  volver(): void {
    void this.router.navigate(['/empleados', this.idPersona], {
      queryParams: { pestana: 'documentos' },
    });
  }

  private async ejecutar(exito: string, accion: string, tarea: () => Promise<void>): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.errorAccion.set('');
    this.avisoBreve.set('');
    try {
      await tarea();
      this.avisoBreve.set(exito);
      await this.cargar();
    } catch (error: unknown) {
      this.errorAccion.set(mensajeErrorAccion(error, accion));
    } finally {
      this.ocupado.set(false);
    }
  }

  /** Con uno, el foco va al campo; con más, al resumen (F-4). */
  private mostrarFaltas({ faltan }: VistaAnexo): void {
    this.parte.set('datos');
    const { aqui } = repartirFaltas(faltan);
    afterNextRender(
      () => {
        if (aqui.length === 1) this.formulario()?.enfocar(aqui[0].campo);
        else this.formulario()?.enfocarResumen();
      },
      { injector: this.injector },
    );
  }

  private leerIdAnexo(): number | null {
    const id = this.ruta.paramMap.get('idAnexo');
    return id === null ? null : Number(id);
  }

  /** La dirección pasa a la del anexo recién emitido, o a la de crear, sin recargar la pantalla. */
  private mostrar(id: number | null): void {
    this.idAnexo = id;
    const enlace = enlaceAnexo(this.idPersona, this.idContrato, id ?? undefined);
    this.location.replaceState(this.router.createUrlTree(enlace).toString());
  }

  private titulo(): string {
    const emitido = this.emitido();
    if (emitido) return `Anexo N° ${emitido.numero}`;
    return this.vista() ? 'Crear anexo' : 'Anexo de contrato';
  }
}
