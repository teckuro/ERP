import type {
  CatalogoLreOpcion,
  ConceptoMantenimientoFila,
} from '../models/haber-descuento-asignacion.model';

/** Concepto ficticio de la empresa, con código y activo. */
export function conceptoFicticio(
  cambios: Partial<ConceptoMantenimientoFila> = {},
): ConceptoMantenimientoFila {
  return {
    idConcepto: 1,
    codigo: 'COMISIONES',
    codigoMotor: null,
    nombre: 'Comisiones',
    tipo: 'HABER',
    naturaleza: 'IMPONIBLE',
    idCatalogoLre: 3,
    codigoLre: '2103',
    nombreLre: 'Comisiones',
    moduloLre: null,
    grupoLre: null,
    clasificacionLre: null,
    imponible: true,
    tributable: true,
    afectaAfp: true,
    afectaSalud: true,
    afectaAfc: true,
    afectaSis: false,
    afectaLiquido: true,
    esSistema: false,
    vigente: true,
    vigenciaInicio: null,
    vigenciaFin: null,
    ordenImpresion: 100,
    calculoAutomatico: false,
    proporcionalDias: false,
    afectoSemanaCorrida: false,
    afectoHorasExtra: false,
    estrategiaLre: 'DIRECTO',
    requiereExportacionLre: true,
    observacionNormativaLre: null,
    ...cambios,
  };
}

export function codigoFicticio(idCatalogoLre: number, codigoLre: string): CatalogoLreOpcion {
  return {
    idCatalogoLre,
    codigoLre,
    nombreLre: `Código ${codigoLre}`,
    moduloLre: 'HABERES',
    grupoLre: null,
    clasificacionLre: null,
  };
}
