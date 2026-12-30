import { describe, expect, it } from 'vitest';

import {
  payloadUsuarioDependienteCompleto,
  payloadUsuarioHonorarios,
} from '../testing/empleado-payload.fixtures';
import { assertPayloadIdentificacionValida } from './empleado-payload-guard.rules';

describe('empleado-payload-guard.rules', () => {
  it('acepta payload de identificación válido', () => {
    expect(() => assertPayloadIdentificacionValida(payloadUsuarioDependienteCompleto())).not.toThrow();
  });

  it('rechaza correo vacío', () => {
    const payload = payloadUsuarioDependienteCompleto({ email: '  ' });
    expect(() => assertPayloadIdentificacionValida(payload)).toThrow(/correo de contacto es obligatorio/i);
  });

  it('acepta teléfono vacío: es opcional en todo contrato (E6)', () => {
    const payload = payloadUsuarioDependienteCompleto({ telefono: '' });
    expect(() => assertPayloadIdentificacionValida(payload)).not.toThrow();
  });

  it('acepta correo vacío en honorarios: solo el dependiente recibe liquidaciones por correo (E6)', () => {
    const payload = payloadUsuarioHonorarios({ email: ' ', telefono: '' });
    expect(() => assertPayloadIdentificacionValida(payload)).not.toThrow();
  });

  it('rechaza nombres con dígitos', () => {
    const payload = payloadUsuarioDependienteCompleto({ nombres: 'Juan3' });
    expect(() => assertPayloadIdentificacionValida(payload)).toThrow(
      /nombres solo pueden incluir letras/i,
    );
  });

  it('rechaza número de dirección con letras', () => {
    const payload = payloadUsuarioDependienteCompleto({ numeroDireccion: '12B' });
    expect(() => assertPayloadIdentificacionValida(payload)).toThrow(
      /número de dirección solo puede contener dígitos/i,
    );
  });

  it('rechaza número de cuenta con letras', () => {
    const payload = payloadUsuarioDependienteCompleto({ numeroCuenta: '12B' });
    expect(() => assertPayloadIdentificacionValida(payload)).toThrow(
      /número de cuenta solo puede contener dígitos/i,
    );
  });

  it('acepta el número temporal con que el borrador guarda una cuenta vacía', () => {
    const payload = payloadUsuarioDependienteCompleto({ numeroCuenta: 'DRAFT-700000000123' });
    expect(() => assertPayloadIdentificacionValida(payload)).not.toThrow();
  });

  it('rechaza un número temporal mal formado', () => {
    const payload = payloadUsuarioDependienteCompleto({ numeroCuenta: 'DRAFT-12B' });
    expect(() => assertPayloadIdentificacionValida(payload)).toThrow(
      /número de cuenta solo puede contener dígitos/i,
    );
  });
});
