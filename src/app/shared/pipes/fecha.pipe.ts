import { Pipe, PipeTransform } from '@angular/core';

import { formatearFecha, formatearFechaHora } from '../dominio/fecha';

/**
 * Fecha en pantalla con el formato del ERP: `{{ valor | fecha }}` → `05-12-2026`,
 * `{{ valor | fecha: 'hora' }}` → `05-12-2026 14:30`. Ausente: `—`.
 */
@Pipe({ name: 'fecha' })
export class FechaPipe implements PipeTransform {
  transform(valor: string | Date | null | undefined, formato: 'fecha' | 'hora' = 'fecha'): string {
    return formato === 'hora' ? formatearFechaHora(valor) : formatearFecha(valor);
  }
}
