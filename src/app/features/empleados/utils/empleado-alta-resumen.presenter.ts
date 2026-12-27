import { formatearFecha } from '../../../shared/dominio/fecha';
import type { EmpleadoFormCatalogos } from '../models/empleado-catalogos.model';
import type { EmpleadoFormGroup } from '../models/empleado-form.model';
import { CONDICIONES_TRABAJADOR_UI } from '../models/empleado-perfil-laboral.model';
import {
  etiquetaCatalogo as etiqueta,
  tiposContratoConRespaldo,
  montoConMoneda,
  nombreAfp,
  plural,
  unirTextos as unir,
} from './empleado-texto.util';

/** Lo escrito en cada paso del alta, en una línea, para revisarlo antes de finalizar. */
export function resumirPasosAlta(
  form: EmpleadoFormGroup,
  catalogos: EmpleadoFormCatalogos,
): readonly string[] {
  const personal = form.controls.datosPersonales.controls;
  const contacto = form.controls.contacto.controls;
  const contrato = form.controls.contrato.controls;
  const prevision = form.controls.previsionSalud.controls;
  const perfil = form.controls.perfilLaboral.controls;
  const banco = form.controls.bancario.controls;
  const honorarios = contrato.relacionLaboral.value === 'HONORARIOS';
  const horas = contrato.horasSemanales.value;
  const cargas = contrato.cargas.value ?? 0;
  const cuenta = banco.numeroCuenta.value.trim();

  return [
    unir([
      personal.rut.value || personal.pasaporte.value,
      personal.fechaNacimiento.value &&
        `nació el ${formatearFecha(personal.fechaNacimiento.value)}`,
      contacto.email.value,
    ]),
    unir([
      `${contacto.direccion.value} ${contacto.numeroDireccion.value}`,
      etiqueta(catalogos.comunas, contacto.idComuna.value),
    ]),
    unir([
      honorarios
        ? 'Honorarios'
        : etiqueta(tiposContratoConRespaldo(catalogos.tiposContrato), contrato.tipoContrato.value),
      contrato.fechaIngreso.value && `desde el ${formatearFecha(contrato.fechaIngreso.value)}`,
      etiqueta(catalogos.departamentos, contrato.idDepartamentoEmpresa.value) ||
        etiqueta(catalogos.sucursales, contrato.idSucursal.value),
      contrato.cargo.value,
    ]),
    unir([
      montoConMoneda(contrato.sueldoBase.value, contrato.idMoneda.value, catalogos.monedas),
      !honorarios && horas ? plural(horas, 'hora', 'horas') : '',
    ]),
    unir([
      cargas ? plural(cargas, 'carga', 'cargas') : 'Sin cargas',
      contrato.zonaExtremaActiva.value && 'zona extrema',
      contrato.semanaCorridaActiva.value && 'semana corrida',
    ]),
    unir([
      describirRegimen(form, catalogos),
      etiqueta(catalogos.entidadesSalud, prevision.idSalud.value),
    ]),
    prevision.tipoRegimenPrevisional.value === 'AFP' && prevision.tieneApv.value
      ? etiqueta(catalogos.institucionesApv, prevision.idInstitucionApv.value)
      : 'Sin APVI',
    unir([
      etiqueta(catalogos.bancos, banco.idBanco.value),
      etiqueta(catalogos.tiposCuentaBancaria, banco.idTipoCuentaBancaria.value),
      cuenta && `terminada en ${cuenta.slice(-4)}`,
    ]),
    unir(
      CONDICIONES_TRABAJADOR_UI.filter((condicion) => perfil[condicion.controlName].value).map(
        (condicion) => condicion.label,
      ),
    ) || 'Ninguna',
  ];
}

function describirRegimen(form: EmpleadoFormGroup, catalogos: EmpleadoFormCatalogos): string {
  const prevision = form.controls.previsionSalud.controls;
  switch (prevision.tipoRegimenPrevisional.value) {
    case 'AFP':
      return nombreAfp(etiqueta(catalogos.afps, prevision.idAfp.value));
    case 'IPS':
      return 'IPS o ex caja';
    case 'NINGUNA':
      return 'Sin previsión';
    default:
      return '';
  }
}
