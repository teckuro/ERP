import { NOMBRES_PLAN, type PlanEmpresa } from '../../../core/plan-empresa/plan-empresa.rules';
import type { ShellAviso } from '../../../layout/shell-page-context.service';
import { textoBusqueda } from '../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatRut } from '../../empleados/mappers/empleado-listado.mapper';
import { nombreMutual } from '../../parametros-generales/presenters/parametros-vista.presenter';
import type { EmpresaVista, PestanaEmpresa } from '../models/empresa-vista.model';
import type {
  EmpresaDetalle,
  EmpresaListadoFila,
  FaltanteEmpresa,
  MetodoDescuentoAusenciasEmpresa,
  OrganismoMutualCatalogo,
} from '../models/empresa.model';

const NOMBRES_FALTANTE: Readonly<Record<FaltanteEmpresa, string>> = {
  comuna: 'la comuna',
  mutual: 'la mutual',
  tasa: 'la tasa de la mutual',
  direccion: 'la dirección',
  giro: 'el giro',
  representante: 'el representante',
  rutRepresentante: 'el RUT del representante',
};
const PARA_DECLARAR: readonly FaltanteEmpresa[] = ['comuna', 'mutual', 'tasa'];

export const TEXTOS_AUSENCIAS: Readonly<Record<MetodoDescuentoAusenciasEmpresa, string>> = {
  BASE_30: 'Sobre 30 días',
  DIAS_MES: 'Sobre los días del mes',
};

/** Sin plan se dice, porque la empresa usa todo. */
export const nombrePlan = (plan: PlanEmpresa | null): string =>
  plan ? NOMBRES_PLAN[plan] : 'Sin plan';

/** «Falta la comuna y la mutual». Vacío si no falta nada. */
export function textoFaltantes(faltan: readonly FaltanteEmpresa[]): string {
  const nombres = faltan.map((faltante) => NOMBRES_FALTANTE[faltante]);
  const ultimo = nombres.pop();
  if (!ultimo) return '';
  return `Falta ${nombres.length ? `${nombres.join(', ')} y ${ultimo}` : ultimo}`;
}

export function presentarEmpresas(
  empresas: readonly EmpresaListadoFila[],
  trabajadores: ReadonlyMap<number, number>,
): EmpresaVista[] {
  return empresas.map((empresa) => ({
    ...empresa,
    mutualNombre: empresa.mutual ? nombreMutual(empresa.mutual) : '',
    ausencias: TEXTOS_AUSENCIAS[empresa.metodoDescuentoAusencias],
    planNombre: nombrePlan(empresa.plan),
    trabajadores: trabajadores.get(empresa.idEmpresa) ?? null,
    completa: empresa.faltan.length ? 'no' : 'si',
    datosTexto: textoFaltantes(empresa.faltan.slice(0, 2)) || 'Completos',
    busqueda: textoBusqueda([empresa.razonSocial, empresa.nombreFantasia, empresa.rutFormateado]),
  }));
}

export interface ParEmpresa {
  nombre: string;
  valor: string;
}

/** Datos de una pestaña. Lo que falta no se lista: lo dice la marca de arriba. */
export function paresEmpresa(
  empresa: EmpresaDetalle,
  mutuales: readonly OrganismoMutualCatalogo[],
  pestana: PestanaEmpresa,
): ParEmpresa[] {
  const mutual = mutuales.find((otra) => otra.idOrganismoMutual === empresa.idOrganismoMutual);
  const { representanteLegalRut: rut, representanteLegalDv: dv } = empresa;
  const fecha = (valor: string | null) => (valor ? formatearFecha(valor) : null);
  const pares: Readonly<Record<PestanaEmpresa, readonly [string, string | null][]>> = {
    datos: [
      ['Plan', nombrePlan(empresa.plan)],
      ['Razón social', empresa.razonSocial],
      ['Nombre de fantasía', empresa.nombreFantasia],
      ['RUT', formatRut(empresa.rut, empresa.dv)],
      ['Giro', empresa.giro],
      ['Actividad económica', empresa.actividadEconomica],
      ['Dirección', empresa.direccionLinea1],
      ['Oficina o depto.', empresa.direccionLinea2],
      ['Comuna', empresa.comuna],
      ['Ciudad', empresa.ciudad],
      ['Región', empresa.region],
      ['Código postal', empresa.codigoPostal],
    ],
    contacto: [
      ['Correo', empresa.emailContacto],
      ['Teléfono', empresa.telefonoContacto],
      ['Representante legal', empresa.representanteLegalNombre],
      ['RUT del representante', rut && dv ? formatRut(rut, dv) : rut],
      ['Correo del representante', empresa.representanteLegalEmail],
      ['Teléfono del representante', empresa.representanteLegalTelefono],
    ],
    mutual: [
      ['Mutual', empresa.aplicaMutual && mutual ? nombreMutual(mutual) : null],
      ['Tasa adicional', textoTasa(empresa)],
      ['Resolución o certificado', empresa.fuenteResolucionOCertificado],
      ['Vigente desde', fecha(empresa.vigenciaInicio)],
      ['Vigente hasta', fecha(empresa.vigenciaFin)],
      ['Días no trabajados', TEXTOS_AUSENCIAS[empresa.metodoDescuentoAusencias]],
    ],
  };
  return pares[pestana].flatMap(([nombre, valor]) => (valor?.trim() ? [{ nombre, valor }] : []));
}

function textoTasa({ aplicaMutual, tasaAdicionalDiferenciada }: EmpresaDetalle): string | null {
  return aplicaMutual && tasaAdicionalDiferenciada !== null
    ? `${String(tasaAdicionalDiferenciada).replace('.', ',')} %`
    : null;
}

export function avisoEmpresas(empresas: readonly EmpresaVista[]): Omit<ShellAviso, 'accion'> {
  const incompletas = empresas.filter((empresa) => empresa.faltan.length > 0);
  if (incompletas.length === 0) {
    return {
      contexto: 'Datos completos',
      titulo: empresas.length === 1 ? 'Su empresa puede declarar' : 'Todas pueden declarar',
    };
  }
  const paraDeclarar = incompletas.some(({ faltan }) =>
    faltan.some((faltante) => PARA_DECLARAR.includes(faltante)),
  );
  return {
    contexto: incompletas[0].razonSocial,
    titulo: paraDeclarar ? 'Faltan datos para declarar' : 'Faltan datos de la empresa',
    detalle: `${textoFaltantes(incompletas[0].faltan)}.`,
    cantidad: incompletas.length,
  };
}
