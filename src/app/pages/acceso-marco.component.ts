import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { getSupportMailtoHref } from '../config/runtime-config';

/** Marco común de ingresar, recuperar y crear contraseña: franja con los plazos y formulario. */
@Component({
  selector: 'app-acceso-marco',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso.css',
  template: `
    <div class="acceso">
      <section class="franja" aria-label="ERP Remuneraciones">
        <p class="franja__marca">ERP Remuneraciones</p>
        <div>
          <p class="franja__lema">El mes completo, hasta que todo queda pagado y declarado.</p>
          <dl class="franja__plazos">
            @for (plazo of plazos; track plazo.tarea) {
              <div>
                <dt>{{ plazo.tarea }}</dt>
                <dd>{{ plazo.cuando }}</dd>
              </div>
            }
          </dl>
        </div>
      </section>

      <main class="formulario" aria-labelledby="acceso-titulo">
        <div class="formulario__columna">
          <h1 id="acceso-titulo">{{ titulo() }}</h1>
          <p class="bajada" role="status">{{ bajada() }}</p>
          @if (error()) {
            <p class="aviso-error" role="alert">{{ error() }}</p>
          }
          <ng-content></ng-content>
          <p class="ayuda">
            ¿Problemas para entrar?
            <a [href]="soporteHref">Escriba al administrador</a>
          </p>
        </div>
      </main>
    </div>
  `,
})
export class AccesoMarcoComponent {
  readonly titulo = input.required<string>();
  readonly bajada = input.required<string>();
  readonly error = input<string | null>(null);

  protected readonly soporteHref = getSupportMailtoHref();

  protected readonly plazos = [
    { tarea: 'Pagar los sueldos', cuando: 'último día hábil' },
    { tarea: 'Declarar en Previred', cuando: 'día 13' },
    { tarea: 'Enviar el libro a la DT', cuando: '15.º día hábil' },
  ] as const;
}
