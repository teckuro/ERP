import { formatRut } from '../../empleados/mappers/empleado-listado.mapper';
import { SIN_CAJA } from '../../parametros-generales/models/parametros-vista.model';
import {
  leerTasa,
  validarDatosEmpresa,
} from '../../parametros-generales/rules/datos-empresa.rules';
import type {
  ErroresEmpresa,
  FormularioEmpresa,
  PestanaEmpresa,
} from '../models/empresa-vista.model';
import type { EmpresaDetalle, EmpresaFormPayload, FaltanteEmpresa } from '../models/empresa.model';
import { mapDetalleToFormPayload, validarEmpresaForm } from './empresa-form.rules';
import { regionDeComuna } from './empresa-ubicacion.rules';

const PESTANAS: readonly PestanaEmpresa[] = ['datos', 'contacto', 'mutual'];

/** Los demás campos van en «Datos». */
const PESTANA_DE_CAMPO: Partial<Record<keyof FormularioEmpresa, PestanaEmpresa>> = {
  emailContacto: 'contacto',
  telefonoContacto: 'contacto',
  representanteLegalNombre: 'contacto',
  rutRepresentante: 'contacto',
  representanteLegalEmail: 'contacto',
  representanteLegalTelefono: 'contacto',
  idOrganismoMutual: 'mutual',
  tasa: 'mutual',
  vigenciaInicio: 'mutual',
  vigenciaFin: 'mutual',
};

const PESTANA_DE_FALTANTE: Readonly<Record<FaltanteEmpresa, PestanaEmpresa>> = {
  comuna: 'datos',
  direccion: 'datos',
  giro: 'datos',
  representante: 'contacto',
  rutRepresentante: 'contacto',
  mutual: 'mutual',
  tasa: 'mutual',
};

export const faltantesDe = (
  faltan: readonly FaltanteEmpresa[],
  pestana: PestanaEmpresa,
): FaltanteEmpresa[] => faltan.filter((faltante) => PESTANA_DE_FALTANTE[faltante] === pestana);

/** Dónde completar lo que falta: la primera pestaña que lo tenga. */
export const pestanaPendiente = (faltan: readonly FaltanteEmpresa[]): PestanaEmpresa | null =>
  PESTANAS.find((pestana) => faltantesDe(faltan, pestana).length > 0) ?? null;

export function formularioDesdeEmpresa(empresa: EmpresaDetalle): FormularioEmpresa {
  const { representanteLegalRut: rut, representanteLegalDv: dv } = empresa;
  const { tasaAdicionalDiferenciada: tasa } = empresa;
  return {
    ...mapDetalleToFormPayload(empresa),
    rutRepresentante: rut && dv ? formatRut(rut, dv) : (rut ?? ''),
    tasa: tasa === null ? '' : String(tasa).replace('.', ','),
  };
}

/** Datos para guardar: con mutual elegida, la empresa cotiza el seguro de la Ley 16.744. */
export function datosDesdeFormulario(formulario: FormularioEmpresa): EmpresaFormPayload {
  const { rutRepresentante: _rut, tasa, ...datos } = formulario;
  return {
    ...datos,
    region: regionDeComuna(datos.comuna) ?? datos.region,
    aplicaMutual: datos.idOrganismoMutual !== null,
    tasaAdicionalDiferenciada: leerTasa(tasa),
  };
}

/**
 * Lo obligatorio se exige solo en la pestaña que se está guardando, para poder completar la
 * ficha por partes. Lo mal escrito se corrige siempre.
 */
export function validarFicha(
  formulario: FormularioEmpresa,
  rutEmpresa: string,
  pestana: PestanaEmpresa,
): ErroresEmpresa {
  const formato = validarEmpresaForm(
    datosDesdeFormulario(formulario),
    rutEmpresa,
    formulario.rutRepresentante,
  ).erroresCampo;
  const { mutual, tasa } = validarDatosEmpresa({
    caja: SIN_CAJA,
    idMutual: formulario.idOrganismoMutual,
    tasa: formulario.tasa,
  });
  const vacio = (campo: keyof FormularioEmpresa) => !String(formulario[campo] ?? '').trim();
  const errores: ErroresEmpresa = { ...(formato as ErroresEmpresa) };
  const exigir = (campo: keyof FormularioEmpresa, mensaje: string) => {
    if (vacio(campo)) errores[campo] = mensaje;
  };

  if (tasa && (pestana === 'mutual' || !vacio('tasa'))) errores.tasa = tasa;
  if (pestana === 'datos') {
    exigir('razonSocial', 'Escriba la razón social.');
    exigir('giro', 'Escriba el giro.');
    exigir('direccionLinea1', 'Escriba la dirección.');
    exigir('comuna', 'Elija la comuna. La DT la exige.');
  } else if (pestana === 'contacto') {
    exigir('emailContacto', 'Escriba el correo.');
    exigir('representanteLegalNombre', 'Escriba el nombre.');
    exigir('rutRepresentante', 'Escriba el RUT.');
  } else if (mutual) {
    errores.idOrganismoMutual = mutual;
  }
  return errores;
}

/** La pestaña actual si tiene algo que corregir; si no, la primera que lo tenga. */
export function pestanaConError(
  errores: ErroresEmpresa,
  actual: PestanaEmpresa,
): PestanaEmpresa | null {
  const conError = (Object.keys(errores) as (keyof FormularioEmpresa)[]).map(
    (campo) => PESTANA_DE_CAMPO[campo] ?? 'datos',
  );
  if (conError.length === 0) return null;
  return conError.includes(actual) ? actual : conError[0];
}
