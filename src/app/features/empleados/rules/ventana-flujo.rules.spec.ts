import { saleDeEmpleados } from './ventana-flujo.rules';

const ORIGEN = 'https://erp.test';

function enlace(href: string, atributos: Record<string, string> = {}): HTMLAnchorElement {
  const a = document.createElement('a');
  if (href) a.href = href;
  for (const [nombre, valor] of Object.entries(atributos)) a.setAttribute(nombre, valor);
  return a;
}

describe('saleDeEmpleados', () => {
  it('reconoce los enlaces a otros módulos', () => {
    expect(saleDeEmpleados(enlace(`${ORIGEN}/remuneraciones/conceptos`), ORIGEN)).toBe(true);
    expect(saleDeEmpleados(enlace(`${ORIGEN}/empleados-otros`), ORIGEN)).toBe(true);
  });

  it('deja pasar los de Empleados', () => {
    expect(saleDeEmpleados(enlace(`${ORIGEN}/empleados`), ORIGEN)).toBe(false);
    expect(saleDeEmpleados(enlace(`${ORIGEN}/empleados/7?pestana=documentos`), ORIGEN)).toBe(false);
  });

  it('no toca los que ya se abren aparte, las descargas ni los de otro sitio', () => {
    expect(saleDeEmpleados(enlace(`${ORIGEN}/vacaciones`, { target: '_blank' }), ORIGEN)).toBe(
      false,
    );
    expect(saleDeEmpleados(enlace(`${ORIGEN}/x.csv`, { download: 'x.csv' }), ORIGEN)).toBe(false);
    expect(saleDeEmpleados(enlace('https://www.dt.gob.cl/'), ORIGEN)).toBe(false);
    expect(saleDeEmpleados(enlace(''), ORIGEN)).toBe(false);
  });
});
