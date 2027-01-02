import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { List } from 'lucide-angular/src/icons';

import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import { sumarDias } from '../../../../shared/dominio/feriados';
import {
  presentarCalendario,
  type DiaPlazos,
} from '../../presenters/calendario-vencimientos.presenter';
import { construirCinta } from '../../presenters/cinta-vencimientos.presenter';
import type { GrupoPlazos } from '../../presenters/grupos-plazos.presenter';
import type { FilaVencimiento } from '../../presenters/vencimientos-vista.presenter';
import { diasEntre, moverPeriodo } from '../../rules/vencimientos.rules';
import { CintaDiasComponent } from '../cinta-dias/cinta-dias.component';
import { GruposPlazosComponent } from '../grupos-plazos/grupos-plazos.component';
import { TablaAtrasosComponent } from '../tabla-atrasos/tabla-atrasos.component';
import { trazoHilo, trazoAtraso } from './hilos-calendario.util';

const DIAS_A_LA_VISTA = 35;
const DIA_MINIMO = 24;
/** Cuántas fechas lista «Después»; en celular, cuántas secciones. */
const FECHAS_DESPUES = 8;
const FECHAS_CELULAR = 30;
const GRUPOS_CELULAR = 4;
/** Alto de la parte donde los hilos doblan hacia su columna. */
const ALTO_HILOS = 36;
/** El hilo entra a cada columna por el centro de sus puntos. */
const SANGRIA_HILO = 8;

/** Plazos que se abren juntos en el panel. */
export interface PlazosJuntos {
  titulo: string;
  subtitulo: string;
  filas: readonly FilaVencimiento[];
}

interface Rieles {
  atraso: number | null;
  dia: number | null;
  despues: number | null;
}

const SIN_RIELES: Rieles = { atraso: null, dia: null, despues: null };

/**
 * Qué vence, cuándo y de quién. El calendario se corre y de cada día cuelga lo suyo; al elegir uno,
 * su hilo baja hasta los nombres. En celular el calendario va de pie, con una sección por fecha.
 */
@Component({
  selector: 'app-calendario-vencimientos',
  imports: [CintaDiasComponent, GruposPlazosComponent, LucideAngularModule, TablaAtrasosComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendario-vencimientos.component.html',
  styleUrls: ['../hilo-plazos.css', './calendario-vencimientos.component.css'],
  host: {
    '(scroll)': 'alBajar()',
    '(wheel)': 'mesPedido.set(null)',
    '(pointerdown)': 'mesPedido.set(null)',
    '(keydown)': 'alPulsar($event)',
  },
})
export class CalendarioVencimientosComponent {
  readonly filas = input.required<readonly FilaVencimiento[]>();
  readonly hoy = input.required<string>();
  readonly fallos = input<readonly string[]>([]);
  readonly conNomina = input(false);
  readonly soloConsulta = input(false);
  /** Día elegido; si ya no tiene nada pendiente, manda el que sigue. */
  readonly elegido = model<string | null>(null);
  readonly resolver = output<FilaVencimiento>();
  readonly verJuntos = output<PlazosJuntos>();
  readonly verLista = output<void>();

  readonly iconoLista = List;
  readonly altoHilos = ALTO_HILOS;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly cintaDias = viewChild(CintaDiasComponent);
  readonly pantalla = signal({ host: 1118, ventana: 1366 });
  readonly celular = computed(() => this.pantalla().ventana < 768);
  readonly margen = computed(() => (this.pantalla().ventana <= 1024 ? 16 : 28));
  readonly ancho = computed(() =>
    Math.max(DIA_MINIMO, Math.floor((this.pantalla().host - this.margen() * 2) / DIAS_A_LA_VISTA)),
  );

  readonly vista = computed(() => presentarCalendario(this.filas(), this.hoy(), this.fallos()));
  readonly cinta = computed(() =>
    construirCinta(this.filas(), this.hoy(), this.conNomina() && !this.fallos().length),
  );
  readonly dia = computed((): DiaPlazos | null => {
    const { dias } = this.vista();
    const elegido = this.elegido() ?? '';
    return dias.find(({ fecha }) => fecha >= elegido) ?? dias[dias.length - 1] ?? null;
  });
  readonly despues = computed(() => {
    const dia = this.dia();
    const dias = dia ? this.vista().dias.filter(({ fecha }) => fecha > dia.fecha) : [];
    const plazos = dias.reduce((suma, { filas }) => suma + filas.length, 0);
    const ultimo = dias[dias.length - 1];
    return {
      dias: dias.slice(0, FECHAS_DESPUES),
      ocultos: Math.max(0, dias.length - FECHAS_DESPUES),
      cuando: ultimo
        ? `${plazos === 1 ? '1 plazo' : `${plazos.toLocaleString('es-CL')} plazos`} hasta el ${ultimo.titulo.replace(/^\S+ /, '')}`
        : 'Nada más por ahora',
    };
  });
  /** En tableta «Después» baja a su propia fila y no le llega un hilo. */
  private readonly despuesAbajo = computed(
    () => this.pantalla().ventana <= 1024 && this.vista().atrasos !== null,
  );
  readonly siguiente = computed(() =>
    this.despuesAbajo() ? null : (this.despues().dias[0]?.fecha ?? null),
  );
  readonly inicio = computed(() => {
    const fecha = this.dia()?.fecha ?? '';
    const aLaVista = diasEntre(this.hoy(), fecha || this.hoy()) < DIAS_A_LA_VISTA - 2;
    return aLaVista ? this.hoy() : sumarDias(fecha, -3);
  });

  /** Las secciones del celular, con los días vacíos que hay antes de cada una. */
  readonly secciones = computed(() => {
    let anterior = this.hoy();
    return this.vista()
      .dias.slice(0, FECHAS_CELULAR)
      .map((dia, i) => {
        const vacios = diasEntre(anterior, dia.fecha) - 1;
        anterior = dia.fecha;
        return {
          dia,
          primera: i === 0,
          saltos: Math.min(20, Math.max(dia.esHoy ? 0 : 1, vacios)),
          grupos: dia.grupos.slice(0, GRUPOS_CELULAR),
          conPanel: dia.conPanel || dia.grupos.length > GRUPOS_CELULAR,
        };
      });
  });
  readonly masFechas = computed(() => this.vista().dias.length > FECHAS_CELULAR);
  private readonly seccionArriba = signal<string | null>(null);

  private readonly rieles = signal<Rieles>(SIN_RIELES);
  readonly hilos = computed(() => {
    const { atraso, dia, despues } = this.rieles();
    const cinta = this.cintaDias();
    const fechaDia = this.dia()?.fecha;
    const siguiente = this.siguiente();
    const ancho = this.pantalla().host;
    // Una fecha fuera de la vista no tira hilo: el título ya dice cuál es.
    const x = (fecha: string | null | undefined) => {
      const valor = cinta && fecha ? cinta.xDe(fecha) : -1;
      return valor > 0 && valor < ancho ? valor : null;
    };
    const xDia = x(fechaDia);
    const xDespues = x(siguiente);
    const haciaIzquierda = xDia !== null && dia !== null && xDia > dia;
    return {
      atraso: atraso === null ? null : trazoAtraso(atraso, ALTO_HILOS),
      despues:
        despues === null || xDespues === null
          ? null
          : trazoHilo(xDespues, despues, haciaIzquierda ? 'bajo' : 'alto', ALTO_HILOS),
      dia:
        dia === null || xDia === null
          ? null
          : {
              id: fechaDia,
              d: trazoHilo(xDia, dia, haciaIzquierda ? 'alto' : 'bajo', ALTO_HILOS),
            },
    };
  });

  /**
   * El mes que se pidió con las flechas. Manda hasta que la persona mueva el calendario: la cinta
   * tarda en llegar, y al final de la página un mes puede no alcanzar a quedar arriba.
   */
  readonly mesPedido = signal<string | null>(null);
  /** Mes al comienzo de lo que se ve, para la cabecera. */
  private readonly periodo = computed(
    () =>
      this.mesPedido() ??
      (this.celular()
        ? (this.seccionArriba() ?? this.hoy())
        : (this.cintaDias()?.primera() ?? this.hoy())
      ).slice(0, 7),
  );
  readonly mes = computed(() => formatearPeriodo(this.periodo()));
  readonly puedeRetroceder = computed(() =>
    this.celular() ? this.periodo() > this.hoy().slice(0, 7) : !this.cintaDias()?.alComienzo(),
  );
  readonly puedeAvanzar = computed(() => {
    if (!this.celular()) return !this.cintaDias()?.alFinal();
    const secciones = this.secciones();
    const ultima = secciones[secciones.length - 1]?.dia.fecha ?? this.hoy();
    return this.periodo() < ultima.slice(0, 7);
  });
  /** «Hoy» quedó fuera del comienzo de la vista. */
  readonly lejosDeHoy = computed(() => {
    const primera = this.cintaDias()?.primera();
    return !this.celular() && !!primera && Math.abs(diasEntre(primera, this.hoy())) > 2;
  });

  constructor() {
    if (typeof ResizeObserver !== 'undefined') {
      const observador = new ResizeObserver(() => this.medir());
      observador.observe(this.host);
      inject(DestroyRef).onDestroy(() => observador.disconnect());
    }
    afterRenderEffect(() => {
      this.vista();
      this.dia();
      this.pantalla();
      this.rieles.set(this.celular() ? SIN_RIELES : this.medirRieles());
    });
    // En celular, lo elegido antes (en la lista o al crear un recordatorio) queda a la vista.
    afterNextRender(() => {
      this.medir();
      const elegido = this.elegido();
      if (elegido) this.mostrar(elegido);
    });
  }

  /** Lleva la vista a un día y lo destaca. */
  mostrar(fecha: string): void {
    this.mesPedido.set(null);
    this.elegido.set(fecha);
    afterNextRender(
      () => {
        if (this.celular()) {
          const seccion = this.host.querySelector(`[data-seccion="${fecha}"]`);
          seccion?.scrollIntoView?.({ block: 'center' });
        } else {
          this.cintaDias()?.aLaVista(fecha);
        }
      },
      { injector: this.injector },
    );
  }

  elegir(fecha: string): void {
    this.mesPedido.set(null);
    if (fecha < this.hoy()) {
      this.senalarAtraso(fecha);
      return;
    }
    this.elegido.set(fecha);
    this.cintaDias()?.aLaVista(fecha);
  }

  /** Desde «Después»: la fila que se apretó ya no está, así que el foco sigue al día. */
  elegirDespues(fecha: string): void {
    this.elegir(fecha);
    afterNextRender(
      () =>
        this.host
          .querySelector<HTMLElement>('[data-columna="dia"] .rotulo')
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  volverAHoy(): void {
    this.mesPedido.set(null);
    this.elegido.set(null);
    this.cintaDias()?.irA(this.hoy());
  }

  cambiarMes(paso: 1 | -1): void {
    if (this.celular()) this.cambiarMesCelular(paso);
    else this.cambiarMesCinta(paso);
  }

  abrir(grupo: GrupoPlazos, subtitulo: string): void {
    if (grupo.filas.length === 1) this.resolver.emit(grupo.filas[0]);
    else this.verJuntos.emit({ titulo: grupo.titulo, subtitulo, filas: grupo.filas });
  }

  verDia(dia: DiaPlazos): void {
    const subtitulo = `${dia.titulo}, ${dia.cuando.toLowerCase()}`;
    this.verJuntos.emit({ titulo: `${dia.filas.length} plazos`, subtitulo, filas: dia.filas });
  }

  alPulsar({ key }: KeyboardEvent): void {
    // AvPág y RePág en la cinta también piden un mes.
    if (this.celular() || !key.startsWith('Page')) this.mesPedido.set(null);
  }

  alBajar(): void {
    if (!this.celular()) return;
    const arriba = this.host.getBoundingClientRect().top + 24;
    let fecha: string | null = null;
    for (const seccion of this.host.querySelectorAll<HTMLElement>('[data-seccion]')) {
      if (seccion.getBoundingClientRect().top > arriba) break;
      fecha = seccion.dataset['seccion'] ?? null;
    }
    // Al final ya no se puede bajar más: manda la última fecha.
    const { scrollTop, clientHeight, scrollHeight } = this.host;
    if (scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 2) {
      const secciones = this.secciones();
      fecha = secciones[secciones.length - 1]?.dia.fecha ?? fecha;
    }
    this.seccionArriba.set(fecha);
  }

  /** Pasa al mes siguiente que tenga plazos; el mes en curso comienza arriba, en lo atrasado. */
  private cambiarMesCelular(paso: 1 | -1): void {
    const mesHoy = this.hoy().slice(0, 7);
    const actual = this.periodo();
    const meses = [...new Set(this.secciones().map(({ dia }) => dia.fecha.slice(0, 7)))];
    const destino =
      paso > 0
        ? meses.find((mes) => mes > actual)
        : (meses.filter((mes) => mes < actual).pop() ?? mesHoy);
    if (!destino) return;
    this.mesPedido.set(destino);
    if (destino <= mesHoy) this.host.scrollTo?.({ top: 0 });
    else {
      this.host.querySelector(`[data-seccion^="${destino}"]`)?.scrollIntoView?.({ block: 'start' });
    }
  }

  private cambiarMesCinta(paso: 1 | -1): void {
    const cinta = this.cintaDias();
    if (!cinta) return;
    const mesHoy = this.hoy().slice(0, 7);
    // A mitad de mes, retroceder vuelve primero a su comienzo. El mes en curso comienza hoy.
    const comienzo = (periodo: string) => (periodo === mesHoy ? this.hoy() : `${periodo}-01`);
    const actual = this.periodo();
    const aMitad = !this.mesPedido() && cinta.primera() > comienzo(actual);
    const pedido = paso < 0 && aMitad ? actual : moverPeriodo(actual, paso);
    const ultimo = cinta.ultimaPrimera().slice(0, 7);
    const destino = pedido > ultimo ? ultimo : pedido;
    const conPlazos = this.vista().dias.find(({ fecha }) => fecha.slice(0, 7) === destino);
    if (conPlazos) this.elegido.set(conPlazos.fecha);
    this.mesPedido.set(destino);
    cinta.irA(comienzo(destino));
  }

  /** Un día vencido no se elige: su detalle ya está a la izquierda. Se marca y recibe el foco. */
  private senalarAtraso(fecha: string): void {
    const atrasos = this.vista().atrasos;
    const grupo = atrasos?.grupos.find(({ filas }) => filas.some((fila) => fila.fecha === fecha));
    const elemento =
      this.host.querySelector<HTMLElement>(`[data-fecha="${fecha}"]`) ??
      (grupo && this.host.querySelector<HTMLElement>(`[data-clave="${grupo.clave}"] button`));
    if (!elemento) {
      const filas = this.filas().filter((fila) => !fila.listo && fila.fecha === fecha);
      this.verJuntos.emit({ titulo: 'Ya vencieron', subtitulo: '', filas });
      return;
    }
    elemento.focus({ preventScroll: true });
    elemento.scrollIntoView?.({ block: 'nearest' });
    elemento.classList.remove('aqui');
    void elemento.offsetWidth;
    elemento.classList.add('aqui');
  }

  private medir(): void {
    const host = Math.round(this.host.getBoundingClientRect().width);
    if (!host) return;
    const actual = this.pantalla();
    const ventana = window.innerWidth;
    if (actual.host !== host || actual.ventana !== ventana) this.pantalla.set({ host, ventana });
  }

  private medirRieles(): Rieles {
    const origen = this.host.getBoundingClientRect().left;
    const riel = (columna: string): number | null => {
      const elemento = this.host.querySelector(`[data-columna="${columna}"]`);
      if (!elemento) return null;
      return Math.round(elemento.getBoundingClientRect().left - origen) + SANGRIA_HILO;
    };
    return {
      atraso: riel('atraso'),
      dia: riel('dia'),
      despues: this.siguiente() ? riel('despues') : null,
    };
  }
}
