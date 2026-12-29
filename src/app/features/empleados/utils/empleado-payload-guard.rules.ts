import { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import { buildRepositoryError } from './empleados-repository-errors';
import { isValidDigitsOnlyValue, isValidPersonNameValue } from './empleado-form.validators';

/** Número temporal con que el borrador guarda una cuenta aún sin completar (`DRAFT-` y 12 dígitos). */
const CUENTA_TEMPORAL = /^DRAFT-\d{12}$/;

export function assertPayloadIdentificacionValida(payload: CrearEmpleadoPayload): void {
  // E6: el correo es obligatorio solo en contrato dependiente (entrega de liquidaciones);
  // el teléfono es opcional. Misma regla que los validadores del formulario.
  if (payload.relacionLaboral !== 'HONORARIOS' && !payload.email.trim()) {
    throw buildRepositoryError('El correo de contacto es obligatorio.', '');
  }

  if (!isValidPersonNameValue(payload.nombres)) {
    throw buildRepositoryError(
      'Los nombres solo pueden incluir letras, espacios, apóstrofes o guiones.',
      '',
    );
  }

  if (!isValidPersonNameValue(payload.apellidoPaterno)) {
    throw buildRepositoryError(
      'El apellido paterno solo puede incluir letras, espacios, apóstrofes o guiones.',
      '',
    );
  }

  if (payload.apellidoMaterno.trim() && !isValidPersonNameValue(payload.apellidoMaterno)) {
    throw buildRepositoryError(
      'El apellido materno solo puede incluir letras, espacios, apóstrofes o guiones.',
      '',
    );
  }

  const numeroDireccion = payload.numeroDireccion?.trim() ?? '';
  if (numeroDireccion && !isValidDigitsOnlyValue(numeroDireccion)) {
    throw buildRepositoryError('El número de dirección solo puede contener dígitos.', '');
  }

  const numeroCuenta = payload.numeroCuenta?.trim() ?? '';
  if (
    numeroCuenta &&
    !CUENTA_TEMPORAL.test(numeroCuenta) &&
    !isValidDigitsOnlyValue(numeroCuenta)
  ) {
    throw buildRepositoryError('El número de cuenta solo puede contener dígitos.', '');
  }
}
