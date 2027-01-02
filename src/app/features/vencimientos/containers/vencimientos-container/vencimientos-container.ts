import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
  type OnInit,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { CalendarCheck, CalendarDays, List } from 'lucide-angular/src/icons';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import {
  mensajeErrorAccion,
  mensajeErrorParaUsuario,
} from '../../../../core/errors/erp-supabase-user-message';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellPageContext, ShellVista } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { EstadoVacioComponent } from '../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { FranjaAvisoComponent } from '../../../../shared/components/ui/feedback/franja-aviso/franja-aviso.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { WorkspaceLoadingComponent } from '../../../../shared/components/ui/feedback/workspace-loading/workspace-loading.component';
import { ReglaDiasComponent } from '../../../../shared/components/ui/regla-dias/regla-dias.component';
import {
  GridPestanasComponent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import {
  CalendarioVencimientosComponent,
  type PlazosJuntos,
} from '../../components/calendario-vencimientos/calendario-vencimientos.component';
import { PanelNuevoRecordatorioComponent } from '../../components/panel-nuevo-recordatorio/panel-nuevo-recordatorio.component';
import { PanelPlazosComponent } from '../../components/panel-plazos/panel-plazos.component';
import { PanelRecordatorioComponent } from '../../components/panel-recordatorio/panel-recordatorio.component';
import { TablaVencimientosComponent } from '../../components/tabla-vencimientos/tabla-vencimientos.component';
import { marcasDeRegla } from '../../rules/plazos-regla.rules';
import {
  avisoVencimientos,
  filasDePestana,
  presentarVencimientos,
  textoFallos,
  type FilaVencimiento,
  type PestanaLista,
  type PestanaVencimientos,
} from '../../presenters/vencimientos-vista.presenter';
import type { NuevoRecordatorio, Recordatorio } from '../../models/vencimiento.model';
import {
  accesoVencimientos,
  construirVencimientos,
  puedeEditarRecordatorios,
} from '../../rules/vencimientos.rules';
import { PlazosService, type ReusoPlazos } from '../../services/plazos.service';
import { VencimientosService } from '../../services/vencimientos.service';

type PanelAbierto =
  | { tipo: 'nuevo' }
  | { tipo: 'recordatorio'; id: number }
  | { tipo: 'juntos'; plazos: PlazosJuntos };

const AYUDA =
  'De cada fecha cuelga lo que vence ese día. Punto grande: plazo de la empresa. ' +
  'Punto chico: de una persona. Punto hueco: recordatorio. En rojo, lo que ya venció.';

/** Plazos legales y pagos que se derivan de los demás módulos, y los recordatorios propios. */
@Component({
  selector: 'app-vencimientos-container',
  imports: [
    AvisoBreveComponent,
    CalendarioVencimientosComponent,
    EstadoVacioComponent,
    FranjaAvisoComponent,
    GridPestanasComponent,
    MessageBoxComponent,
    PanelNuevoRecordatorioComponent,
    PanelPlazosComponent,
    PanelRecordatorioComponent,
    ReglaDiasComponent,
    TablaVencimientosComponent,
    WorkspaceLoadingComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vencimientos-container.html',
  styleUrl: './vencimientos-container.css',
})
export class VencimientosContainer implements OnInit {
  private readonly servicio = inject(VencimientosService);
  private readonly plazos = inject(PlazosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly cambios = inject(CambiosMesService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly parametros = toSignal(this.ruta.queryParamMap);

  readonly hoy = hoyEnSantiago(new Date());
  readonly filas = signal<readonly FilaVencimiento[]>([]);
  private readonly recordatorios = signal<readonly Recordatorio[]>([]);
  readonly panel = signal<PanelAbierto | null>(null);
  readonly guardando = signal(false);
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly pestana = signal<PestanaVencimientos>('calendario');
  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly fallos = signal<readonly string[]>([]);
  /** El perfil no ve ningún módulo con plazos. */
  private readonly sinModulos = signal(false);
  readonly conNomina = signal(false);
  /** Día elegido en el calendario; se conserva al pasar por la lista. */
  readonly elegido = signal<string | null>(null);
  private readonly calendario = viewChild(CalendarioVencimientosComponent);
  readonly conPendientes = computed(() => this.filas().some((fila) => !fila.listo));
  readonly sinFuentes = computed(() => this.sinModulos() && !this.filas().length);
  private solicitud = 0;

  readonly puedeEditar = computed(() => puedeEditarRecordatorios(this.permisos.permisosModulos()));
  readonly recordatorio = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'recordatorio'
      ? (this.recordatorios().find((r) => r.id === panel.id) ?? null)
      : null;
  });
  readonly juntos = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'juntos' ? panel.plazos : null;
  });
  /** Vista de la grilla; `null` en el calendario. */
  readonly lista = computed((): PestanaLista | null => {
    const pestana = this.pestana();
    return pestana === 'calendario' ? null : pestana;
  });
  readonly pestanas = computed((): GridPestana<PestanaLista>[] => {
    const contar = (id: PestanaLista) => filasDePestana(this.filas(), id).length;
    return [
      { id: 'pendientes', label: 'Pendientes', count: contar('pendientes') },
      { id: 'proximos', label: 'Próximos 9 días', count: contar('proximos') },
      { id: 'listos', label: 'Listos', count: contar('listos') },
    ];
  });
  /** `null` mientras no se sepa qué marcar: una regla vacía se leería como «sin plazos». */
  readonly marcas = computed(() =>
    this.cargando() || this.errorCarga()
      ? null
      : marcasDeRegla(this.filas(), this.hoy, this.conNomina() && !this.fallos().length),
  );
  readonly avisoFallos = computed(() => textoFallos(this.fallos()));
  readonly textoVacio = computed(() => {
    if (this.sinFuentes()) {
      return {
        titulo: 'No tiene plazos que mostrar',
        detalle: 'Su perfil no incluye los módulos con vencimientos.',
      };
    }
    if (this.pestana() === 'listos') {
      return { titulo: 'No hay plazos listos', detalle: this.avisoFallos() };
    }
    const sinPlazos =
      this.pestana() === 'proximos' ? 'No hay plazos en los próximos 9 días.' : 'Todo está al día.';
    return { titulo: 'No hay vencimientos', detalle: this.avisoFallos() || sinPlazos };
  });

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell(), {
      onPrimaryAction: () => this.nuevo(),
    });
    // `?recordatorio=<id>`: enlace desde la campana, también estando ya en esta pantalla.
    effect(() => {
      const id = Number(this.parametros()?.get('recordatorio'));
      if (!id || this.cargando()) return;
      untracked(() => this.abrirDesdeEnlace(id));
    });
  }

  ngOnInit(): Promise<void> {
    // La campana puede estar leyendo lo mismo en este momento.
    return this.cargar('en-curso');
  }

  async cargar(reuso: ReusoPlazos = 'ninguna'): Promise<void> {
    const solicitud = ++this.solicitud;
    this.cargando.set(true);
    this.errorCarga.set('');
    this.fallos.set([]);
    try {
      await this.permisos.asegurarPermisosPerfil();
      if (solicitud !== this.solicitud) return;
      if (this.permisos.errorCarga()) {
        this.filas.set([]);
        this.errorCarga.set('No se pudieron leer sus permisos. Intente de nuevo.');
        this.cargando.set(false);
        return;
      }
      const acceso = accesoVencimientos(this.permisos.permisosModulos());
      this.conNomina.set(acceso.nomina);
      this.sinModulos.set(!Object.values(acceso).some(Boolean));
      const carga = await this.plazos.cargar(this.hoy, acceso, reuso);
      if (solicitud !== this.solicitud) return;
      this.recordatorios.set(carga.entrada.recordatorios ?? []);
      this.filas.set(presentarVencimientos(construirVencimientos(carga.entrada), this.hoy));
      this.fallos.set(carga.fallos);
      if (carga.todoFallo) {
        this.errorCarga.set('No se pudieron leer los vencimientos. Intente de nuevo.');
      }
    } catch (error: unknown) {
      if (solicitud !== this.solicitud) return;
      this.filas.set([]);
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los vencimientos'));
    }
    this.cargando.set(false);
  }

  resolver(fila: FilaVencimiento): void {
    if (fila.idRecordatorio !== undefined) {
      this.abrir({ tipo: 'recordatorio', id: fila.idRecordatorio });
      return;
    }
    void this.router.navigate([fila.ruta], { queryParams: fila.queryParams });
  }

  nuevo(): void {
    if (this.puedeEditar()) this.abrir({ tipo: 'nuevo' });
  }

  verJuntos(plazos: PlazosJuntos): void {
    this.abrir({ tipo: 'juntos', plazos });
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  async crear(nuevo: NuevoRecordatorio): Promise<void> {
    const creado = await this.guardar('crear el recordatorio', 'Recordatorio creado', () =>
      this.servicio.crearRecordatorio(nuevo),
    );
    if (!creado) return;
    // Se ve colgando de su día.
    this.elegido.set(nuevo.fecha);
    this.pestana.set('calendario');
    this.calendario()?.mostrar(nuevo.fecha);
  }

  async marcar(listo: boolean): Promise<void> {
    const actual = this.recordatorio();
    if (!actual) return;
    await this.guardar(
      'guardar el recordatorio',
      listo ? 'Recordatorio listo' : 'Recordatorio pendiente',
      () => this.servicio.marcarRecordatorio(actual.id, listo),
    );
  }

  async eliminar(): Promise<void> {
    const actual = this.recordatorio();
    if (!actual) return;
    await this.guardar('eliminar el recordatorio', 'Recordatorio eliminado', () =>
      this.servicio.eliminarRecordatorio(actual.id),
    );
  }

  /** Se quita de la URL para no reabrirlo al volver. */
  private abrirDesdeEnlace(id: number): void {
    if (!this.guardando() && this.recordatorios().some((r) => r.id === id)) {
      this.abrir({ tipo: 'recordatorio', id });
    }
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { recordatorio: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private abrir(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  /** Si falla, el panel queda abierto con lo escrito y el motivo, y responde `false`. */
  private async guardar(
    accion: string,
    hecho: string,
    tarea: () => Promise<void>,
  ): Promise<boolean> {
    if (this.guardando() || !this.puedeEditar()) return false;
    this.guardando.set(true);
    this.errorPanel.set('');
    try {
      await tarea();
      this.cambios.avisar();
      this.panel.set(null);
      this.avisoBreve.set(hecho);
      await this.cargar();
      return true;
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorAccion(error, accion));
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  private vistas(): ShellVista[] {
    const enLista = this.lista() !== null;
    return [
      {
        id: 'calendario',
        label: 'Calendario',
        icono: CalendarDays,
        activa: !enLista,
        elegir: () => this.pestana.set('calendario'),
      },
      {
        id: 'lista',
        label: 'Lista',
        icono: List,
        activa: enLista,
        elegir: () => {
          if (!this.lista()) this.pestana.set('pendientes');
        },
      },
    ];
  }

  private contextoShell(): ShellPageContext {
    const breadcrumbs = [{ label: 'Inicio' }, { label: 'Vencimientos' }];
    // Al guardar se vuelve a leer: la cabecera no parpadea mientras tanto.
    const leyendo = this.cargando() && !this.filas().length;
    const alta: Partial<ShellPageContext> = this.puedeEditar()
      ? {
          primaryAction: {
            label: 'Nuevo recordatorio',
            actionId: 'nuevo-recordatorio',
            disabled: this.cargando(),
          },
        }
      : {};
    if (leyendo || this.errorCarga() || this.sinFuentes()) return { breadcrumbs, ...alta };
    const { aviso, urgente } = avisoVencimientos(this.filas(), this.fallos());
    const calendario = this.calendario();
    return {
      breadcrumbs,
      pageSubtitle: AYUDA,
      vistas: this.vistas(),
      ...(calendario
        ? {
            pageTitle: calendario.mes(),
            mes: {
              etiqueta: calendario.mes(),
              anterior: calendario.puedeRetroceder() ? () => calendario.cambiarMes(-1) : null,
              siguiente: calendario.puedeAvanzar() ? () => calendario.cambiarMes(1) : null,
            },
          }
        : {}),
      ...(calendario?.lejosDeHoy()
        ? {
            iconos: [
              {
                id: 'hoy',
                label: 'Volver a hoy',
                icono: CalendarCheck,
                ejecutar: () => calendario.volverAHoy(),
              },
            ],
          }
        : {}),
      ...alta,
      aviso: {
        ...aviso,
        yaEnCampana: true,
        // En celular el calendario ya parte por lo que hay que resolver.
        sinFranja: this.pestana() === 'calendario',
        ...(urgente
          ? { accion: { label: 'Resolver', ejecutar: () => this.resolver(urgente) } }
          : {}),
      },
    };
  }
}
