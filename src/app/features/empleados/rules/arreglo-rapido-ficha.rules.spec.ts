import { describe, expect, it } from 'vitest';

import { fichaDePrueba } from '../testing/ficha-empleado.fixture';
import { sePuedeArreglarEnElLugar } from './arreglo-rapido-ficha.rules';

describe('arreglo-rapido-ficha.rules', () => {
  const ficha = () => {
    const { formValue } = fichaDePrueba();
    return { formulario: formValue, guardado: structuredClone(formValue) };
  };

  it('se ofrece si lo demás de la sección queda como está guardado', () => {
    const { formulario, guardado } = ficha();
    formulario.contrato['horasSemanales'] = 45;
    guardado.contrato['horasSemanales'] = null;
    expect(sePuedeArreglarEnElLugar('jornada', formulario, guardado)).toBe(true);
    expect(sePuedeArreglarEnElLugar('afp', formulario, guardado)).toBe(true);
  });

  it('nulo y vacío son lo mismo', () => {
    const { formulario, guardado } = ficha();
    formulario.contrato['distribucionJornada'] = '';
    guardado.contrato['distribucionJornada'] = null;
    expect(sePuedeArreglarEnElLugar('jornada', formulario, guardado)).toBe(true);
  });

  it('la jornada no se ofrece con más de una condición especial guardada', () => {
    const { formulario, guardado } = ficha();
    guardado.perfilLaboral['pensionado'] = true;
    expect(sePuedeArreglarEnElLugar('jornada', formulario, guardado)).toBe(true);
    guardado.perfilLaboral['discapacidad'] = true;
    expect(sePuedeArreglarEnElLugar('jornada', formulario, guardado)).toBe(false);
    expect(sePuedeArreglarEnElLugar('afp', formulario, guardado)).toBe(true);
  });

  it('no se ofrece si guardaría un valor por defecto que nadie vio', () => {
    const { formulario, guardado } = ficha();
    guardado.contrato['fechaContrato'] = '';
    expect(sePuedeArreglarEnElLugar('jornada', formulario, guardado)).toBe(false);
    formulario.contrato['fechaContrato'] = '';
    expect(sePuedeArreglarEnElLugar('jornada', formulario, guardado)).toBe(false);
    expect(sePuedeArreglarEnElLugar('cuenta', formulario, guardado)).toBe(true);
  });
});
