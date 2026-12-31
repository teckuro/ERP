import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  linkedSignal,
  OnDestroy,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  LucideAngularModule,
  SearchIcon,
  XIcon,
} from 'lucide-angular';

import { retenerFoco } from '../feedback/trampa-foco.util';
import { CalendarInputComponent } from '../forms/calendar-input/calendar-input.component';
import {
  type AnalisisFilas,
  cantidadDe,
  claveRango,
  type Coincide,
  comoLista,
  comoRango,
  conElegidas,
  contarOpciones,
  errorDeRango,
  esBusqueda,
  esRango,
  filtroPuesto,
  miles,
  normalizar,
  type OpcionFiltro,
  textoFiltro,
  type ValoresFiltro,
} from './data-grid-filtros.rules';
import type {
  DataGridDateRangeValue,
  DataGridFilter,
  DataGridFilterValue,
  DataGridResumenServidor,
  DataGridSustantivo,
} from './data-grid.types';
import { IconoAccionComponent } from '../primitives/icono-accion/icono-accion.component';

let siguienteId = 0;
const POR_TURNOS = '(max-width: 767px)';
const TACTIL = '(pointer: coarse)';

function medio(consulta: string): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(consulta).matches;
}

/**
 * Panel de filtros de la grilla: a la izquierda los filtros por tema, a la derecha las opciones
 * con su cantidad. Se aplica al marcar. En celular los dos lados se muestran por turnos.
 */
@Component({
  selector: 'app-grid-panel-filtros',
  imports: [IconoAccionComponent, FormsModule, LucideAngularModule, CalendarInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'dialog',
    'aria-modal': 'true',
    tabindex: '-1',
    '[attr.aria-labelledby]': 'idTitulo',
    '(document:keydown.escape)': 'alPulsarEscape($event)',
    '(document:pointerdown)': 'alTocarFuera($event)',
  },
  templateUrl: './data-grid-panel-filtros.component.html',
  styleUrl: './data-grid-panel-filtros.component.css',
})
export class DataGridPanelFiltrosComponent<T> implements AfterViewInit, OnDestroy {
  readonly filtros = input.required<readonly DataGridFilter<T>[]>();
  readonly valores = input.required<ValoresFiltro>();
  readonly opciones = input.required<ReadonlyMap<string, readonly OpcionFiltro[]>>();
  /** `null` en modo servidor: las opciones van sin cantidad. */
  readonly analisis = input<AnalisisFilas<T> | null>(null);
  /** Cantidades que ya contó el servidor, por filtro y opción. */
  readonly cuentasServidor = input<DataGridResumenServidor['cuentas'] | null>(null);
  readonly coincide = input.required<Coincide<T>>();
  readonly fechaMaxima = input.required<(filter: DataGridFilter<T>) => string>();
  readonly total = input.required<number>();
  readonly cargando = input(false);
  readonly nombre = input.required<DataGridSustantivo>();
  /** Filtro en que se abre. Un objeto nuevo vuelve a llevar allí aunque sea el mismo. */
  readonly abrirEn = input.required<{ id: string | null }>();

  readonly cambiar = output<{ id: string; valor: DataGridFilterValue }>();
  readonly quitarTodos = output<void>();
  readonly cerrar = output<void>();

  readonly equis = XIcon;
  readonly lupa = SearchIcon;
  readonly derecha = ChevronRightIcon;
  readonly izquierda = ChevronLeftIcon;
  readonly bordes = [
    { id: 'from', label: 'Desde' },
    { id: 'to', label: 'Hasta' },
  ] as const;
  readonly esRango = esRango;
  readonly esBusqueda = esBusqueda;
  private readonly numero = siguienteId++;
  readonly idTitulo = `grid-filtros-${this.numero}`;
  readonly idFiltro = `grid-filtro-${this.numero}`;
  readonly idError = `grid-filtro-error-${this.numero}`;

  readonly busca = signal('');
  readonly actual = linkedSignal(() => {
    const pedido = this.abrirEn().id;
    return untracked(() => {
      const lista = this.filtros();
      const primero = lista.find((f) => filtroPuesto(this.valores()[f.id])) ?? lista[0];
      return pedido ?? primero?.id ?? '';
    });
  });
  /** En celular, si se ven las opciones en vez de la lista. */
  readonly dentro = linkedSignal(() => this.abrirEn().id !== null);
  readonly buscaOpcion = linkedSignal({ source: this.actual, computation: () => '' });

  readonly filtro = computed(() => this.filtros().find((f) => f.id === this.actual()));
  readonly puesto = computed(() => filtroPuesto(this.valores()[this.actual()]));
  readonly algunoPuesto = computed(() =>
    this.filtros().some((f) => filtroPuesto(this.valores()[f.id])),
  );
  readonly conCantidades = computed(
    () => this.analisis() !== null || this.cuentasServidor() !== null,
  );
  readonly texto = computed(() => {
    const valor = this.valores()[this.actual()];
    return typeof valor === 'string' ? valor : '';
  });

  /** Cada filtro se cuenta una sola vez por cambio, y solo si se está viendo. */
  private readonly cuentas = computed(() => {
    const analisis = this.analisis();
    const delServidor = this.cuentasServidor();
    const opciones = this.opciones();
    const listas = new Map<string, ReadonlyMap<string, number>>();
    return (f: DataGridFilter<T>): ReadonlyMap<string, number> => {
      if (delServidor) return new Map(Object.entries(delServidor[f.id] ?? {}));
      if (!analisis) return new Map();
      let cuenta = listas.get(f.id);
      if (!cuenta) {
        cuenta = contarOpciones(f, opciones.get(f.id) ?? [], analisis, this.coincide());
        listas.set(f.id, cuenta);
      }
      return cuenta;
    };
  });

  readonly grupos = computed(() => {
    const buscado = normalizar(this.busca());
    const conTemas = this.filtros().some((f) => f.tema);
    const grupos = new Map<string, ReturnType<typeof this.itemDeLista>[]>();
    for (const f of this.filtros()) {
      const item = this.itemDeLista(f, buscado);
      if (buscado && !item.opciones.length && !normalizar(f.label).includes(buscado)) continue;
      const tema = f.tema ?? (conTemas ? 'Otros' : '');
      grupos.set(tema, [...(grupos.get(tema) ?? []), item]);
    }
    return [...grupos].map(([tema, filtros]) => ({ tema, filtros }));
  });
  /** La lista es una sola parada de Tab: el elegido o, si no está, el primero. */
  readonly conFoco = computed(() => {
    const ids = this.grupos().flatMap((g) => g.filtros.map((item) => item.filtro.id));
    return ids.includes(this.actual()) ? this.actual() : (ids[0] ?? '');
  });

  readonly todas = computed(() => this.opciones().get(this.actual()) ?? []);
  readonly encontradas = computed(() => {
    const f = this.filtro();
    const buscado = normalizar(this.buscaOpcion());
    return f ? this.vistaOpciones(f, buscado) : [];
  });
  readonly rangos = computed(() => {
    const f = this.filtro();
    if (!f) return [];
    const puesto = comoRango(this.valores()[f.id]);
    return (f.rangos ?? []).map(({ label, from, to }, i) => {
      const n = this.cuentas()(f).get(claveRango(i)) ?? 0;
      return {
        clave: claveRango(i),
        label,
        n,
        cantidad: miles(n),
        valor: { from, to },
        elegido:
          this.puesto() && (puesto.from || '') === (from ?? '') && (puesto.to || '') === (to ?? ''),
      };
    });
  });

  /** Lo escrito en Desde y Hasta. Se aplica solo cuando el rango está bien. */
  readonly borrador = linkedSignal<DataGridDateRangeValue>(() =>
    comoRango(this.valores()[this.actual()]),
  );
  readonly error = computed(() => {
    const f = this.filtro();
    return f ? errorDeRango(f, this.borrador()) : '';
  });

  readonly textoVer = computed(() => {
    if (this.cargando()) return 'Ver la lista';
    return this.total() > 0
      ? `Ver ${cantidadDe(this.total(), this.nombre())}`
      : `${this.nombre().ninguno} cumple, ver por qué`;
  });
  readonly anuncio = computed(() => {
    if (this.cargando()) return 'Buscando';
    return this.total() > 0
      ? cantidadDe(this.total(), this.nombre())
      : `${this.nombre().ninguno} cumple`;
  });

  private readonly documento = inject(DOCUMENT);
  private readonly panel = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private origen: HTMLElement | null = null;
  private soltarFoco?: () => void;

  ngAfterViewInit(): void {
    this.origen = this.documento.activeElement as HTMLElement | null;
    this.soltarFoco = retenerFoco(this.panel);
    this.enfocarInicio();
  }

  ngOnDestroy(): void {
    this.soltarFoco?.();
    const activo = this.documento.activeElement;
    if (!activo || activo === this.documento.body || this.panel.contains(activo)) {
      this.origen?.focus({ preventScroll: true });
    }
  }

  elegirFiltro(id: string, entrar: boolean): void {
    this.actual.set(id);
    if (entrar && medio(POR_TURNOS)) {
      this.dentro.set(true);
      this.enfocarLuego('.volver');
    }
  }

  volver(): void {
    this.dentro.set(false);
    this.enfocarLuego(`[data-id="${CSS.escape(this.actual())}"]`);
  }

  marcar(f: DataGridFilter<T>, opcion: string): void {
    if (f.type !== 'multiple') {
      this.cambiar.emit({ id: f.id, valor: opcion });
      return;
    }
    const lista = comoLista(this.valores()[f.id]);
    this.cambiar.emit({
      id: f.id,
      valor: lista.includes(opcion) ? lista.filter((v) => v !== opcion) : [...lista, opcion],
    });
  }

  elegirEncontradas(f: DataGridFilter<T>): void {
    const lista = comoLista(this.valores()[f.id]);
    const nuevas = this.encontradas().map((opcion) => opcion.value);
    this.cambiar.emit({ id: f.id, valor: [...new Set([...lista, ...nuevas])] });
  }

  quitar(f: DataGridFilter<T>): void {
    this.borrador.set({});
    this.cambiar.emit({ id: f.id, valor: f.type === 'multiple' ? [] : esRango(f) ? {} : '' });
    this.enfocar(medio(POR_TURNOS) ? '.volver' : `[data-id="${CSS.escape(f.id)}"]`);
  }

  quitarLosPuestos(): void {
    this.borrador.set({});
    this.quitarTodos.emit();
    this.enfocar('[data-ver]');
  }

  cambiarTexto(f: DataGridFilter<T>, valor: string): void {
    if (valor !== this.texto()) this.cambiar.emit({ id: f.id, valor });
  }

  ponerBorde(f: DataGridFilter<T>, borde: 'from' | 'to', dato: string): void {
    const valor = { ...this.borrador(), [borde]: dato };
    if ((this.borrador()[borde] ?? '') === dato) return;
    this.borrador.set(valor);
    if (!errorDeRango(f, valor)) this.cambiar.emit({ id: f.id, valor });
  }

  ponerNumero(f: DataGridFilter<T>, borde: 'from' | 'to', campo: HTMLInputElement): void {
    const digitos = campo.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    campo.value = this.escribirNumero(f, digitos);
    this.ponerBorde(f, borde, digitos);
  }

  escribirNumero(f: DataGridFilter<T>, dato: string | undefined): string {
    if (!dato) return '';
    return `${f.formato === 'numero' ? '' : '$'}${miles(dato)}`;
  }

  /** Flechas: arriba y abajo recorren la lista, derecha entra a las opciones. */
  alPulsarEnLista(evento: KeyboardEvent): void {
    const destino = evento.target as HTMLElement;
    const id = destino.dataset['id'];
    if (evento.key === 'ArrowRight' && id) {
      evento.preventDefault();
      if (medio(POR_TURNOS)) this.elegirFiltro(id, true);
      else this.enfocar('.detalle :is(input, .casilla input)');
      return;
    }
    const paradas = '.indice :is([data-buscador], .filtro, .casilla input)';
    const nuevo = this.moverFoco(evento, paradas);
    const nuevoId = nuevo?.dataset['id'];
    if (nuevoId && !medio(POR_TURNOS)) this.elegirFiltro(nuevoId, false);
  }

  alPulsarEnOpciones(evento: KeyboardEvent): void {
    const destino = evento.target as HTMLInputElement;
    if (evento.key === 'ArrowLeft' && destino.type === 'checkbox') {
      evento.preventDefault();
      if (medio(POR_TURNOS)) this.volver();
      else this.enfocar(`[data-id="${CSS.escape(this.actual())}"]`);
      return;
    }
    // En los de una sola opción, las flechas ya las maneja el navegador.
    if ('casilla' in destino.dataset && destino.type !== 'radio') {
      this.moverFoco(evento, '[data-casilla]');
    }
  }

  alPulsarEscape(evento: Event): void {
    const encima = this.documento.activeElement?.closest('[aria-modal="true"]');
    if (evento.defaultPrevented || (encima && encima !== this.panel)) return;
    evento.preventDefault();
    if (this.dentro() && medio(POR_TURNOS)) this.volver();
    else this.cerrar.emit();
  }

  /** Tocar la lista cierra; la búsqueda, las pestañas y las etiquetas siguen a mano. */
  alTocarFuera(evento: Event): void {
    const destino = evento.target;
    if (!(destino instanceof Element) || this.panel.contains(destino)) return;
    if (!destino.closest('[data-grid-filtros-zona]')) this.cerrar.emit();
  }

  private itemDeLista(f: DataGridFilter<T>, buscado: string) {
    return {
      filtro: f,
      texto: textoFiltro(f, this.valores()[f.id], this.opciones().get(f.id) ?? [], false),
      opciones: buscado ? this.vistaOpciones(f, buscado).slice(0, 4) : [],
    };
  }

  private vistaOpciones(f: DataGridFilter<T>, buscado: string) {
    const elegidas = comoLista(this.valores()[f.id]);
    return conElegidas(this.opciones().get(f.id) ?? [], elegidas, f.nombreOpcion)
      .filter((opcion) => !buscado || normalizar(opcion.label).includes(buscado))
      .map(({ value, label }) => {
        const n = this.cuentas()(f).get(value) ?? 0;
        return { value, label, n, cantidad: miles(n), elegida: elegidas.includes(value) };
      });
  }

  private moverFoco(evento: KeyboardEvent, paradas: string): HTMLElement | null {
    const paso = evento.key === 'ArrowDown' ? 1 : evento.key === 'ArrowUp' ? -1 : 0;
    if (!paso) return null;
    const lista = [...this.panel.querySelectorAll<HTMLElement>(paradas)];
    const siguiente = lista[lista.indexOf(evento.target as HTMLElement) + paso];
    evento.preventDefault();
    siguiente?.focus();
    return siguiente ?? null;
  }

  private enfocarInicio(): void {
    const conFiltro = this.abrirEn().id !== null;
    if (medio(POR_TURNOS)) this.enfocar(conFiltro ? '.volver' : '.filtro[tabindex="0"]');
    // En pantallas táctiles no se abre el teclado sin que lo pidan.
    else if (medio(TACTIL)) this.enfocar('.filtro[tabindex="0"]');
    else this.enfocar(conFiltro ? '.detalle input' : '[data-buscador]');
  }

  private enfocar(selector: string): void {
    (this.panel.querySelector<HTMLElement>(selector) ?? this.panel).focus({ preventScroll: true });
  }

  /** Espera a que el otro lado esté a la vista: lo escondido no recibe el foco. */
  private enfocarLuego(selector: string): void {
    setTimeout(() => this.enfocar(selector));
  }
}
