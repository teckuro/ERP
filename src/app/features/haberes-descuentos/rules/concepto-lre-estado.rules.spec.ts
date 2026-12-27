import { clasificarEstadoLreConcepto } from './concepto-lre-estado.rules';

describe('concepto-lre-estado.rules', () => {
  const base = {
    idCatalogoLre: null,
    codigoLre: null,
    estrategiaLre: 'DIRECTO',
    requiereExportacionLre: true,
  };

  it('clasifica directo con código', () => {
    const estado = clasificarEstadoLreConcepto({ ...base, codigoLre: '2101', idCatalogoLre: 1 });
    expect(estado).toBe('directo_con_codigo');
  });

  it('clasifica requiere asignación', () => {
    const estado = clasificarEstadoLreConcepto(base);
    expect(estado).toBe('requiere_asignacion');
  });

  it('clasifica pendiente normativo', () => {
    const estado = clasificarEstadoLreConcepto({
      ...base,
      estrategiaLre: 'PENDIENTE_NORMATIVO',
    });
    expect(estado).toBe('pendiente_normativo');
  });

  it('clasifica deriva operativa', () => {
    const estado = clasificarEstadoLreConcepto({
      ...base,
      estrategiaLre: 'DERIVA_DIAS_TRABAJADOS',
    });
    expect(estado).toBe('deriva_operativa');
  });
});
