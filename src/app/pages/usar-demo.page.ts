import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { getSitioHref } from '../config/runtime-config';
import { AuthService } from '../core/auth/auth.service';
import { DemoRepository, ErrorDemo } from '../features/demo/data-access/demo.repository';
import { AccesoMarcoComponent } from './acceso-marco.component';
import { AccesoNotaComponent } from './acceso-nota.component';
import {
  codigoLegible,
  erroresFormularioDemo,
  erroresVolverDemo,
  ErroresDemo,
  ErroresVolver,
} from './demo.rules';

type CampoTexto = 'nombre' | 'empresa' | 'correo' | 'telefono';

interface CampoDemo {
  readonly id: CampoTexto;
  readonly etiqueta: string;
  readonly tipo: 'text' | 'email' | 'tel';
  readonly autocompletar: string;
  readonly maximo: number;
  /** Comparte la fila con otro campo cuando hay ancho. */
  readonly medio?: boolean;
}

/** Formulario público con el que un cliente pide su propia demo, o vuelve a la suya. */
@Component({
  selector: 'app-usar-demo-page',
  standalone: true,
  imports: [ReactiveFormsModule, AccesoMarcoComponent, AccesoNotaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./acceso.css', './usar-demo.page.css'],
  template: `
    <app-acceso-marco [titulo]="encabezado()" [anuncio]="anuncio()" [compacto]="!enviado()">
      @if (enviado(); as correo) {
        @if (enlace(); as direccion) {
          <p class="sub sub--titulo">
            Tiene 14 días para probar el sistema con una empresa ficticia.
          </p>
          @if (codigo(); as personal) {
            <p class="codigo">
              <span>Su código para volver a entrar</span>
              <strong>{{ personal }}</strong>
              <span>Guárdelo: no se vuelve a mostrar.</span>
            </p>
          }
          <a class="boton" [href]="direccion">Abrir mi demo</a>
        } @else {
          <p class="sub sub--titulo">
            Si <strong>{{ correo }}</strong> puede recibir una demo, le llegará un enlace. Cada
            correo tiene una sola demo.
          </p>
        }
        <div class="pie">
          <a class="enlace" [href]="salida">Volver</a>
        </div>
      } @else if (volviendo()) {
        <p class="sub sub--titulo">
          Use el código que vio al crear su demo. También sirve el enlace de ese día.
        </p>
        <form class="pila" [formGroup]="formVolver" (ngSubmit)="volver()" novalidate>
          <div class="campo">
            <label for="volver-correo">Correo</label>
            <input
              id="volver-correo"
              type="email"
              autocomplete="email"
              formControlName="correo"
              maxlength="254"
              [attr.aria-invalid]="erroresVolver().correo ? true : null"
              [attr.aria-describedby]="erroresVolver().correo ? 'volver-error-correo' : null"
            />
            @if (erroresVolver().correo; as error) {
              <p id="volver-error-correo" class="campo__error">{{ error }}</p>
            }
          </div>
          <div class="campo">
            <label for="volver-clave">Código</label>
            <input
              id="volver-clave"
              class="codigo-campo"
              type="text"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              formControlName="clave"
              maxlength="12"
              [attr.aria-invalid]="erroresVolver().clave ? true : null"
              [attr.aria-describedby]="erroresVolver().clave ? 'volver-error-clave' : null"
            />
            @if (erroresVolver().clave; as error) {
              <p id="volver-error-clave" class="campo__error">{{ error }}</p>
            }
          </div>
          @if (mensajeError(); as mensaje) {
            <app-acceso-nota tipo="error" [texto]="mensaje" />
          }
          <button class="boton" type="submit" [attr.aria-busy]="enviando() || null">
            {{ enviando() ? 'Entrando…' : 'Entrar a mi demo' }}
          </button>
        </form>
        <div class="pie">
          <button class="enlace" type="button" (click)="mostrarVolver(false)">
            Pedir una demo
          </button>
        </div>
      } @else {
        <p class="sub sub--titulo">
          Pruebe el sistema por 14 días con una empresa y trabajadores ficticios.
        </p>
        <form class="pila" [formGroup]="form" (ngSubmit)="enviar()" novalidate>
          @for (campo of campos; track campo.id) {
            <div class="campo" [class.medio]="campo.medio">
              <label [for]="'demo-' + campo.id">{{ campo.etiqueta }}</label>
              <input
                [id]="'demo-' + campo.id"
                [type]="campo.tipo"
                [autocomplete]="campo.autocompletar"
                [formControlName]="campo.id"
                [maxLength]="campo.maximo"
                [attr.aria-invalid]="errores()[campo.id] ? true : null"
                [attr.aria-describedby]="errores()[campo.id] ? 'demo-error-' + campo.id : null"
              />
              @if (errores()[campo.id]; as error) {
                <p [id]="'demo-error-' + campo.id" class="campo__error">{{ error }}</p>
              }
            </div>
          }

          <!-- Las personas no lo ven; los robots lo llenan. -->
          <div class="trampa" aria-hidden="true">
            <label for="demo-sitio">No llenar</label>
            <input #sitio id="demo-sitio" type="text" tabindex="-1" autocomplete="off" />
          </div>

          <div>
            <label class="recordar acepta">
              <input
                id="demo-acepta"
                type="checkbox"
                formControlName="acepta"
                [attr.aria-invalid]="errores().acepta ? true : null"
                [attr.aria-describedby]="errores().acepta ? 'demo-error-acepta' : null"
              />
              <span>Acepto que usen estos datos para enviarme la demo y contactarme.</span>
            </label>
            @if (errores().acepta; as error) {
              <p id="demo-error-acepta" class="campo__error">{{ error }}</p>
            }
          </div>

          @if (mensajeError(); as mensaje) {
            <app-acceso-nota tipo="error" [texto]="mensaje" />
          }

          <button class="boton" type="submit" [attr.aria-busy]="enviando() || null">
            {{ enviando() ? 'Enviando…' : 'Pedir mi demo' }}
          </button>
        </form>
        <div class="pie">
          <a class="enlace" [href]="salida">Volver</a>
          <button class="enlace" type="button" (click)="mostrarVolver(true)">
            Ya tengo una demo
          </button>
        </div>
      }
    </app-acceso-marco>
  `,
})
export class UsarDemoPage {
  private readonly repositorio = inject(DemoRepository);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly raiz = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly marco = viewChild.required(AccesoMarcoComponent);
  private readonly sitio = viewChild<ElementRef<HTMLInputElement>>('sitio');

  protected readonly salida = getSitioHref() ?? '/login';
  protected readonly campos: readonly CampoDemo[] = [
    {
      id: 'nombre',
      etiqueta: 'Nombre',
      tipo: 'text',
      autocompletar: 'name',
      maximo: 120,
      medio: true,
    },
    {
      id: 'empresa',
      etiqueta: 'Empresa',
      tipo: 'text',
      autocompletar: 'organization',
      maximo: 120,
      medio: true,
    },
    { id: 'correo', etiqueta: 'Correo', tipo: 'email', autocompletar: 'email', maximo: 254 },
    {
      id: 'telefono',
      etiqueta: 'Teléfono (opcional)',
      tipo: 'tel',
      autocompletar: 'tel',
      maximo: 20,
    },
  ];

  readonly form = inject(NonNullableFormBuilder).group({
    nombre: '',
    empresa: '',
    correo: '',
    telefono: '',
    acepta: false,
  });

  readonly formVolver = inject(NonNullableFormBuilder).group({ correo: '', clave: '' });

  /** Entrar con el código en vez de pedir una demo nueva. */
  readonly volviendo = signal(false);
  readonly erroresVolver = signal<ErroresVolver>({});
  readonly enviando = signal(false);
  readonly mensajeError = signal<string | null>(null);
  readonly errores = signal<ErroresDemo>({});
  /** Correo al que se pidió la demo; vacío mientras se llena el formulario. */
  readonly enviado = signal('');
  readonly enlace = signal<string | null>(null);
  readonly codigo = signal<string | null>(null);
  protected readonly encabezado = computed(() => {
    if (this.volviendo()) return 'Volver a mi demo';
    if (!this.enviado()) return 'Usar demo';
    return this.enlace() ? 'Su demo está lista' : 'Revise su correo';
  });
  protected readonly anuncio = signal('');

  constructor() {
    // Un error se quita apenas el dato queda bien; no aparecen otros mientras se escribe.
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const vigentes = erroresFormularioDemo(this.form.getRawValue());
      this.errores.update((antes) =>
        Object.fromEntries(Object.entries(antes).filter(([campo]) => campo in vigentes)),
      );
    });
    this.formVolver.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const vigentes = erroresVolverDemo(this.formVolver.getRawValue());
      this.erroresVolver.update((antes) =>
        Object.fromEntries(Object.entries(antes).filter(([campo]) => campo in vigentes)),
      );
    });
  }

  mostrarVolver(volviendo: boolean): void {
    this.mensajeError.set(null);
    this.erroresVolver.set({});
    if (volviendo && !this.formVolver.controls.correo.value) {
      this.formVolver.controls.correo.setValue(this.form.controls.correo.value.trim());
    }
    this.volviendo.set(volviendo);
    this.marco().enfocarTitulo();
  }

  async volver(): Promise<void> {
    if (this.enviando()) return;
    this.mensajeError.set(null);
    const datos = this.formVolver.getRawValue();
    const errores = erroresVolverDemo(datos);
    this.erroresVolver.set(errores);
    const primero = Object.keys(errores)[0];
    if (primero) {
      this.anuncio.set('Revise los campos marcados.');
      this.enfocar(`#volver-${primero}`);
      return;
    }

    this.enviando.set(true);
    try {
      const pase = await this.repositorio.volver(datos.correo.trim(), datos.clave);
      await this.auth.ingresarConPase(pase);
      await this.router.navigateByUrl('/', { replaceUrl: true });
    } catch (error: unknown) {
      this.mensajeError.set(
        error instanceof Error ? error.message : 'No fue posible abrir la demo.',
      );
    } finally {
      this.enviando.set(false);
    }
  }

  async enviar(): Promise<void> {
    if (this.enviando()) return;
    this.mensajeError.set(null);
    const datos = this.form.getRawValue();
    const errores = erroresFormularioDemo(datos);
    this.errores.set(errores);
    const primero = Object.keys(errores)[0];
    if (primero) {
      this.anuncio.set('Revise los campos marcados.');
      this.enfocar(`#demo-${primero}`);
      return;
    }

    this.enviando.set(true);
    try {
      const demo = await this.repositorio.solicitar(datos, this.sitio()?.nativeElement.value ?? '');
      this.enlace.set(demo?.enlace ?? null);
      this.codigo.set(demo?.codigo ? codigoLegible(demo.codigo) : null);
      this.enviado.set(datos.correo.trim());
      this.anuncio.set('Solicitud recibida.');
      this.marco().enfocarTitulo();
    } catch (error: unknown) {
      if (error instanceof ErrorDemo && error.pideCodigo) {
        this.formVolver.controls.correo.setValue(datos.correo.trim());
        this.mostrarVolver(true);
        this.anuncio.set('Este correo ya tiene una demo. Escriba su código.');
        return;
      }
      this.mensajeError.set(
        error instanceof ErrorDemo ? error.message : 'No fue posible pedir la demo.',
      );
    } finally {
      this.enviando.set(false);
    }
  }

  private enfocar(selector: string): void {
    afterNextRender(() => this.raiz.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
