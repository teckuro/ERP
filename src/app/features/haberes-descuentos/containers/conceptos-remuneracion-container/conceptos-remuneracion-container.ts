import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  type OnInit,
} from '@angular/core';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { PanelConceptoComponent } from '../../components/panel-concepto/panel-concepto.component';
import { TablaConceptosComponent } from '../../components/tabla-conceptos/tabla-conceptos.component';
import type { FormularioConcepto, GrupoConcepto } from '../../models/concepto-vista.model';
import type {
  CatalogoLreOpcion,
  ConceptoMantenimientoFila,
} from '../../models/haber-descuento-asignacion.model';
import { avisoConceptos, presentarConceptos } from '../../presenters/conceptos-vista.presenter';
import { datosDeConcepto, datosParaCambiarEstado } from '../../rules/concepto-formulario.rules';
import { HaberesDescuentosService } from '../../services/haberes-descuentos.service';

type PanelAbierto = { tipo: 'nuevo' } | { tipo: 'concepto'; id: number };

/** Conceptos de pago: qué suma o descuenta cada uno y con qué código se informa. */
@Component({
  selector: 'app-conceptos-remuneracion-container',
  imports: [AvisoBreveComponent, PanelConceptoComponent, TablaConceptosComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './conceptos-remuneracion-container.html',
  styleUrl: './conceptos-remuneracion-container.css',
})
export class ConceptosRemuneracionContainer implements OnInit {
  private readonly servicio = inject(HaberesDescuentosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly hoy = new Date();

  private readonly guardados = signal<readonly ConceptoMantenimientoFila[]>([]);
  readonly catalogo = signal<readonly CatalogoLreOpcion[]>([]);
  readonly grupo = signal<GrupoConcepto>('haber');
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly errorCarga = signal('');
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly panel = signal<PanelAbierto | null>(null);

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().conceptos.editar);
  readonly conceptos = computed(() => presentarConceptos(this.guardados(), this.hoy));
  readonly conceptoAbierto = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'concepto'
      ? (this.conceptos().find((concepto) => concepto.id === panel.id) ?? null)
      : null;
  });
  readonly panelVisible = computed(
    () => this.panel()?.tipo === 'nuevo' || !!this.conceptoAbierto(),
  );

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => ({
      breadcrumbs: [{ label: 'Configuración' }, { label: 'Conceptos' }],
      aviso: this.avisoShell(),
    }));
  }

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set('');
    try {
      const [conceptos, catalogo] = await Promise.all([
        this.servicio.listarConceptosMantenimiento(),
        this.servicio.listarCatalogoLre(),
      ]);
      this.guardados.set(conceptos);
      this.catalogo.set(catalogo);
    } catch (error: unknown) {
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los conceptos'));
    } finally {
      this.cargando.set(false);
    }
  }

  crear(): void {
    this.mostrar({ tipo: 'nuevo' });
  }

  abrir(id: number): void {
    this.mostrar({ tipo: 'concepto', id });
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  async guardar(formulario: FormularioConcepto): Promise<void> {
    const concepto = this.conceptoAbierto()?.concepto ?? null;
    const datos = datosDeConcepto(
      formulario,
      concepto,
      this.guardados().map(({ codigo }) => codigo),
    );
    const listo = await this.ejecutar(
      concepto ? 'Concepto actualizado' : 'Concepto creado',
      'guardar el concepto',
      () =>
        concepto
          ? this.servicio.actualizarConcepto(concepto.idConcepto, datos)
          : this.servicio.crearConcepto(datos),
    );
    // Para que se vea dónde quedó.
    if (listo) this.grupo.set(formulario.grupo);
  }

  async cambiarEstado(activar: boolean): Promise<void> {
    const concepto = this.conceptoAbierto()?.concepto;
    if (!concepto) return;
    await this.ejecutar(
      activar ? 'Concepto activado' : 'Concepto desactivado',
      activar ? 'activar el concepto' : 'desactivar el concepto',
      () =>
        this.servicio.actualizarConcepto(
          concepto.idConcepto,
          datosParaCambiarEstado(concepto, activar, this.hoy),
        ),
    );
  }

  private async ejecutar(
    exito: string,
    accion: string,
    tarea: () => Promise<unknown>,
  ): Promise<boolean> {
    if (this.guardando()) return false;
    this.guardando.set(true);
    this.errorPanel.set('');
    this.avisoBreve.set('');
    try {
      await tarea();
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, accion));
      return false;
    } finally {
      this.guardando.set(false);
    }
    this.panel.set(null);
    this.avisoBreve.set(exito);
    await this.cargar();
    return true;
  }

  private mostrar(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  private avisoShell(): ShellAviso | undefined {
    if (this.cargando() || this.errorCarga() || !this.conceptos().length) return undefined;
    const faltan = this.conceptos().filter((concepto) => concepto.estado === 'falta');
    // Los del sistema no se editan: primero uno que se pueda completar.
    const editable = faltan.find(({ concepto }) => this.puedeEditar() && !concepto.esSistema);
    const primero = editable ?? faltan[0];
    return {
      ...avisoConceptos(this.conceptos()),
      accion: primero
        ? {
            label: editable ? 'Completar código' : 'Ver el primero',
            ejecutar: () => {
              this.grupo.set(primero.grupo);
              this.abrir(primero.id);
            },
          }
        : undefined,
    };
  }
}
