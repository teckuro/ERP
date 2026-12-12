import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import type {
  ContactoFormGroup,
  DatosPersonalesFormGroup,
} from '../../../models/empleado-form.model';
import type { EmpleadoSexo, TipoEstadoCivil } from '../../../models/empleado.model';
import { DatosPersonalesComponent } from './datos-personales';

function crearDatosPersonales(): DatosPersonalesFormGroup {
  return new FormGroup({
    rut: new FormControl('', { nonNullable: true }),
    nombres: new FormControl('', { nonNullable: true }),
    apellidoPaterno: new FormControl('', { nonNullable: true }),
    apellidoMaterno: new FormControl('', { nonNullable: true }),
    fechaNacimiento: new FormControl('', { nonNullable: true }),
    sexo: new FormControl<EmpleadoSexo | null>(null),
    pasaporte: new FormControl('', { nonNullable: true }),
    idPais: new FormControl<number | null>(null),
    estadoCivil: new FormControl<TipoEstadoCivil | null>(null),
  });
}

/** Correo obligatorio = contrato dependiente; sin `required` = honorarios (E6). */
function crearContacto(correoObligatorio: boolean): ContactoFormGroup {
  return new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: correoObligatorio ? [Validators.required, Validators.email] : [Validators.email],
    }),
    telefono: new FormControl('', { nonNullable: true }),
    direccion: new FormControl('', { nonNullable: true }),
    numeroDireccion: new FormControl('', { nonNullable: true }),
    departamentoDireccion: new FormControl('', { nonNullable: true }),
    observacionesDireccion: new FormControl('', { nonNullable: true }),
    idComuna: new FormControl<number | null>(null),
  });
}

describe('DatosPersonalesComponent · bloque Contacto', () => {
  let fixture: ComponentFixture<DatosPersonalesComponent>;

  /** Mismos bloques que pasa el alta avanzada (`form-empleado.html`): Contacto vive dentro de `base`. */
  async function renderizar(
    correoObligatorio: boolean,
    basicSectionLeads = false,
  ): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [DatosPersonalesComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(DatosPersonalesComponent);
    fixture.componentInstance.formGroup = crearDatosPersonales();
    fixture.componentInstance.contactoFormGroup = crearContacto(correoObligatorio);
    fixture.componentInstance.bloquesVisibles = ['base', 'contacto'];
    fixture.componentInstance.basicSectionLeads = basicSectionLeads;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function textoGuia(raiz: HTMLElement): string {
    const titulo = [...raiz.querySelectorAll('h4')].find(
      (h) => h.textContent?.trim() === 'Contacto',
    );
    expect(titulo, 'la tarjeta Contacto debe renderizarse').toBeTruthy();
    return titulo?.parentElement?.querySelector('.employee-block-lead')?.textContent?.trim() ?? '';
  }

  function tieneMarcaObligatorio(raiz: HTMLElement, idCampo: string): boolean {
    const fila = raiz.querySelector(`label[for="${idCampo}"]`)?.closest('.field-label-row');
    return !!fila?.querySelector('app-empleado-field-required');
  }

  it('en contrato dependiente marca solo el correo y el texto no declara obligatorio el teléfono', async () => {
    const raiz = await renderizar(true);

    expect(tieneMarcaObligatorio(raiz, 'empleado-email')).toBe(true);
    expect(tieneMarcaObligatorio(raiz, 'empleado-telefono')).toBe(false);
    expect(textoGuia(raiz)).not.toMatch(/obligatori/i);
  });

  it('en honorarios no marca ninguno y el texto no declara obligatorios correo ni teléfono', async () => {
    const raiz = await renderizar(false);

    expect(tieneMarcaObligatorio(raiz, 'empleado-email')).toBe(false);
    expect(tieneMarcaObligatorio(raiz, 'empleado-telefono')).toBe(false);
    expect(textoGuia(raiz)).not.toMatch(/obligatori/i);
  });

  it('con textos guía básicos tampoco declara obligatorio el teléfono', async () => {
    const raiz = await renderizar(true, true);

    expect(tieneMarcaObligatorio(raiz, 'empleado-email')).toBe(true);
    expect(tieneMarcaObligatorio(raiz, 'empleado-telefono')).toBe(false);
    expect(textoGuia(raiz)).not.toMatch(/obligatori/i);
  });
});
