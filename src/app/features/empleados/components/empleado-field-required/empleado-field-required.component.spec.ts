import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EmpleadoFieldRequiredComponent } from './empleado-field-required.component';

describe('EmpleadoFieldRequiredComponent', () => {
  let fixture: ComponentFixture<EmpleadoFieldRequiredComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmpleadoFieldRequiredComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(EmpleadoFieldRequiredComponent);
    fixture.detectChanges();
  });

  it('dice que es obligatorio sin dibujar una marca', () => {
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent?.trim()).toBe('(obligatorio)');
    expect(host.querySelector('button')).toBeNull();
  });
});
