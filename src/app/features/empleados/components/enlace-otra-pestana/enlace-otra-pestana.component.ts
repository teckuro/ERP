import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ExternalLink } from 'lucide-angular/src/icons';

/** La flecha dice que sale a otra pestaña. El subrayado queda para lo que lleva a un campo de aquí. */
@Component({
  selector: 'app-enlace-otra-pestana',
  imports: [LucideAngularModule, NgTemplateOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './enlace-otra-pestana.component.html',
  styleUrl: './enlace-otra-pestana.component.css',
})
export class EnlaceOtraPestanaComponent {
  readonly texto = input.required<string>();
  /** Una pantalla del ERP. */
  readonly ruta = input<(string | number)[] | null>(null);
  /** Un sitio externo. */
  readonly sitio = input('');

  readonly icono = ExternalLink;
}
