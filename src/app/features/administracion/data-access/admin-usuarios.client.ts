/**
 * Cliente de la Edge Function `admin-usuarios` (crear/listar/gestionar usuarios).
 * Requiere sesión con rol admin del sistema; la función valida el JWT en servidor.
 */

import { Injectable } from '@angular/core';

import { injectSupabase } from '../../../core/services/supabase.service';
import type { CrearUsuarioInput, EditarUsuarioInput, UsuarioErp } from '../models/administracion.model';

const FUNCTION_NAME = 'admin-usuarios';

interface AdminUsuariosResponse {
  usuarios?: UsuarioErp[];
  usuario?: UsuarioErp;
  ok?: boolean;
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class AdminUsuariosClient {
  private readonly supabase = injectSupabase();

  async listar(): Promise<UsuarioErp[]> {
    const data = await this.invocar({ accion: 'listar' });
    return data.usuarios ?? [];
  }

  async crear(input: CrearUsuarioInput): Promise<UsuarioErp> {
    const data = await this.invocar({
      accion: 'crear',
      email: input.email,
      password: input.password,
      nombre: input.nombre,
      idPerfil: input.idPerfil,
    });
    if (!data.usuario) {
      throw new Error('No fue posible crear el usuario.');
    }
    return data.usuario;
  }

  async editar(input: EditarUsuarioInput): Promise<UsuarioErp> {
    const data = await this.invocar({ accion: 'editar', ...input });
    if (!data.usuario) {
      throw new Error('No fue posible guardar los cambios del usuario.');
    }
    return data.usuario;
  }

  async enviarRecuperacion(userId: string): Promise<void> {
    await this.invocar({ accion: 'enviar_recuperacion', userId });
  }

  async desactivar(userId: string): Promise<UsuarioErp> {
    const data = await this.invocar({ accion: 'desactivar', userId });
    if (!data.usuario) {
      throw new Error('No fue posible desactivar el usuario.');
    }
    return data.usuario;
  }

  async reactivar(userId: string): Promise<UsuarioErp> {
    const data = await this.invocar({ accion: 'reactivar', userId });
    if (!data.usuario) {
      throw new Error('No fue posible reactivar el usuario.');
    }
    return data.usuario;
  }

  private async invocar(body: Record<string, unknown>): Promise<AdminUsuariosResponse> {
    const {
      data: { session },
    } = await this.supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Debe iniciar sesión para administrar usuarios.');
    }

    const { data, error } = await this.supabase.functions.invoke<AdminUsuariosResponse>(
      FUNCTION_NAME,
      { body },
    );

    if (error) {
      throw new Error(await this.mensajeDesdeError(error));
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data ?? {};
  }

  private async mensajeDesdeError(error: { message: string; context?: Response }): Promise<string> {
    const response = error.context;
    if (response) {
      try {
        const body = (await response.clone().json()) as { error?: string; message?: string };
        const detalle = body?.error ?? body?.message;
        if (detalle) return detalle;
      } catch {
        /* cuerpo no JSON */
      }
      if (response.status === 404) {
        return 'La administración de usuarios no está disponible en el servidor. Contacte a soporte.';
      }
    }
    return 'No fue posible completar la operación de usuarios.';
  }
}
