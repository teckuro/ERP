/** CALC-SRV-01: última verificación en el servidor del cálculo de una nómina. */
export interface VerificacionCalculoServidor {
  nominaPeriodoId: string;
  /** Snapshot comparado; la verificación vale solo si coincide con el cálculo vigente. */
  idCalculoPeriodo: number | null;
  coincide: boolean;
  trabajadoresComparados: number;
  trabajadoresConDiferencia: number;
  verificadoAt: string;
}
