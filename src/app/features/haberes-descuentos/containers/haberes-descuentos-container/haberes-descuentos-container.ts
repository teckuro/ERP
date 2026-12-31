import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  type OnInit,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import {
  PeriodoActivoService,
  primerDiaSqlDesdeYm,
} from '../../../../core/services/periodo-activo.service';
import { mesDeTrabajo } from '../../../../layout/shell-mes.util';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { EstadoVacioComponent } from '../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import type { EmpleadoListado } from '../../../empleados/models/empleado-listado.model';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { PanelMovimientoFijoComponent } from '../../components/panel-movimiento-fijo/panel-movimiento-fijo.component';
import { TablaMovimientosFijosComponent } from '../../components/tabla-movimientos-fijos/tabla-movimientos-fijos.component';
import type {
  ConceptoListado,
  ContratoResumenPersona,
} from '../../models/haber-descuento-asignacion.model';
import type { FilaGridHaberDescuento } from '../../models/haber-descuento-asignacion-listado.vm';
import type { FormularioMovimientoFijo } from '../../models/movimiento-fijo.model';
import { asignacionDesdeMovimientoFijo } from '../../rules/movimiento-fijo-formulario.rules';
import { HaberesDescuentosService } from '../../services/haberes-descuentos.service';
import {
  aFilasGridHaberDescuento,
  esOperativa,
} from '../../utils/haber-descuento-asignacion-listado.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

type PanelAbierto = { tipo: 'nuevo' } | { tipo: 'movimiento'; id: number };

/** Movimientos fijos: lo que se paga o descuenta a una persona todos los meses. */
@Component({
  selector: 'app-haberes-descuentos-container',
  imports: [
    IconoAccionComponent,
    AvisoBreveComponent,
    EstadoVacioComponent,
    FormsModule,
    MessageBoxComponent,
    PanelMovimientoFijoComponent,
    RouterLink,
    SearchSelectComponent,
    TablaMovimientosFijosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './haberes-descuentos-container.html',
  styleUrl: './haberes-descuentos-container.css',
})
export class HaberesDescuentosContainer implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly empleadosService = inject(EmpleadosService);
  private readonly servicio = inject(HaberesDescuentosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly cambiosMes = inject(CambiosMesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  /** Evita que la respuesta de una persona anterior pise a la elegida. */
  private consulta = 0;

  private readonly empleados = signal<readonly EmpleadoListado[]>([]);
  readonly conceptos = signal<readonly ConceptoListado[]>([]);
  readonly contratos = signal<readonly ContratoResumenPersona[]>([]);
  readonly filas = signal<FilaGridHaberDescuento[]>([]);
  readonly personaId = signal<number | null>(null);
  readonly cargandoEmpleados = signal(false);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly errorEmpleados = signal('');
  readonly errorCarga = signal('');
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly porTerminar = signal<FilaGridHaberDescuento | null>(null);
  readonly errorTerminar = signal('');

  readonly puedeEditar = computed(() => this.permisos.permisosModulos().movimientos.editar);
  readonly puedeVerConceptos = computed(() => this.permisos.permisosModulos().conceptos.ver);
  readonly desdeInicial = computed(() => primerDiaSqlDesdeYm(this.periodoActivo.periodoYm()));
  readonly opcionesPersona = computed((): SearchSelectOption<number>[] =>
    this.empleados().map(({ id, nombre, rut }) => ({ value: id, label: `${nombre} · ${rut}` })),
  );
  readonly persona = computed(
    () => this.empleados().find(({ id }) => id === this.personaId()) ?? null,
  );
  readonly movimientoAbierto = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'movimiento'
      ? (this.filas().find(({ idAsignacion }) => idAsignacion === panel.id) ?? null)
      : null;
  });
  readonly panelVisible = computed(
    () => this.panel()?.tipo === 'nuevo' || !!this.movimientoAbierto(),
  );

  constructor() {
    bindShellPageContext(this.destroyRef, () => ({
      breadcrumbs: [
        { label: 'Movimientos', path: '/remuneraciones/novedades-mensuales' },
        { label: 'Movimientos fijos' },
        { label: this.periodoActivo.etiqueta() },
      ],
      mes: mesDeTrabajo(this.periodoActivo, this.guardando()),
    }));

    // El estado de cada movimiento depende del mes elegido.
    effect(() => {
      this.personaId();
      this.periodoActivo.periodoYm();
      untracked(() => {
        this.panel.set(null);
        this.porTerminar.set(null);
        this.filas.set([]);
        void this.cargarPersona();
      });
    });
  }

  ngOnInit(): void {
    void this.cargarEmpleados();
    void this.cargarConceptos();
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = Number(params.get('persona'));
      const valida = Number.isInteger(id) && id > 0;
      this.personaId.set(valida ? id : null);
      // Después del efecto que cierra el panel al cambiar de persona.
      if (valida && params.get('accion') === 'registrar') {
        setTimeout(() => this.registrarDesdeEnlace());
      }
    });
  }

  elegirPersona(id: number | null): void {
    this.personaId.set(id);
    this.cambiarEnlace({ persona: id, accion: null });
  }

  async recargar(): Promise<void> {
    await Promise.all([this.cargarEmpleados(), this.cargarConceptos(), this.cargarPersona()]);
  }

  async cargarEmpleados(): Promise<void> {
    this.cargandoEmpleados.set(true);
    this.errorEmpleados.set('');
    try {
      this.empleados.set(await this.empleadosService.listar());
    } catch (error: unknown) {
      this.errorEmpleados.set(mensajeErrorParaUsuario(error, 'cargar los trabajadores'));
    } finally {
      this.cargandoEmpleados.set(false);
    }
  }

  registrar(): void {
    if (this.puedeEditar() && this.personaId()) this.mostrar({ tipo: 'nuevo' });
  }

  abrir(fila: FilaGridHaberDescuento): void {
    this.mostrar({ tipo: 'movimiento', id: fila.idAsignacion });
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  async guardar(formulario: FormularioMovimientoFijo): Promise<void> {
    const idPersona = this.personaId();
    if (!idPersona || !this.puedeEditar() || this.guardando()) return;
    const movimiento = this.movimientoAbierto();
    const naturaleza =
      this.conceptos().find(({ idConcepto }) => idConcepto === formulario.idConcepto)?.naturaleza ??
      movimiento?.naturalezaConcepto ??
      null;
    const contratos = this.contratos();
    // Con un solo contrato no se pregunta: el movimiento nuevo queda en ese.
    const idContrato =
      !movimiento && contratos.length === 1 ? contratos[0].idContrato : formulario.idContrato;
    const datos = asignacionDesdeMovimientoFijo(
      { ...formulario, idContrato },
      idPersona,
      naturaleza,
    );

    this.guardando.set(true);
    this.errorPanel.set('');
    try {
      if (movimiento) await this.servicio.actualizar(movimiento.idAsignacion, datos);
      else await this.servicio.crear(datos);
      this.panel.set(null);
      await this.guardado(
        movimiento ? 'Movimiento fijo actualizado' : 'Movimiento fijo registrado',
      );
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, 'guardar el movimiento fijo'));
    } finally {
      this.guardando.set(false);
    }
  }

  pedirTerminar(fila: FilaGridHaberDescuento): void {
    if (!this.puedeEditar() || !esOperativa(fila)) return;
    this.errorTerminar.set('');
    this.porTerminar.set(fila);
  }

  cancelarTerminar(): void {
    if (!this.guardando()) this.porTerminar.set(null);
  }

  async terminar(): Promise<void> {
    const fila = this.porTerminar();
    if (!fila || this.guardando()) return;
    this.guardando.set(true);
    this.errorTerminar.set('');
    try {
      await this.servicio.cerrarAsignacion(fila.idAsignacion);
      this.porTerminar.set(null);
      await this.guardado('Movimiento fijo terminado');
    } catch (error: unknown) {
      this.errorTerminar.set(mensajeErrorParaUsuario(error, 'terminar el movimiento fijo'));
    } finally {
      this.guardando.set(false);
    }
  }

  /** `cargarPersona` no lanza: un fallo al releer no se confunde con uno al guardar. */
  private async guardado(aviso: string): Promise<void> {
    this.avisoBreve.set(aviso);
    this.cambiosMes.avisar();
    await this.cargarPersona();
  }

  private async cargarConceptos(): Promise<void> {
    try {
      this.conceptos.set(await this.servicio.listarConceptos(this.fechaDelMes()));
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorParaUsuario(error, 'cargar los conceptos'));
    }
  }

  private async cargarPersona(): Promise<void> {
    const consulta = ++this.consulta;
    const idPersona = this.personaId();
    this.errorCarga.set('');
    if (!idPersona) {
      this.contratos.set([]);
      this.cargando.set(false);
      return;
    }
    this.cargando.set(true);
    try {
      const [contratos, asignaciones] = await Promise.all([
        this.servicio.listarContratosPersona(idPersona),
        this.servicio.listarPorPersona(idPersona, this.fechaDelMes()),
      ]);
      if (consulta !== this.consulta) return;
      this.contratos.set(contratos);
      this.filas.set(aFilasGridHaberDescuento(asignaciones));
    } catch (error: unknown) {
      if (consulta !== this.consulta) return;
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los movimientos fijos'));
    } finally {
      if (consulta === this.consulta) this.cargando.set(false);
    }
  }

  private registrarDesdeEnlace(): void {
    this.cambiarEnlace({ accion: null });
    this.registrar();
  }

  private mostrar(panel: PanelAbierto): void {
    this.errorPanel.set('');
    this.panel.set(panel);
    if (!this.conceptos().length) void this.cargarConceptos();
  }

  private cambiarEnlace(queryParams: Record<string, number | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private fechaDelMes(): Date {
    return new Date(`${this.periodoActivo.periodoYm()}-01T00:00:00`);
  }
}
