import { Pipe, PipeTransform } from '@angular/core';

import { formatearPeriodo } from '../dominio/periodo';

/**
 * Período de remuneración en pantalla: `{{ '2026-05' | periodo }}` → `Mayo 2026`.
 * Acepta también el primer día del mes (`2026-05-01`). Ausente: `—`.
 */
@Pipe({ name: 'periodo' })
export class PeriodoPipe implements PipeTransform {
  transform(valor: string | null | undefined): string {
    return formatearPeriodo(valor);
  }
}
