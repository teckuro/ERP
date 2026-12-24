import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PerfilAcceso, UsuarioErp } from '../../models/administracion.model';
import { presentarPerfiles } from '../../presenters/administracion-vista.presenter';
import { perfilFicticio, usuarioFicticio } from '../../testing/administracion.fixtures';
import { PanelPerfilComponent } from './panel-perfil.component';

describe('PanelPerfilComponent', () => {
  let fixture: ComponentFixture<PanelPerfilComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const estado = () => el().querySelector<HTMLButtonElement>('[data-testid="estado-perfil"]');
  const abrir = async (perfil: Partial<PerfilAcceso>, usuarios: UsuarioErp[] | null) => {
    const [vista] = presentarPerfiles([perfilFicticio(perfil)], usuarios);
    fixture.componentRef.setInput('perfil', vista);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(PanelPerfilComponent);
    fixture.componentRef.setInput('perfiles', [perfilFicticio()]);
    await fixture.whenStable();
  });

  it('crea un perfil con sus ajustes y no repite nombres', () => {
    const guardar = vi.fn();
    const panel = fixture.componentInstance;
    panel.guardar.subscribe(guardar);
    panel.cambiar({ nombre: 'Operador' });
    panel.enviar();
    expect(panel.errores().nombre).toBe('Ya existe un perfil con ese nombre.');
    expect(guardar).not.toHaveBeenCalled();

    panel.cambiar({ nombre: 'Contador externo' });
    panel.elegirAcceso('empleados', 'sin');
    panel.enviar();
    expect(guardar).toHaveBeenCalledWith({
      idPerfil: null,
      nombre: 'Contador externo',
      descripcion: null,
      rolBase: 'consulta_remuneraciones',
      permisos: { empleados: { ver: false, editar: false } },
    });
  });

  it('cambiar el nivel vuelve a sus permisos habituales', () => {
    const panel = fixture.componentInstance;
    panel.elegirAcceso('empleados', 'sin');
    panel.elegirNivel('operador_remuneraciones');
    expect(panel.formulario().accesos.empleados).toBe('editar');
  });

  it('no ofrece editar reportes ni elegir la pantalla Administrador', () => {
    const { pantallas } = fixture.componentInstance;
    expect(pantallas.map(({ id }) => String(id))).not.toContain('administracion');
    const reportes = pantallas.find(({ id }) => id === 'reportes');
    expect(reportes?.accesos.map(({ id }) => id)).toEqual(['sin', 'ver']);
  });

  it('el administrador del sistema no elige pantalla por pantalla', async () => {
    await abrir({ rolBase: 'admin_sistema' }, []);
    expect(el().querySelector('.opciones')).toBeNull();
    expect(el().textContent).toContain('acceso completo');
  });

  it('solo se desactiva un perfil que nadie usa', async () => {
    await abrir({}, [usuarioFicticio()]);
    expect(estado()).toBeNull();
    await abrir({}, null);
    expect(estado()).toBeNull();
    await abrir({}, []);
    expect(estado()?.textContent?.trim()).toBe('Desactivar');
  });

  it('un perfil desactivado se puede activar', async () => {
    const activar = vi.fn();
    fixture.componentInstance.activar.subscribe(activar);
    await abrir({ activo: false }, []);
    estado()!.click();
    expect(activar).toHaveBeenCalledWith(true);
  });
});
