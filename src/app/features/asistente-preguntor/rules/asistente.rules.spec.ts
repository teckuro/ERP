import { describe, expect, it } from 'vitest';

import { parrafosDeRespuesta, tituloRespuesta } from './asistente.rules';

describe('parrafosDeRespuesta', () => {
  it('separa por líneas en blanco y conserva los saltos simples', () => {
    expect(parrafosDeRespuesta('Uno.\r\n\r\n- a\n- b\n  \n\nTres.\n')).toEqual([
      'Uno.',
      '- a\n- b',
      'Tres.',
    ]);
  });

  it('entrega una lista vacía si no hay texto', () => {
    expect(parrafosDeRespuesta(' \n\n ')).toEqual([]);
  });
});

describe('tituloRespuesta', () => {
  it('identifica la respuesta como generada por IA', () => {
    expect(tituloRespuesta('vacia', false)).toContain('IA');
    expect(tituloRespuesta('consultando', false)).toContain('IA');
    expect(tituloRespuesta('respuesta', false)).toBe('Respuesta generada por IA');
  });

  it('avisa si la respuesta es de la pregunta anterior', () => {
    expect(tituloRespuesta('respuesta', true)).toBe('Respuesta de IA a la pregunta anterior');
  });

  it('dice que falló', () => {
    expect(tituloRespuesta('error', true)).toBe('No se pudo consultar');
  });
});
