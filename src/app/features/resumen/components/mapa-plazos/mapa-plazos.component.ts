import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Check, ChevronRight, RefreshCw } from 'lucide-angular/src/icons';

import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';
import { DIAS_REGLA } from '../../../../shared/components/ui/regla-dias/regla-dias.rules';
import { esDiaHabil, sumarDias } from '../../../../shared/dominio/feriados';
import { formatearClp } from '../../../../shared/dominio/moneda';
import {
  comoOrden,
  enMinuscula,
  queEsLaLinea,
  type GrupoHilo,
  type HitoCalendario,
  type TareaHilo,
} from '../../rules/resumen-hilos.rules';

const MES_CORTO = new Intl.DateTimeFormat('es-CL', { month: 'short', timeZone: 'UTC' });
const DIA_LARGO = new Intl.DateTimeFormat('es-CL', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
/** Dos nombres de plazo a menos píxeles que esto se topan: se escribe solo el primero. */
const PX_ENTRE_NOMBRES = 60;
/** El hilo entra a cada grupo por el centro de sus puntos. */
const SANGRIA_HILO = 8;

interface Trazo {
  id: string;
  texto: string;
  d: string;
  tipo: 'normal' | 'elegido' | 'atraso';
}

/**
 * Los próximos 35 días y, colgando de cada plazo, lo que falta para cumplirlo. Punto lleno: se puede
 * hacer hoy. Punto hueco: espera a otra tarea.
 */
@Component({
  selector: 'app-mapa-plazos',
  imports: [IconoAccionComponent, LucideAngularModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mapa-plazos.component.html',
  styleUrl: './mapa-plazos.component.css',
  host: { '[class.vertical]': 'vertical()', '[style.--dia.px]': 'ancho()' },
})
export class MapaPlazosComponent {
  readonly hoy = input.required<string>();
  /** `null` mientras se leen. */
  readonly grupos = input.required<readonly GrupoHilo[] | null>();
  readonly hitos = input<readonly HitoCalendario[]>([]);
  /** Días con algún recordatorio. */
  readonly diasConAviso = input<ReadonlySet<string>>(new Set());
  /** No se pudo leer el calendario. */
  readonly error = input(false);
  readonly soloConsulta = input(false);
  readonly reintentarCalendario = output<void>();
  readonly reintentar = output<void>();
  readonly abrirDia = output<string>();

  readonly flecha = ChevronRight;
  readonly visto = Check;
  readonly refrescar = RefreshCw;
  readonly formatearClp = formatearClp;
  readonly comoOrden = comoOrden;
  readonly queEsLaLinea = queEsLaLinea;
  readonly antesFalta = ({ titulo }: TareaHilo): string => `Antes falta ${enMinuscula(titulo)}.`;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly caja = viewChild<ElementRef<HTMLElement>>('caja');
  private readonly pantalla = signal({ host: 1118, ventana: 1366 });
  readonly margen = computed(() => (this.pantalla().ventana < 768 ? 16 : 28));
  /** Ancho entero de un día, para que cada línea caiga en un píxel exacto. */
  readonly ancho = computed(() =>
    Math.max(1, Math.floor((this.pantalla().host - this.margen() * 2) / DIAS_REGLA)),
  );
  /** Con poco ancho los grupos bajan uno tras otro por un solo hilo. */
  readonly vertical = computed(() => {
    const { ventana } = this.pantalla();
    return ventana < 768 || (ventana <= 1024 && (this.grupos()?.length ?? 0) > 3);
  });
  readonly columnas = computed(() => {
    const cuantos = this.grupos()?.length ?? 3;
    if (this.vertical() || cuantos < 2) return 'minmax(0, 1fr)';
    return `minmax(0, 1.4fr) repeat(${cuantos - 1}, minmax(0, 1fr))`;
  });

  /** Se conserva lo elegido mientras siga existiendo; si no, manda lo primero que se puede hacer. */
  readonly elegido = linkedSignal<readonly GrupoHilo[] | null, string | null>({
    source: this.grupos,
    computation: (grupos, previo) => {
      if (!grupos?.length) return null;
      if (previo?.value && grupos.some(({ id }) => id === previo.value)) return previo.value;
      return (grupos.find(({ listas }) => listas.some((t) => !t.falla)) ?? grupos[0]).id;
    },
  });
  readonly tramo = computed(() => {
    const hito = this.hitos().find(({ grupo }) => grupo !== null && grupo === this.elegido());
    return hito ? (hito.columna + 1) / DIAS_REGLA : 0;
  });
  readonly dias = computed(() => {
    const hoy = this.hoy();
    const fin = this.tramo() * DIAS_REGLA;
    const hitos = new Map(this.hitos().map((hito) => [hito.columna, hito]));
    let ultimo = -Infinity;
    return Array.from({ length: DIAS_REGLA }, (_, i) => {
      const fecha = sumarDias(hoy, i);
      const numero = Number(fecha.slice(8));
      const hito = hitos.get(i) ?? null;
      const conNombre = hito !== null && i > 0 && (i - ultimo) * this.ancho() >= PX_ENTRE_NOMBRES;
      if (conNombre) ultimo = i;
      const mes = numero === 1 ? MES_CORTO.format(new Date(fecha)).replace('.', '') : '';
      return {
        fecha,
        numero,
        hito,
        conNombre,
        pie: i === 0 ? 'hoy' : mes,
        nombre: DIA_LARGO.format(new Date(fecha)),
        libre: !esDiaHabil(fecha),
        enTramo: i > 0 && i < fin,
        aviso: this.diasConAviso().has(fecha),
      };
    });
  });
  readonly trazos = signal<readonly Trazo[]>([]);
  /** El alto solo crece: elegir otro plazo no hace saltar lo de abajo. */
  readonly altoReservado = signal(0);

  constructor() {
    if (typeof ResizeObserver !== 'undefined') {
      const observador = new ResizeObserver(() => this.medir());
      observador.observe(this.host);
      inject(DestroyRef).onDestroy(() => observador.disconnect());
    }
    let medido: unknown[] = [];
    afterRenderEffect(() => {
      const grupos = this.grupos();
      const elegido = this.elegido();
      const ancho = this.ancho();
      const vertical = this.vertical();
      const caja = this.caja()?.nativeElement;
      if (!caja || !grupos || this.error()) {
        this.trazos.set([]);
        return;
      }
      if (medido[0] !== grupos || medido[1] !== ancho || medido[2] !== vertical) {
        medido = [grupos, ancho, vertical];
        caja.style.minHeight = '';
        this.altoReservado.set(0);
      }
      if (!vertical) this.altoReservado.update((alto) => Math.max(alto, caja.offsetHeight));
      this.trazos.set(this.dibujar(caja, grupos, elegido, ancho, vertical));
    });
  }

  elegir(id: string | null): void {
    if (id) this.elegido.set(id);
  }

  /** La tarea que manda en el grupo elegido va grande; el resto, en filas. */
  lider(grupo: GrupoHilo): TareaHilo | null {
    if (grupo.id !== this.elegido()) return null;
    return grupo.listas.find((tarea) => !tarea.falla && !tarea.partes) ?? grupo.espera;
  }

  resto(grupo: GrupoHilo): TareaHilo[] {
    const lider = this.lider(grupo);
    return [...grupo.listas, ...(grupo.espera ? [grupo.espera] : [])].filter(
      (tarea) => tarea !== lider,
    );
  }

  private medir(): void {
    const host = Math.round(this.host.getBoundingClientRect().width);
    if (!host) return;
    const actual = this.pantalla();
    const ventana = window.innerWidth;
    if (actual.host !== host || actual.ventana !== ventana) this.pantalla.set({ host, ventana });
  }

  private dibujar(
    caja: HTMLElement,
    grupos: readonly GrupoHilo[],
    elegido: string | null,
    ancho: number,
    vertical: boolean,
  ): Trazo[] {
    const alto = this.pantalla().ventana < 768 ? 24 : this.pantalla().ventana <= 1024 ? 40 : 32;
    const origen = caja.getBoundingClientRect().left;
    const columnas = new Map(this.hitos().map(({ fecha, columna }) => [fecha, columna]));
    return [...caja.querySelectorAll<HTMLElement>('[data-grupo]')]
      .flatMap((elemento, i): Trazo[] => {
        const grupo = grupos[i];
        if (!grupo || (vertical && i > 0)) return [];
        const texto = queEsLaLinea(grupo);
        const x = Math.round(elemento.getBoundingClientRect().left - origen) + SANGRIA_HILO;
        if (grupo.tipo === 'atraso') {
          return [{ id: grupo.id, texto, tipo: 'atraso', d: `M0 6C${x} 6 ${x} 6 ${x} ${alto}` }];
        }
        const dia = grupo.fecha ? columnas.get(grupo.fecha) : undefined;
        if (dia === undefined) return [];
        const desde = this.margen() + dia * ancho + Math.round(ancho / 2);
        return [
          {
            id: grupo.id,
            texto,
            tipo: grupo.id === elegido ? 'elegido' : 'normal',
            d: `M${desde} 0C${desde} ${alto * 0.7} ${x} ${alto * 0.3} ${x} ${alto}`,
          },
        ];
      })
      .sort((a, b) => Number(a.tipo === 'elegido') - Number(b.tipo === 'elegido'));
  }
}
