import { describe, expect, it } from 'vitest';

import {
  ayudaAvanceParametrosConBase,
  debeConfirmarParametrosAlSalir,
  parametrosYaNoCambian,
  resolverAccionPrincipalShellParametros,
  resolverPermisosRecargaBase,
  vuelveABorradorTrasParametros,
} from './nomina-parametros-base-acceso.rules';

describe('nomina-parametros-base-acceso.rules', () => {
  it('permite recarga solo a admin', () => {
    expect(resolverPermisosRecargaBase(true).puedeRecargarBase).toBe(true);
    expect(resolverPermisosRecargaBase(false).puedeActualizarBaseEnDiferencias).toBe(false);
  });

  it('usa Confirmar parámetros sin base y Continuar a dotación con base', () => {
    expect(
      resolverAccionPrincipalShellParametros({
        hayBaseGuardada: false,
        validando: false,
        loading: false,
      }).label,
    ).toBe('Confirmar parámetros');
    expect(
      resolverAccionPrincipalShellParametros({
        hayBaseGuardada: true,
        validando: false,
        loading: false,
      }).label,
    ).toBe('Continuar a dotación');
    expect(
      resolverAccionPrincipalShellParametros({
        hayBaseGuardada: true,
        validando: false,
        loading: false,
        hayDiferencias: true,
      }).label,
    ).toBe('Revisar y continuar');
  });

  it('no pregunta al salir de Parámetros si ya se confirmaron, si solo consulta o si está liquidada', () => {
    const abierta = { estado: 'borrador', yaConfirmados: false, puedeEscribir: true } as const;
    expect(debeConfirmarParametrosAlSalir(abierta)).toBe(true);
    expect(debeConfirmarParametrosAlSalir({ ...abierta, yaConfirmados: true })).toBe(false);
    expect(debeConfirmarParametrosAlSalir({ ...abierta, puedeEscribir: false })).toBe(false);
    expect(debeConfirmarParametrosAlSalir({ ...abierta, estado: 'liquidada' })).toBe(false);
  });

  it.each(['liquidada', 'cerrada', 'anulada'] as const)(
    'una nómina %s no cambia sus parámetros ni vuelve a borrador',
    (estado) => {
      expect(parametrosYaNoCambian(estado)).toBe(true);
      expect(vuelveABorradorTrasParametros(estado, 'actualizadaExplicitamente')).toBe(false);
    },
  );

  it('mantener los parámetros no deshace el cálculo ni la aprobación', () => {
    expect(vuelveABorradorTrasParametros('aprobada', 'existenteMantenidaConDiferencias')).toBe(
      false,
    );
    expect(vuelveABorradorTrasParametros('calculada', 'existenteSinDiferencias')).toBe(false);
    expect(vuelveABorradorTrasParametros('calculada', null)).toBe(false);
  });

  it('guardar o actualizar parámetros en una nómina abierta la deja en borrador', () => {
    expect(vuelveABorradorTrasParametros('borrador', 'recienGuardada')).toBe(true);
    expect(vuelveABorradorTrasParametros('calculada', 'actualizadaExplicitamente')).toBe(true);
  });

  it('ayuda con base preparada orienta a continuar', () => {
    expect(ayudaAvanceParametrosConBase({ esAdmin: false, hayDiferencias: false })).toContain(
      'Continuar a dotación',
    );
  });
});
