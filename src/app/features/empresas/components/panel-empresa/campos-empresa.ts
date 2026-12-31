import type { FormularioEmpresa, PestanaEmpresa } from '../../models/empresa-vista.model';

type CampoTexto = Exclude<
  keyof FormularioEmpresa,
  | 'aplicaMutual'
  | 'idOrganismoMutual'
  | 'metodoDescuentoAusencias'
  | 'plan'
  | 'tasaAdicionalDiferenciada'
>;

export interface CampoEmpresa {
  id: CampoTexto;
  nombre: string;
  control: 'texto' | 'comuna' | 'fecha';
  /** Usa todo el ancho del panel. */
  ancho?: boolean;
  opcional?: boolean;
  nota?: string;
  modo?: 'email' | 'tel' | 'decimal';
}

export interface CamposPestana {
  principales: readonly CampoEmpresa[];
  /** Detrás de «Más datos»: casi nunca cambian. */
  otros: readonly CampoEmpresa[];
}

const texto = (id: CampoTexto, nombre: string, mas: Partial<CampoEmpresa> = {}): CampoEmpresa => ({
  id,
  nombre,
  control: 'texto',
  ...mas,
});
const opcional = { opcional: true } as const;

export const CAMPOS_EMPRESA: Readonly<Record<PestanaEmpresa, CamposPestana>> = {
  datos: {
    principales: [
      texto('razonSocial', 'Razón social', { ancho: true }),
      texto('giro', 'Giro', { ancho: true }),
      texto('direccionLinea1', 'Dirección'),
      { id: 'comuna', nombre: 'Comuna', control: 'comuna' },
    ],
    otros: [
      texto('direccionLinea2', 'Oficina o depto.', opcional),
      texto('ciudad', 'Ciudad', opcional),
      texto('codigoPostal', 'Código postal', opcional),
      texto('nombreFantasia', 'Nombre de fantasía', opcional),
      texto('actividadEconomica', 'Actividad económica', { ...opcional, ancho: true }),
    ],
  },
  contacto: {
    principales: [
      texto('emailContacto', 'Correo', { ancho: true, modo: 'email' }),
      texto('telefonoContacto', 'Teléfono', { ...opcional, ancho: true, modo: 'tel' }),
      texto('representanteLegalNombre', 'Representante legal'),
      texto('rutRepresentante', 'RUT del representante'),
    ],
    otros: [
      texto('representanteLegalEmail', 'Correo del representante', {
        ...opcional,
        ancho: true,
        modo: 'email',
      }),
      texto('representanteLegalTelefono', 'Teléfono del representante', {
        ...opcional,
        ancho: true,
        modo: 'tel',
      }),
    ],
  },
  mutual: {
    principales: [
      texto('tasa', 'Tasa adicional (%)', {
        modo: 'decimal',
        nota: 'Está en la resolución de su mutual. Si no tiene, escriba 0.',
      }),
    ],
    otros: [
      texto('fuenteResolucionOCertificado', 'Resolución o certificado', {
        ...opcional,
        ancho: true,
      }),
      { id: 'vigenciaInicio', nombre: 'Vigente desde', control: 'fecha', opcional: true },
      { id: 'vigenciaFin', nombre: 'Vigente hasta', control: 'fecha', opcional: true },
    ],
  },
};
