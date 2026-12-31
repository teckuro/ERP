import { esFallaDeCarga, hayVersionNueva } from './version-nueva.rules';

describe('Versión nueva publicada', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://erp.test/chunk-ABC.js',
    'error loading dynamically imported module: https://erp.test/chunk-ABC.js',
    'Importing a module script failed.',
  ])('reconoce la falla de carga: %s', (mensaje) => {
    expect(esFallaDeCarga(new TypeError(mensaje))).toBe(true);
  });

  it('otro error no cuenta como falla de carga', () => {
    expect(esFallaDeCarga(new Error('Failed to fetch'))).toBe(false);
    expect(esFallaDeCarga('dynamically imported module')).toBe(false);
    expect(esFallaDeCarga(null)).toBe(false);
  });

  it('compara el archivo de arranque', () => {
    const pagina = '<script src="main-NUEVO.js" type="module"></script>';
    expect(hayVersionNueva(pagina, 'https://erp.test/main-VIEJO.js')).toBe(true);
    expect(hayVersionNueva(pagina, 'https://erp.test/main-NUEVO.js')).toBe(false);
  });

  it('no lo afirma si la respuesta no es la del sistema o no conoce su arranque', () => {
    expect(hayVersionNueva('<h1>Ingrese a la red</h1>', '/main-VIEJO.js')).toBe(false);
    expect(hayVersionNueva('', '/main-VIEJO.js')).toBe(false);
    expect(hayVersionNueva('<script src="main-NUEVO.js"></script>', null)).toBe(false);
  });
});
