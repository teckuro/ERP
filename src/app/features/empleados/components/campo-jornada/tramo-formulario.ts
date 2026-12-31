import type { FormArray, FormControl, FormGroup, NonNullableFormBuilder } from '@angular/forms';

import type { TramoHorario } from '../../models/contrato-documento.model';

export type TramoFormulario = FormGroup<{
  dias: FormControl<number[]>;
  entra: FormControl<string>;
  sale: FormControl<string>;
}>;
export type HorariosFormulario = FormArray<TramoFormulario>;

const VACIO: TramoHorario = { dias: [], entra: '', sale: '' };

export const tramoFormulario = (
  fb: NonNullableFormBuilder,
  { dias, entra, sale }: TramoHorario = VACIO,
): TramoFormulario => fb.group({ dias: fb.control<number[]>(dias), entra, sale });
