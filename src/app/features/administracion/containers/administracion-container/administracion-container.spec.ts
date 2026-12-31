import { PlanEmpresaStore } from '../../../../core/plan-empresa/plan-empresa.store';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { EmpresaActivaService } from '../../../../core/services/empresa-activa.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { PARAMETROS_EJEMPLO_RESPALDO } from '../../../../shared/components/documento-liquidacion-sheet';
import { CONFIG_DOCUMENTO_DEFECTO } from '../../models/administracion.model';
import { AdministracionService } from '../../services/administracion.service';
import {
  cambioFicticio,
  registroFicticio,
  perfilFicticio,
  usuarioFicticio,
} from '../../testing/administracion.fixtures';
import { PlantillasContratoService } from '../../services/plantillas-contrato.service';
import { AdministracionContainer } from './administracion-container';

describe('AdministracionContainer', () => {
  let fixture: ComponentFixture<AdministracionContainer>;
  let pantalla: AdministracionContainer;
  const servicio = {
    listarUsuarios: vi.fn(),
    listarPerfiles: vi.fn(),
    listarCambios: vi.fn(),
    obtenerConfigDocumento: vi.fn(),
    obtenerDetalleEmpresaDocumento: vi.fn(),
    obtenerParametrosEjemplo: vi.fn(),
    crearUsuario: vi.fn(),
    editarUsuario: vi.fn(),
    enviarRecuperacion: vi.fn(),
    desactivarUsuario: vi.fn(),
    reactivarUsuario: vi.fn(),
    guardarPerfil: vi.fn(),
    guardarConfigDocumento: vi.fn(),
    subirLogo: vi.fn(),
  };
  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };
  const crear = async () => {
    fixture = TestBed.createComponent(AdministracionContainer);
    pantalla = fixture.componentInstance;
    fixture.detectChanges();
    await esperar();
    await esperar();
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    servicio.listarUsuarios.mockResolvedValue([
      usuarioFicticio(),
      usuarioFicticio({ id: 'u2', nombre: 'Persona Dos', debeCambiarPassword: true }),
    ]);
    servicio.listarPerfiles.mockResolvedValue([perfilFicticio()]);
    servicio.listarCambios.mockResolvedValue({
      administracion: [cambioFicticio()],
      registro: [registroFicticio()],
    });
    servicio.obtenerConfigDocumento.mockResolvedValue(CONFIG_DOCUMENTO_DEFECTO);
    servicio.obtenerDetalleEmpresaDocumento.mockRejectedValue(new Error('sin detalle'));
    servicio.obtenerParametrosEjemplo.mockResolvedValue(PARAMETROS_EJEMPLO_RESPALDO);
    TestBed.configureTestingModule({
      providers: [
        { provide: AdministracionService, useValue: servicio },
        {
          provide: PlantillasContratoService,
          useValue: { listar: () => Promise.resolve({ exigirRevision: false, plantillas: [] }) },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }) } },
        { provide: EmpresaActivaService, useValue: { empresa: signal(null) } },
      ],
    });
  });

  afterEach(() => localStorage.clear());

  it('desde el aviso se abre a quien falta por entrar', async () => {
    await crear();
    const { aviso } = TestBed.inject(ShellPageContextService).context();
    expect(aviso).toMatchObject({ titulo: '2 personas con acceso', cantidad: 1 });
    aviso?.accion?.ejecutar();
    expect(pantalla.panelUsuario()?.usuario?.nombre).toBe('Persona Dos');
  });

  it('si fallan los usuarios, los perfiles se ven igual y sin afirmar que nadie los usa', async () => {
    servicio.listarUsuarios.mockRejectedValue(new Error('Failed to fetch'));
    await crear();
    expect(pantalla.errorUsuarios()).toBeTruthy();
    expect(texto()).not.toContain('Failed to fetch');
    pantalla.cambiarVista('perfiles');
    fixture.detectChanges();
    expect(pantalla.perfiles()[0].usan).toBeNull();
    expect(texto()).toContain('Operador');
  });

  it('al crear un usuario deja a la vista su contraseña temporal', async () => {
    await crear();
    const datos = {
      nombre: 'Persona Tres',
      email: 'persona.tres@empresa.test',
      idPerfil: 1,
      password: 'Temporal-123',
    };
    servicio.crearUsuario.mockResolvedValue(usuarioFicticio({ id: 'u3' }));
    pantalla.abrir({ tipo: 'usuario', id: null });
    await pantalla.crearUsuario(datos);
    expect(pantalla.panelUsuario()?.creado).toEqual(datos);
    expect(servicio.listarUsuarios).toHaveBeenCalledTimes(2);
    pantalla.cerrarPanel();
    expect(pantalla.panelUsuario()).toBeNull();
  });

  it('si falla el guardado, el panel sigue abierto con el motivo', async () => {
    await crear();
    pantalla.abrir({ tipo: 'usuario', id: 'u2' });
    servicio.desactivarUsuario.mockRejectedValue(new Error('detalle interno'));
    await pantalla.cambiarAcceso(false);
    expect(pantalla.panelUsuario()).not.toBeNull();
    expect(pantalla.errorPanel()).toBeTruthy();

    servicio.desactivarUsuario.mockResolvedValue(usuarioFicticio());
    await pantalla.cambiarAcceso(false);
    expect(servicio.desactivarUsuario).toHaveBeenLastCalledWith('u2');
    expect(pantalla.panel()).toBeNull();
    expect(pantalla.avisoBreve()).toBe('Persona Dos ya no puede entrar');
  });

  it('desactivar un perfil no reescribe sus otros datos', async () => {
    await crear();
    pantalla.cambiarVista('perfiles');
    pantalla.abrir({ tipo: 'perfil', id: 1 });
    servicio.guardarPerfil.mockResolvedValue(perfilFicticio({ activo: false }));
    await pantalla.cambiarEstadoPerfil(false);
    expect(servicio.guardarPerfil).toHaveBeenCalledWith({ idPerfil: 1, activo: false });
  });

  it('el historial se pide al abrirlo y cada vez que se vuelve', async () => {
    await crear();
    expect(servicio.listarCambios).not.toHaveBeenCalled();
    pantalla.cambiarVista('historial');
    await esperar();
    expect(texto()).toContain('Usuario creado');
    expect(texto()).toContain('Cuenta bancaria modificada');
    pantalla.cambiarVista('usuarios');
    pantalla.cambiarVista('historial');
    expect(servicio.listarCambios).toHaveBeenCalledTimes(2);
  });

  it('no deja las plantillas de contrato con cambios sin preguntar', async () => {
    await crear();
    pantalla.cambiarVista('plantillas');
    await esperar();
    pantalla.plantillaSinGuardar.set(true);
    pantalla.cambiarVista('usuarios');
    expect(pantalla.vista()).toBe('plantillas');
    TestBed.inject(CambiosSinGuardarService).descartar();
    expect(pantalla.vista()).toBe('usuarios');
    expect(pantalla.plantillaSinGuardar()).toBe(false);
  });

  it('no deja la pestaña del formato con cambios sin preguntar', async () => {
    await crear();
    pantalla.cambiarVista('formato');
    pantalla.cambiarFormato({ textoPie: 'Felices fiestas' });
    pantalla.cambiarVista('perfiles');
    expect(pantalla.vista()).toBe('formato');
    const cambios = TestBed.inject(CambiosSinGuardarService);
    cambios.seguirEditando();
    expect(pantalla.config().textoPie).toBe('Felices fiestas');
    expect(cambios.hayCambios()).toBe(true);

    pantalla.cambiarVista('perfiles');
    cambios.descartar();
    expect(pantalla.vista()).toBe('perfiles');
    expect(pantalla.formatoModificado()).toBe(false);
    expect(cambios.hayCambios()).toBe(false);
  });

  it('si falla guardar el formato, conserva lo escrito', async () => {
    await crear();
    pantalla.cambiarVista('formato');
    pantalla.cambiarFormato({ textoPie: 'Felices fiestas' });
    servicio.guardarConfigDocumento.mockRejectedValue(new Error('x'));
    await pantalla.guardarFormato();
    expect(pantalla.errorFormato()).toBeTruthy();
    expect(pantalla.config().textoPie).toBe('Felices fiestas');

    servicio.guardarConfigDocumento.mockImplementation((config) => Promise.resolve(config));
    await pantalla.guardarFormato();
    expect(pantalla.formatoModificado()).toBe(false);
    expect(pantalla.errorFormato()).toBe('');
  });

  it('perfiles a medida e historial son del plan Avanzado (PLAN-01)', async () => {
    await crear();
    const ids = () => pantalla.pestanas().map(({ id }) => id);
    expect(ids()).toEqual(['usuarios', 'perfiles', 'formato', 'plantillas', 'historial']);
    TestBed.inject(PlanEmpresaStore).plan.set('completo');
    expect(ids()).toEqual(['usuarios', 'formato', 'plantillas']);
    TestBed.inject(PlanEmpresaStore).plan.set(null);
  });
});
