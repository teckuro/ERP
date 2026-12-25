import { describe, expect, it } from 'vitest';
import {
  diaDeRegreso,
  diasEfectivos,
  diasHabilesEntre,
  diasHabilesPorMes,
  esFechaValida,
  feriadosEntre,
  hastaParaDias,
  seCruzan,
} from './dias-vacaciones.rules';

describe('diasHabilesEntre', () => {
  it('art. 69: no cuenta sábado, domingo ni feriados e incluye ambos extremos', () => {
    // Semana del 14 al 20 de septiembre de 2026: el viernes 18 es feriado.
    expect(diasHabilesEntre('2026-09-14', '2026-09-20')).toBe(4);
    expect(diasHabilesEntre('2026-09-14', '2026-09-14')).toBe(1);
  });

  it('da 0 en un fin de semana o con las fechas al revés', () => {
    expect(diasHabilesEntre('2026-03-07', '2026-03-08')).toBe(0);
    expect(diasHabilesEntre('2026-03-10', '2026-03-09')).toBe(0);
  });
});

describe('feriadosEntre y día de regreso', () => {
  it('lista solo los feriados de lunes a viernes', () => {
    expect(feriadosEntre('2026-09-14', '2026-09-20')).toEqual(['2026-09-18']);
    expect(feriadosEntre('2026-03-02', '2026-03-06')).toEqual([]);
  });

  it('regresa el primer día hábil posterior', () => {
    expect(diaDeRegreso('2026-09-17')).toBe('2026-09-21');
    expect(diaDeRegreso('2026-03-02')).toBe('2026-03-03');
  });
});

describe('hastaParaDias', () => {
  it('salta feriados y fines de semana', () => {
    expect(hastaParaDias('2026-09-14', 5)).toBe('2026-09-21');
    expect(hastaParaDias('2026-03-07', 1)).toBe('2026-03-09');
  });

  it('rechaza días que no sean enteros positivos', () => {
    expect(() => hastaParaDias('2026-03-02', 0)).toThrow(RangeError);
    expect(() => hastaParaDias('2026-03-02', 1.5)).toThrow(RangeError);
  });
});

describe('diasHabilesPorMes', () => {
  it('separa y ordena por mes', () => {
    expect(diasHabilesPorMes({ desde: '2026-04-27', hasta: '2026-05-08' })).toEqual([
      { mes: '2026-04', dias: 4 },
      { mes: '2026-05', dias: 5 },
    ]);
  });

  it('omite meses sin días hábiles', () => {
    expect(diasHabilesPorMes({ desde: '2026-02-28', hasta: '2026-03-02' })).toEqual([
      { mes: '2026-03', dias: 1 },
    ]);
    expect(diasHabilesPorMes({ desde: '2026-03-07', hasta: '2026-03-08' })).toEqual([]);
  });

  it('descuenta los días con licencia médica', () => {
    const tramo = { desde: '2026-03-02', hasta: '2026-03-13' };
    const licencias = [{ desde: '2026-03-09', hasta: '2026-03-13' }];
    expect(diasHabilesPorMes(tramo, licencias)).toEqual([{ mes: '2026-03', dias: 5 }]);
  });
});

describe('diasEfectivos (Dictamen DT 6256/279 de 1995)', () => {
  const tramo = { desde: '2026-03-02', hasta: '2026-03-13' };

  it('sin licencias cuenta todo el tramo', () => {
    expect(diasEfectivos(tramo, [])).toBe(10);
  });

  it('no descuenta dos veces las licencias solapadas', () => {
    const licencias = [
      { desde: '2026-03-04', hasta: '2026-03-06' },
      { desde: '2026-03-05', hasta: '2026-03-09' },
    ];
    expect(diasEfectivos(tramo, licencias)).toBe(6);
  });
});

describe('fechas', () => {
  it('reconoce fechas mal formadas o inexistentes', () => {
    expect(esFechaValida('2028-02-29')).toBe(true);
    for (const fecha of ['', '2026-2-1', '2026-02-29', '2026-13-01', '0002-01-01']) {
      expect(esFechaValida(fecha)).toBe(false);
    }
  });

  it('considera cruce el compartir un extremo', () => {
    const tramo = { desde: '2026-03-02', hasta: '2026-03-06' };
    expect(seCruzan(tramo, { desde: '2026-03-06', hasta: '2026-03-09' })).toBe(true);
    expect(seCruzan(tramo, { desde: '2026-03-07', hasta: '2026-03-09' })).toBe(false);
  });
});

describe('feriados propios de la empresa', () => {
  it('no se cuentan como hábiles ni son día de regreso', () => {
    expect(diasHabilesEntre('2026-03-02', '2026-03-06')).toBe(5);
    expect(diasHabilesEntre('2026-03-02', '2026-03-06', ['2026-03-04'])).toBe(4);
    expect(diaDeRegreso('2026-03-06', ['2026-03-09'])).toBe('2026-03-10');
  });
});
