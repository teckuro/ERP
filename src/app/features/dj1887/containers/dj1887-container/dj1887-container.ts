import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Sigma } from 'lucide-angular';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { LecturaEnTurno } from '../../../../core/services/lectura-en-turno';
import { bindShellPageContext } from '../../../../layout/shell-page-context.binding';
import type { ShellAviso, ShellPageContext } from '../../../../layout/shell-page-context.service';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { fechaLocalIso } from '../../../../shared/dominio/fecha';
import type { PestanaDeclaraciones } from '../../../declaraciones/models/declaracion-vista.model';
import { pestanasDeclaraciones } from '../../../declaraciones/rules/pestanas-declaraciones.rules';
import { textoVencimiento } from '../../../declaraciones/rules/vencimiento-declaracion.rules';
import { PanelDj1887Component } from '../../components/panel-dj1887/panel-dj1887.component';
import { TablaDj1887Component } from '../../components/tabla-dj1887/tabla-dj1887.component';
import type { DeclaracionDj } from '../../models/dj1887.model';
import {
  avisosDeTotales,
  bloquesTotales,
  bloquesTrabajador,
  filasDj,
  tituloAviso,
} from '../../presenters/dj1887-vista.presenter';
import { anioDeLaRuta, datosAnioDj, type AnioDj } from '../../rules/dj1887-anio.rules';
import {
  descargarArchivoDj1887,
  porCorregirDj,
  puedeDescargarDj,
} from '../../rules/dj1887-archivo.rules';
import { Dj1887Service } from '../../services/dj1887.service';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

const TOTALES = 'totales';

/** DJ 1887 de un año (`?anio=`): revisar por persona, ver los totales y descargar el archivo. */
@Component({
  selector: 'app-dj1887-container',
  imports: [
    IconoAccionComponent,
    AvisoBreveComponent,
    PanelDj1887Component,
    RouterLink,
    TablaDj1887Component,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dj1887-container.html',
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './dj1887-container.css',
  ],
})
export class Dj1887Container {
  private readonly servicio = inject(Dj1887Service);
  private readonly lecturas = inject(LecturaEnTurno);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly parametros = toSignal<Record<string, string | undefined>>(this.ruta.queryParams);

  readonly pestanaCambia = output<PestanaDeclaraciones>();

  readonly TOTALES = TOTALES;
  readonly hoy = fechaLocalIso(new Date());
  readonly declaracion = signal<DeclaracionDj | null>(null);
  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly avisoBreve = signal('');
  /** Clave de la persona abierta o `totales`. */
  readonly panel = signal<string | null>(null);
  /** Solo la respuesta de la última carga pedida sirve. */
  private turno = 0;

  readonly anio = computed(() => anioDeLaRuta(this.parametros()?.['anio'], this.hoy));
  private readonly datosAnio = computed(() => datosAnioDj(this.anio()));
  readonly pestanas = computed(() => pestanasDeclaraciones());
  readonly filas = computed(() => filasDj(this.declaracion()));
  readonly vacio = computed(() =>
    this.datosAnio()
      ? {
          titulo: `Sin rentas que declarar en ${this.anio()}`,
          detalle: 'Aparecen aquí cuando el año tiene nóminas con liquidaciones.',
        }
      : {
          titulo: `La declaración de ${this.anio()} no está disponible`,
          detalle: 'Faltan el plazo y los porcentajes de actualización que publica el SII.',
        },
  );
  readonly trabajador = computed(
    () => this.declaracion()?.trabajadores.find((t) => t.clave === this.panel()) ?? null,
  );
  readonly rutAbierto = computed(
    () => this.filas().find((fila) => fila.id === this.panel())?.rut ?? '',
  );
  readonly bloques = computed(() => {
    const declaracion = this.declaracion();
    const trabajador = this.trabajador();
    if (trabajador) return bloquesTrabajador(trabajador, this.anio());
    return declaracion ? bloquesTotales(declaracion) : [];
  });
  readonly avisosTotales = computed(() => {
    const declaracion = this.declaracion();
    return declaracion ? avisosDeTotales(declaracion) : [];
  });
  readonly subtituloTotales = computed(
    () => `Año tributario ${this.datosAnio()?.anioTributario ?? ''}`,
  );
  readonly puedeDescargar = computed(() => puedeDescargarDj(this.declaracion()));
  readonly puedeVerFicha = computed(() => this.permisos.permisosModulos().empleados.ver);

  constructor() {
    bindShellPageContext(inject(DestroyRef), () => this.contextoShell());
    effect(() => {
      this.anio();
      untracked(() => void this.cargar());
    });
  }

  async cargar(): Promise<void> {
    const turno = ++this.turno;
    const datos = this.datosAnio();
    this.panel.set(null);
    this.declaracion.set(null);
    this.errorCarga.set('');
    this.cargando.set(!!datos);
    if (!datos) return;
    await this.lecturas.pedir(() => this.leer(turno, datos));
  }

  private async leer(turno: number, datos: AnioDj): Promise<void> {
    if (turno !== this.turno) return;
    try {
      const declaracion = await this.servicio.preparar(datos, this.hoy);
      if (turno === this.turno) this.declaracion.set(declaracion);
    } catch (error: unknown) {
      if (turno === this.turno) {
        this.errorCarga.set(mensajeErrorParaUsuario(error, 'preparar la DJ 1887'));
      }
    } finally {
      if (turno === this.turno) this.cargando.set(false);
    }
  }

  descargar(): void {
    const declaracion = this.declaracion();
    const datos = this.datosAnio();
    if (!datos || !puedeDescargarDj(declaracion)) return;
    descargarArchivoDj1887(declaracion, datos.anioTributario);
    this.avisoBreve.set('Archivo descargado');
  }

  private irAlAnio(anio: number): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { anio },
      queryParamsHandling: 'merge',
    });
  }

  private contextoShell(): ShellPageContext {
    const anio = this.anio();
    const etiqueta = `Año ${anio}`;
    return {
      breadcrumbs: [
        { label: 'Proceso del mes', path: '/remuneraciones/nominas' },
        { label: 'Declaraciones' },
        { label: etiqueta },
      ],
      mes: {
        etiqueta,
        anterior: () => this.irAlAnio(anio - 1),
        siguiente: () => this.irAlAnio(anio + 1),
      },
      iconos: this.filas().length
        ? [
            {
              id: 'totales',
              label: 'Ver los totales y descargar el archivo',
              icono: Sigma,
              ejecutar: () => this.panel.set(TOTALES),
            },
          ]
        : [],
      aviso: this.avisoShell(),
    };
  }

  private avisoShell(): ShellAviso | null | undefined {
    const datos = this.datosAnio();
    const declaracion = this.declaracion();
    if (!datos || !declaracion) return undefined;
    if (!this.filas().length) return null;
    const pendientes = porCorregirDj(declaracion);
    return {
      contexto: `${textoVencimiento(datos.vence, this.hoy)} de ${datos.anioTributario}`,
      titulo: tituloAviso(pendientes.length),
      cantidad: pendientes.length || undefined,
      accion: pendientes.length
        ? { label: 'Corregir', ejecutar: () => this.panel.set(pendientes[0].clave) }
        : { label: 'Ver totales y descargar', ejecutar: () => this.panel.set(TOTALES) },
    };
  }
}
