import type {
  EmpresaDetalle,
  EmpresaListadoFila,
  OrganismoMutualCatalogo,
} from '../models/empresa.model';

/** Empresa ficticia con todo lo que se necesita para declarar. */
export function empresaFicticia(cambios: Partial<EmpresaDetalle> = {}): EmpresaDetalle {
  return {
    idEmpresa: 7,
    rut: '76000000',
    dv: '0',
    razonSocial: 'Empresa Prueba SpA',
    nombreFantasia: null,
    giro: 'Comercio',
    actividadEconomica: null,
    representanteLegalNombre: 'Rosa Prueba',
    representanteLegalRut: '11111111',
    representanteLegalDv: '1',
    representanteLegalEmail: null,
    representanteLegalTelefono: null,
    emailContacto: 'contacto@ejemplo.test',
    telefonoContacto: null,
    direccionLinea1: 'Los Aromos 100',
    direccionLinea2: null,
    comuna: 'Curicó',
    ciudad: null,
    region: 'Maule',
    codigoPostal: null,
    aplicaMutual: true,
    idOrganismoMutual: 1,
    tasaAdicionalDiferenciada: 1.02,
    fuenteResolucionOCertificado: null,
    vigenciaInicio: null,
    vigenciaFin: null,
    metodoDescuentoAusencias: 'BASE_30',
    plan: null,
    ...cambios,
  };
}

export function filaFicticia(cambios: Partial<EmpresaListadoFila> = {}): EmpresaListadoFila {
  return {
    idEmpresa: 7,
    rutFormateado: '76.000.000-0',
    razonSocial: 'Empresa Prueba SpA',
    nombreFantasia: null,
    comuna: 'Curicó',
    mutual: { codigo: 'ACHS', nombre: 'Asociacion Chilena de Seguridad' },
    metodoDescuentoAusencias: 'BASE_30',
    plan: null,
    faltan: [],
    ...cambios,
  };
}

export const MUTUALES_FICTICIAS: OrganismoMutualCatalogo[] = [
  {
    idOrganismoMutual: 1,
    codigo: 'ACHS',
    nombre: 'Asociacion Chilena de Seguridad',
    tipo: 'MUTUAL',
    vigente: true,
  },
  { idOrganismoMutual: 2, codigo: 'ISL', nombre: 'ISL', tipo: 'PUBLICO', vigente: true },
];
