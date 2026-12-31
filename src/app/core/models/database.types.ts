export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      administracion_uso: {
        Row: {
          cantidad: number
          id_usuario: string
          ventana_inicio: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          id_usuario: string
          ventana_inicio: string
        }
        Update: {
          cantidad?: number
          id_usuario?: string
          ventana_inicio?: string
        }
        Relationships: []
      }
      afc_parametro: {
        Row: {
          aplica_seguro: boolean
          aplica_trabajador: boolean
          codigo_tipo_contrato: Database["public"]["Enums"]["tipo_contrato_enum"]
          id_afc_parametro: number
          observacion: string | null
          periodo: string | null
          tasa_empleador: number
          tasa_trabajador: number
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          aplica_seguro?: boolean
          aplica_trabajador?: boolean
          codigo_tipo_contrato: Database["public"]["Enums"]["tipo_contrato_enum"]
          id_afc_parametro?: number
          observacion?: string | null
          periodo?: string | null
          tasa_empleador?: number
          tasa_trabajador?: number
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          aplica_seguro?: boolean
          aplica_trabajador?: boolean
          codigo_tipo_contrato?: Database["public"]["Enums"]["tipo_contrato_enum"]
          id_afc_parametro?: number
          observacion?: string | null
          periodo?: string | null
          tasa_empleador?: number
          tasa_trabajador?: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: []
      }
      afp: {
        Row: {
          codigo: string | null
          comision: number | null
          forma_pago_apvi: number | null
          id_afp: number
          nombre: string
          periodo: string | null
          sis: number | null
          tasa_empleador: number | null
          tasa_obligatoria: number | null
          vigencia_fin: string | null
          vigencia_inicio: string | null
          vigente: boolean | null
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          comision?: number | null
          forma_pago_apvi?: number | null
          id_afp?: number
          nombre: string
          periodo?: string | null
          sis?: number | null
          tasa_empleador?: number | null
          tasa_obligatoria?: number | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
          vigente?: boolean | null
        }
        Update: {
          codigo?: string | null
          comision?: number | null
          forma_pago_apvi?: number | null
          id_afp?: number
          nombre?: string
          periodo?: string | null
          sis?: number | null
          tasa_empleador?: number | null
          tasa_obligatoria?: number | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
          vigente?: boolean | null
        }
        Relationships: []
      }
      afp_vigencia: {
        Row: {
          comision: number
          forma_pago_apvi: number | null
          id_afp: number
          id_afp_vigencia: number
          sis: number
          tasa_empleador: number
          tasa_obligatoria: number
          tope_imponible_uf: number | null
          vigencia_fin: string | null
          vigencia_inicio: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          comision?: number
          forma_pago_apvi?: number | null
          id_afp: number
          id_afp_vigencia?: number
          sis?: number
          tasa_empleador?: number
          tasa_obligatoria?: number
          tope_imponible_uf?: number | null
          vigencia_fin?: string | null
          vigencia_inicio: string
          vigente?: boolean
        }
        Update: {
          comision?: number
          forma_pago_apvi?: number | null
          id_afp?: number
          id_afp_vigencia?: number
          sis?: number
          tasa_empleador?: number
          tasa_obligatoria?: number
          tope_imponible_uf?: number | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "afp_vigencia_id_afp_fkey"
            columns: ["id_afp"]
            isOneToOne: false
            referencedRelation: "afp"
            referencedColumns: ["id_afp"]
          },
        ]
      }
      anexo_contrato: {
        Row: {
          fecha_cambio: string
          id_anexo: number
          id_contrato: number
          observacion: string | null
          sueldo_base_nuevo: number | null
        }
        ComputedFields: never
        Insert: {
          fecha_cambio: string
          id_anexo?: number
          id_contrato: number
          observacion?: string | null
          sueldo_base_nuevo?: number | null
        }
        Update: {
          fecha_cambio?: string
          id_anexo?: number
          id_contrato?: number
          observacion?: string | null
          sueldo_base_nuevo?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "anexo_contrato_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "anexo_contrato_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      apv: {
        Row: {
          deposito_convenido_apvi: number
          id_apv: number
          id_contrato: number
          id_forma_pago_apv: number
          id_institucion_apv: number
          id_moneda: number
          monto: number
          regimen_tributario: string | null
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          deposito_convenido_apvi?: number
          id_apv?: number
          id_contrato: number
          id_forma_pago_apv: number
          id_institucion_apv: number
          id_moneda: number
          monto: number
          regimen_tributario?: string | null
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          deposito_convenido_apvi?: number
          id_apv?: number
          id_contrato?: number
          id_forma_pago_apv?: number
          id_institucion_apv?: number
          id_moneda?: number
          monto?: number
          regimen_tributario?: string | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "apv_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "apv_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "apv_id_forma_pago_apv_fkey"
            columns: ["id_forma_pago_apv"]
            isOneToOne: false
            referencedRelation: "forma_pago_apv"
            referencedColumns: ["id_forma_pago_apv"]
          },
          {
            foreignKeyName: "apv_id_institucion_apv_fkey"
            columns: ["id_institucion_apv"]
            isOneToOne: false
            referencedRelation: "institucion_apv"
            referencedColumns: ["id_institucion_apv"]
          },
          {
            foreignKeyName: "apv_id_moneda_fkey"
            columns: ["id_moneda"]
            isOneToOne: false
            referencedRelation: "moneda"
            referencedColumns: ["id_moneda"]
          },
        ]
      }
      asistente_uso: {
        Row: {
          cantidad: number
          id_usuario: string
          ventana_inicio: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          id_usuario: string
          ventana_inicio: string
        }
        Update: {
          cantidad?: number
          id_usuario?: string
          ventana_inicio?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          datos_json: Json | null
          esquema_tabla: string | null
          fecha: string | null
          id: number
          id_registro: number | null
          operacion: string | null
          usuario: string | null
        }
        ComputedFields: never
        Insert: {
          datos_json?: Json | null
          esquema_tabla?: string | null
          fecha?: string | null
          id?: number
          id_registro?: number | null
          operacion?: string | null
          usuario?: string | null
        }
        Update: {
          datos_json?: Json | null
          esquema_tabla?: string | null
          fecha?: string | null
          id?: number
          id_registro?: number | null
          operacion?: string | null
          usuario?: string | null
        }
        Relationships: []
      }
      auditoria_administracion: {
        Row: {
          accion: string
          detalle: NonNullable<Json>
          fecha: string
          id_actor: string | null
          id_auditoria: number
          id_empresa: number
          id_perfil: number | null
          id_usuario_objetivo: string | null
          resultado: string
        }
        ComputedFields: never
        Insert: {
          accion: string
          detalle?: NonNullable<Json>
          fecha?: string
          id_actor?: string | null
          id_auditoria?: never
          id_empresa: number
          id_perfil?: number | null
          id_usuario_objetivo?: string | null
          resultado?: string
        }
        Update: {
          accion?: string
          detalle?: NonNullable<Json>
          fecha?: string
          id_actor?: string | null
          id_auditoria?: never
          id_empresa?: number
          id_perfil?: number | null
          id_usuario_objetivo?: string | null
          resultado?: string
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_administracion_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
        ]
      }
      banco: {
        Row: {
          activo: boolean
          codigo_sbif: string
          created_at: string
          es_banco_estado: boolean
          es_banco_extranjero: boolean
          id_banco: number
          nombre: string
          nombre_corto: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo_sbif: string
          created_at?: string
          es_banco_estado?: boolean
          es_banco_extranjero?: boolean
          id_banco?: number
          nombre: string
          nombre_corto: string
          updated_at?: string | null
        }
        Update: {
          activo?: boolean
          codigo_sbif?: string
          created_at?: string
          es_banco_estado?: boolean
          es_banco_extranjero?: boolean
          id_banco?: number
          nombre?: string
          nombre_corto?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      catalogo_lre: {
        Row: {
          afecta_liquido: boolean | null
          clasificacion_lre: string | null
          codigo_lre: string
          grupo_lre: string | null
          id_catalogo_lre: number
          imponible: boolean | null
          modulo_lre: string
          nombre_lre: string
          observacion: string | null
          tributable: boolean | null
          vigencia_fin: string | null
          vigencia_inicio: string | null
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          afecta_liquido?: boolean | null
          clasificacion_lre?: string | null
          codigo_lre: string
          grupo_lre?: string | null
          id_catalogo_lre?: number
          imponible?: boolean | null
          modulo_lre: string
          nombre_lre: string
          observacion?: string | null
          tributable?: boolean | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
          vigente?: boolean
        }
        Update: {
          afecta_liquido?: boolean | null
          clasificacion_lre?: string | null
          codigo_lre?: string
          grupo_lre?: string | null
          id_catalogo_lre?: number
          imponible?: boolean | null
          modulo_lre?: string
          nombre_lre?: string
          observacion?: string | null
          tributable?: boolean | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
          vigente?: boolean
        }
        Relationships: []
      }
      catalogo_previred: {
        Row: {
          campo_archivo: number | null
          codigo_lre: string
          codigo_previred: string
          created_at: string
          glosa_previred: string | null
          id_catalogo_previred: number
          metadata: NonNullable<Json>
          updated_at: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          campo_archivo?: number | null
          codigo_lre: string
          codigo_previred: string
          created_at?: string
          glosa_previred?: string | null
          id_catalogo_previred?: number
          metadata?: NonNullable<Json>
          updated_at?: string
          vigente?: boolean
        }
        Update: {
          campo_archivo?: number | null
          codigo_lre?: string
          codigo_previred?: string
          created_at?: string
          glosa_previred?: string | null
          id_catalogo_previred?: number
          metadata?: NonNullable<Json>
          updated_at?: string
          vigente?: boolean
        }
        Relationships: []
      }
      ccaf_entidad: {
        Row: {
          codigo: string
          fuente: string | null
          id_ccaf_entidad: number
          nombre: string
          periodo: string | null
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo: string
          fuente?: string | null
          id_ccaf_entidad?: number
          nombre: string
          periodo?: string | null
          vigente?: boolean
        }
        Update: {
          codigo?: string
          fuente?: string | null
          id_ccaf_entidad?: number
          nombre?: string
          periodo?: string | null
          vigente?: boolean
        }
        Relationships: []
      }
      centro_costo: {
        Row: {
          codigo: string
          id_centro_costo: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          id_centro_costo?: number
          nombre: string
        }
        Update: {
          codigo?: string
          id_centro_costo?: number
          nombre?: string
        }
        Relationships: []
      }
      certificado_trabajador: {
        Row: {
          id_certificado: number
          id_empresa: number
          numero: number
          id_contrato: number
          id_persona: number
          tipo: string
          destino: string | null
          nombre: string
          rut: string
          dv: string
          contenido: Json
          emitido_el: string
          creado_en: string
          creado_por: string | null
          creado_por_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          id_certificado?: number
          id_empresa: number
          numero: number
          id_contrato: number
          id_persona: number
          tipo: string
          destino?: string | null
          nombre: string
          rut: string
          dv: string
          contenido: Json
          emitido_el?: string
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Update: {
          id_certificado?: number
          id_empresa?: number
          numero?: number
          id_contrato?: number
          id_persona?: number
          tipo?: string
          destino?: string | null
          nombre?: string
          rut?: string
          dv?: string
          contenido?: Json
          emitido_el?: string
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Relationships: []
      }
      ciudad: {
        Row: {
          id_ciudad: number
          id_comuna: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          id_ciudad: number
          id_comuna: number
          nombre: string
        }
        Update: {
          id_ciudad?: number
          id_comuna?: number
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "ciudad_id_comuna_fkey"
            columns: ["id_comuna"]
            isOneToOne: false
            referencedRelation: "comuna"
            referencedColumns: ["id_comuna"]
          },
        ]
      }
      comuna: {
        Row: {
          activo: boolean
          fecha_creacion: string
          id_comuna: number
          id_provincia: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          fecha_creacion?: string
          id_comuna: number
          id_provincia: number
          nombre: string
        }
        Update: {
          activo?: boolean
          fecha_creacion?: string
          id_comuna?: number
          id_provincia?: number
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "comuna_id_provincia_fkey"
            columns: ["id_provincia"]
            isOneToOne: false
            referencedRelation: "provincia"
            referencedColumns: ["id_provincia"]
          },
          {
            foreignKeyName: "comuna_id_provincia_fkey"
            columns: ["id_provincia"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_provincia"]
          },
        ]
      }
      concepto: {
        Row: {
          afecta_afc: boolean
          afecta_afp: boolean
          afecta_liquido: boolean
          afecta_salud: boolean
          afecta_sis: boolean
          afecto_horas_extra: boolean
          afecto_semana_corrida: boolean
          calculo_automatico: boolean
          codigo: string
          codigo_motor: string | null
          es_sistema: boolean
          estrategia_lre: string
          formula_json: Json | null
          id_catalogo_lre: number | null
          id_concepto: number
          imponible: boolean
          naturaleza: string | null
          nombre: string
          observacion_normativa_lre: string | null
          orden_impresion: number
          proporcional_dias: boolean
          requiere_exportacion_lre: boolean
          tipo: string | null
          tributable: boolean
          vigencia_fin: string | null
          vigencia_inicio: string | null
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          afecta_afc?: boolean
          afecta_afp?: boolean
          afecta_liquido?: boolean
          afecta_salud?: boolean
          afecta_sis?: boolean
          afecto_horas_extra?: boolean
          afecto_semana_corrida?: boolean
          calculo_automatico?: boolean
          codigo: string
          codigo_motor?: string | null
          es_sistema?: boolean
          estrategia_lre?: string
          formula_json?: Json | null
          id_catalogo_lre?: number | null
          id_concepto?: number
          imponible?: boolean
          naturaleza?: string | null
          nombre: string
          observacion_normativa_lre?: string | null
          orden_impresion?: number
          proporcional_dias?: boolean
          requiere_exportacion_lre?: boolean
          tipo?: string | null
          tributable?: boolean
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
          vigente?: boolean
        }
        Update: {
          afecta_afc?: boolean
          afecta_afp?: boolean
          afecta_liquido?: boolean
          afecta_salud?: boolean
          afecta_sis?: boolean
          afecto_horas_extra?: boolean
          afecto_semana_corrida?: boolean
          calculo_automatico?: boolean
          codigo?: string
          codigo_motor?: string | null
          es_sistema?: boolean
          estrategia_lre?: string
          formula_json?: Json | null
          id_catalogo_lre?: number | null
          id_concepto?: number
          imponible?: boolean
          naturaleza?: string | null
          nombre?: string
          observacion_normativa_lre?: string | null
          orden_impresion?: number
          proporcional_dias?: boolean
          requiere_exportacion_lre?: boolean
          tipo?: string | null
          tributable?: boolean
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
          vigente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "concepto_id_catalogo_lre_fkey"
            columns: ["id_catalogo_lre"]
            isOneToOne: false
            referencedRelation: "catalogo_lre"
            referencedColumns: ["id_catalogo_lre"]
          },
        ]
      }
      configuracion: {
        Row: {
          clave: string
          descripcion: string | null
          id_config: number
          modulo: string | null
          tipo_dato: string | null
          valor: string
        }
        ComputedFields: never
        Insert: {
          clave: string
          descripcion?: string | null
          id_config?: number
          modulo?: string | null
          tipo_dato?: string | null
          valor: string
        }
        Update: {
          clave?: string
          descripcion?: string | null
          id_config?: number
          modulo?: string | null
          tipo_dato?: string | null
          valor?: string
        }
        Relationships: []
      }
      contrato: {
        Row: {
          cargo: string | null
          casa_particular_asistencia_cuidado: boolean
          casa_particular_domicilio_especifico: string | null
          casa_particular_labores: string | null
          casa_particular_modalidad: string | null
          casa_particular_registro_dt_estado: string | null
          casa_particular_registro_dt_fecha: string | null
          casa_particular_registro_dt_folio: string | null
          causal_exclusion_jornada: string | null
          causal_termino_lre: number | null
          codigo_tipo_contrato:
            | Database["public"]["Enums"]["tipo_contrato_enum"]
            | null
          estado: string | null
          excluido_limite_jornada: boolean
          fecha_contrato: string | null
          fecha_inicio: string
          fecha_termino: string | null
          id_contrato: number
          id_departamento_empresa: number | null
          id_empresa: number
          id_persona: number
          id_sucursal: number | null
          id_tipo_jornada: number | null
          id_tipo_trabajador: number | null
          indefinido_desde: string | null
          justificacion_exclusion_jornada: string | null
          relacion_laboral: string
          seguro_cesantia: boolean
          tipo_trabajo_pesado: string | null
        }
        ComputedFields: never
        Insert: {
          cargo?: string | null
          casa_particular_asistencia_cuidado?: boolean
          casa_particular_domicilio_especifico?: string | null
          casa_particular_labores?: string | null
          casa_particular_modalidad?: string | null
          casa_particular_registro_dt_estado?: string | null
          casa_particular_registro_dt_fecha?: string | null
          casa_particular_registro_dt_folio?: string | null
          causal_exclusion_jornada?: string | null
          causal_termino_lre?: number | null
          codigo_tipo_contrato?:
            | Database["public"]["Enums"]["tipo_contrato_enum"]
            | null
          estado?: string | null
          excluido_limite_jornada?: boolean
          fecha_contrato?: string | null
          fecha_inicio: string
          fecha_termino?: string | null
          id_contrato?: number
          id_departamento_empresa?: number | null
          id_empresa: number
          id_persona: number
          id_sucursal?: number | null
          id_tipo_jornada?: number | null
          id_tipo_trabajador?: number | null
          indefinido_desde?: string | null
          justificacion_exclusion_jornada?: string | null
          relacion_laboral?: string
          seguro_cesantia?: boolean
          tipo_trabajo_pesado?: string | null
        }
        Update: {
          cargo?: string | null
          casa_particular_asistencia_cuidado?: boolean
          casa_particular_domicilio_especifico?: string | null
          casa_particular_labores?: string | null
          casa_particular_modalidad?: string | null
          casa_particular_registro_dt_estado?: string | null
          casa_particular_registro_dt_fecha?: string | null
          casa_particular_registro_dt_folio?: string | null
          causal_exclusion_jornada?: string | null
          causal_termino_lre?: number | null
          codigo_tipo_contrato?:
            | Database["public"]["Enums"]["tipo_contrato_enum"]
            | null
          estado?: string | null
          excluido_limite_jornada?: boolean
          fecha_contrato?: string | null
          fecha_inicio?: string
          fecha_termino?: string | null
          id_contrato?: number
          id_departamento_empresa?: number | null
          id_empresa?: number
          id_persona?: number
          id_sucursal?: number | null
          id_tipo_jornada?: number | null
          id_tipo_trabajador?: number | null
          indefinido_desde?: string | null
          justificacion_exclusion_jornada?: string | null
          relacion_laboral?: string
          seguro_cesantia?: boolean
          tipo_trabajo_pesado?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contrato_id_departamento_empresa_fkey"
            columns: ["id_departamento_empresa"]
            isOneToOne: false
            referencedRelation: "departamento_empresa"
            referencedColumns: ["id_departamento_empresa"]
          },
          {
            foreignKeyName: "contrato_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "contrato_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "contrato_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "contrato_id_sucursal_fkey"
            columns: ["id_sucursal"]
            isOneToOne: false
            referencedRelation: "sucursal"
            referencedColumns: ["id_sucursal"]
          },
          {
            foreignKeyName: "contrato_id_tipo_jornada_fkey"
            columns: ["id_tipo_jornada"]
            isOneToOne: false
            referencedRelation: "tipo_jornada"
            referencedColumns: ["id_tipo_jornada"]
          },
          {
            foreignKeyName: "contrato_id_tipo_trabajador_fkey"
            columns: ["id_tipo_trabajador"]
            isOneToOne: false
            referencedRelation: "tipo_trabajador"
            referencedColumns: ["id_tipo_trabajador"]
          },
        ]
      }
      contrato_centro_costo: {
        Row: {
          id_centro_costo: number
          id_contrato: number
          id_contrato_centro_costo: number
          porcentaje: number
        }
        ComputedFields: never
        Insert: {
          id_centro_costo: number
          id_contrato: number
          id_contrato_centro_costo?: number
          porcentaje: number
        }
        Update: {
          id_centro_costo?: number
          id_contrato?: number
          id_contrato_centro_costo?: number
          porcentaje?: number
        }
        Relationships: [
          {
            foreignKeyName: "contrato_centro_costo_id_centro_costo_fkey"
            columns: ["id_centro_costo"]
            isOneToOne: false
            referencedRelation: "centro_costo"
            referencedColumns: ["id_centro_costo"]
          },
          {
            foreignKeyName: "contrato_centro_costo_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "contrato_centro_costo_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      cuenta_bancaria: {
        Row: {
          activa: boolean
          created_at: string
          es_principal: boolean
          id_banco: number
          id_cuenta: number
          id_persona: number
          id_tipo_cuenta_bancaria: number
          numero_cuenta: string
          observacion: string | null
          titular_nombre: string | null
          titular_rut: string | null
          updated_at: string | null
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          created_at?: string
          es_principal?: boolean
          id_banco: number
          id_cuenta?: number
          id_persona: number
          id_tipo_cuenta_bancaria: number
          numero_cuenta: string
          observacion?: string | null
          titular_nombre?: string | null
          titular_rut?: string | null
          updated_at?: string | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Update: {
          activa?: boolean
          created_at?: string
          es_principal?: boolean
          id_banco?: number
          id_cuenta?: number
          id_persona?: number
          id_tipo_cuenta_bancaria?: number
          numero_cuenta?: string
          observacion?: string | null
          titular_nombre?: string | null
          titular_rut?: string | null
          updated_at?: string | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "cuenta_bancaria_id_banco_fkey"
            columns: ["id_banco"]
            isOneToOne: false
            referencedRelation: "banco"
            referencedColumns: ["id_banco"]
          },
          {
            foreignKeyName: "cuenta_bancaria_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "cuenta_bancaria_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "cuenta_bancaria_id_tipo_cuenta_bancaria_fkey"
            columns: ["id_tipo_cuenta_bancaria"]
            isOneToOne: false
            referencedRelation: "tipo_cuenta_bancaria"
            referencedColumns: ["id_tipo_cuenta_bancaria"]
          },
        ]
      }
      cuenta2_afp: {
        Row: {
          id_contrato: number
          id_cuenta2_afp: number
          id_moneda: number
          monto: number
          observacion: string | null
          vigencia_fin: string | null
          vigencia_inicio: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          id_contrato: number
          id_cuenta2_afp?: number
          id_moneda: number
          monto?: number
          observacion?: string | null
          vigencia_fin?: string | null
          vigencia_inicio: string
          vigente?: boolean
        }
        Update: {
          id_contrato?: number
          id_cuenta2_afp?: number
          id_moneda?: number
          monto?: number
          observacion?: string | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "cuenta2_afp_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "cuenta2_afp_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "cuenta2_afp_id_moneda_fkey"
            columns: ["id_moneda"]
            isOneToOne: false
            referencedRelation: "moneda"
            referencedColumns: ["id_moneda"]
          },
        ]
      }
      departamento_empresa: {
        Row: {
          codigo: string
          id_departamento_empresa: number
          id_empresa: number
          id_sucursal: number | null
          nombre: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          id_departamento_empresa?: number
          id_empresa: number
          id_sucursal?: number | null
          nombre: string
        }
        Update: {
          codigo?: string
          id_departamento_empresa?: number
          id_empresa?: number
          id_sucursal?: number | null
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "departamento_empresa_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "departamento_empresa_id_sucursal_fkey"
            columns: ["id_sucursal"]
            isOneToOne: false
            referencedRelation: "sucursal"
            referencedColumns: ["id_sucursal"]
          },
        ]
      }
      contrato_ajuste: {
        Row: {
          id_empresa: number
          exigir_revision: boolean
        }
        ComputedFields: never
        Insert: {
          id_empresa: number
          exigir_revision?: boolean
        }
        Update: {
          id_empresa?: number
          exigir_revision?: boolean
        }
        Relationships: []
      }
      contrato_anexo: {
        Row: {
          id_contrato_anexo: number
          id_empresa: number
          id_contrato: number
          id_persona: number
          numero: number
          temas: string[]
          contenido: Json
          datos: Json
          emitido_el: string
          fecha: string
          rige: string
          id_documento_firmado: number | null
          firmado_el: string | null
          registrado_el: string | null
          registrado_por_nombre: string | null
          anulado_en: string | null
          anulado_por_nombre: string | null
          anulado_motivo: string | null
          creado_en: string
          creado_por: string | null
          creado_por_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          id_contrato_anexo?: number
          id_empresa: number
          id_contrato: number
          id_persona: number
          numero: number
          temas: string[]
          contenido: Json
          datos: Json
          emitido_el: string
          fecha: string
          rige: string
          id_documento_firmado?: number | null
          firmado_el?: string | null
          registrado_el?: string | null
          registrado_por_nombre?: string | null
          anulado_en?: string | null
          anulado_por_nombre?: string | null
          anulado_motivo?: string | null
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Update: {
          id_contrato_anexo?: number
          id_empresa?: number
          id_contrato?: number
          id_persona?: number
          numero?: number
          temas?: string[]
          contenido?: Json
          datos?: Json
          emitido_el?: string
          fecha?: string
          rige?: string
          id_documento_firmado?: number | null
          firmado_el?: string | null
          registrado_el?: string | null
          registrado_por_nombre?: string | null
          anulado_en?: string | null
          anulado_por_nombre?: string | null
          anulado_motivo?: string | null
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Relationships: []
      }
      contrato_documento: {
        Row: {
          id_contrato_documento: number
          id_empresa: number
          numero: number
          id_contrato: number
          id_persona: number
          tipo: string
          contenido: Json
          datos: Json
          emitido_el: string
          fecha: string
          firmar_hasta: string
          id_documento_firmado: number | null
          firmado_el: string | null
          registrado_el: string | null
          registrado_por_nombre: string | null
          anulado_en: string | null
          anulado_por_nombre: string | null
          anulado_motivo: string | null
          creado_en: string
          creado_por: string | null
          creado_por_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          id_contrato_documento?: number
          id_empresa: number
          numero: number
          id_contrato: number
          id_persona: number
          tipo: string
          contenido: Json
          datos: Json
          emitido_el: string
          fecha: string
          firmar_hasta: string
          id_documento_firmado?: number | null
          firmado_el?: string | null
          registrado_el?: string | null
          registrado_por_nombre?: string | null
          anulado_en?: string | null
          anulado_por_nombre?: string | null
          anulado_motivo?: string | null
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Update: {
          id_contrato_documento?: number
          id_empresa?: number
          numero?: number
          id_contrato?: number
          id_persona?: number
          tipo?: string
          contenido?: Json
          datos?: Json
          emitido_el?: string
          fecha?: string
          firmar_hasta?: string
          id_documento_firmado?: number | null
          firmado_el?: string | null
          registrado_el?: string | null
          registrado_por_nombre?: string | null
          anulado_en?: string | null
          anulado_por_nombre?: string | null
          anulado_motivo?: string | null
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Relationships: []
      }
      contrato_plantilla: {
        Row: {
          id_empresa: number
          tipo: string
          clausulas: Json
          version: number
          revisada_el: string | null
          revisada_por: string | null
        }
        ComputedFields: never
        Insert: {
          id_empresa: number
          tipo: string
          clausulas: Json
          version: number
          revisada_el?: string | null
          revisada_por?: string | null
        }
        Update: {
          id_empresa?: number
          tipo?: string
          clausulas?: Json
          version?: number
          revisada_el?: string | null
          revisada_por?: string | null
        }
        Relationships: []
      }
      documento_trabajador: {
        Row: {
          id_documento: number
          id_empresa: number
          id_persona: number
          tipo: string
          detalle: string | null
          vence_el: string | null
          ruta: string
          formato: string
          bytes: number
          creado_en: string
          creado_por: string | null
          creado_por_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          id_documento?: number
          id_empresa: number
          id_persona: number
          tipo: string
          detalle?: string | null
          vence_el?: string | null
          ruta: string
          formato: string
          bytes: number
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Update: {
          id_documento?: number
          id_empresa?: number
          id_persona?: number
          tipo?: string
          detalle?: string | null
          vence_el?: string | null
          ruta?: string
          formato?: string
          bytes?: number
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Relationships: []
      }
      empleado_historial: {
        Row: {
          campos_modificados: string[]
          datos_antes: Json | null
          datos_despues: Json | null
          evento: string
          fecha: string
          id_contrato: number | null
          id_historial: number
          id_persona: number
          id_registro: number | null
          operacion: string
          seccion: string
          tabla_origen: string
          usuario: string | null
        }
        ComputedFields: never
        Insert: {
          campos_modificados?: string[]
          datos_antes?: Json | null
          datos_despues?: Json | null
          evento: string
          fecha?: string
          id_contrato?: number | null
          id_historial?: number
          id_persona: number
          id_registro?: number | null
          operacion: string
          seccion: string
          tabla_origen: string
          usuario?: string | null
        }
        Update: {
          campos_modificados?: string[]
          datos_antes?: Json | null
          datos_despues?: Json | null
          evento?: string
          fecha?: string
          id_contrato?: number | null
          id_historial?: number
          id_persona?: number
          id_registro?: number | null
          operacion?: string
          seccion?: string
          tabla_origen?: string
          usuario?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "empleado_historial_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "empleado_historial_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "empleado_historial_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "empleado_historial_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      empresa: {
        Row: {
          actividad_economica: string | null
          aplica_ley_16744: boolean
          ciudad: string | null
          codigo_postal: string | null
          comuna: string | null
          direccion_linea_1: string | null
          direccion_linea_2: string | null
          dv: string
          email_contacto: string | null
          feature_gates: NonNullable<Json>
          fecha_creacion: string | null
          fuente_resolucion_o_certificado: string | null
          giro: string | null
          id_empresa: number
          id_organismo_administrador_ley_16744: number | null
          metodo_descuento_ausencias: string
          nombre_fantasia: string | null
          plan: string | null
          razon_social: string
          region: string | null
          representante_legal_dv: string | null
          representante_legal_email: string | null
          representante_legal_nombre: string | null
          representante_legal_rut: string | null
          representante_legal_telefono: string | null
          rut: string
          tasa_adicional_diferenciada: number | null
          telefono_contacto: string | null
          updated_at: string
          vigencia_fin: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          actividad_economica?: string | null
          aplica_ley_16744?: boolean
          ciudad?: string | null
          codigo_postal?: string | null
          comuna?: string | null
          direccion_linea_1?: string | null
          direccion_linea_2?: string | null
          dv: string
          email_contacto?: string | null
          feature_gates?: NonNullable<Json>
          fecha_creacion?: string | null
          fuente_resolucion_o_certificado?: string | null
          giro?: string | null
          id_empresa?: number
          id_organismo_administrador_ley_16744?: number | null
          metodo_descuento_ausencias?: string
          nombre_fantasia?: string | null
          plan?: string | null
          razon_social: string
          region?: string | null
          representante_legal_dv?: string | null
          representante_legal_email?: string | null
          representante_legal_nombre?: string | null
          representante_legal_rut?: string | null
          representante_legal_telefono?: string | null
          rut: string
          tasa_adicional_diferenciada?: number | null
          telefono_contacto?: string | null
          updated_at?: string
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          actividad_economica?: string | null
          aplica_ley_16744?: boolean
          ciudad?: string | null
          codigo_postal?: string | null
          comuna?: string | null
          direccion_linea_1?: string | null
          direccion_linea_2?: string | null
          dv?: string
          email_contacto?: string | null
          feature_gates?: NonNullable<Json>
          fecha_creacion?: string | null
          fuente_resolucion_o_certificado?: string | null
          giro?: string | null
          id_empresa?: number
          id_organismo_administrador_ley_16744?: number | null
          metodo_descuento_ausencias?: string
          nombre_fantasia?: string | null
          plan?: string | null
          razon_social?: string
          region?: string | null
          representante_legal_dv?: string | null
          representante_legal_email?: string | null
          representante_legal_nombre?: string | null
          representante_legal_rut?: string | null
          representante_legal_telefono?: string | null
          rut?: string
          tasa_adicional_diferenciada?: number | null
          telefono_contacto?: string | null
          updated_at?: string
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "empresa_id_organismo_administrador_ley_16744_fkey"
            columns: ["id_organismo_administrador_ley_16744"]
            isOneToOne: false
            referencedRelation: "organismo_administrador_ley_16744"
            referencedColumns: ["id_organismo_administrador_ley_16744"]
          },
        ]
      }
      empresa_uso: {
        Row: {
          id_empresa: number
          respondido_en: string
          respondido_por: string | null
          respuestas: Json
        }
        ComputedFields: never
        Insert: {
          id_empresa: number
          respondido_en?: string
          respondido_por?: string | null
          respuestas: Json
        }
        Update: {
          id_empresa?: number
          respondido_en?: string
          respondido_por?: string | null
          respuestas?: Json
        }
        Relationships: []
      }
      empresa_config_documento: {
        Row: {
          id_empresa: number
          logo_url: string | null
          mostrar_direccion: boolean
          mostrar_representante: boolean
          mostrar_rut: boolean
          nombre_firma_empleador: string | null
          texto_pie: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id_empresa: number
          logo_url?: string | null
          mostrar_direccion?: boolean
          mostrar_representante?: boolean
          mostrar_rut?: boolean
          nombre_firma_empleador?: string | null
          texto_pie?: string | null
          updated_at?: string
        }
        Update: {
          id_empresa?: number
          logo_url?: string | null
          mostrar_direccion?: boolean
          mostrar_representante?: boolean
          mostrar_rut?: boolean
          nombre_firma_empleador?: string | null
          texto_pie?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresa_config_documento_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: true
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
        ]
      }
      entidad_previsional_ips: {
        Row: {
          id_entidad_previsional_ips: number
          nombre: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          id_entidad_previsional_ips?: number
          nombre: string
          vigente?: boolean
        }
        Update: {
          id_entidad_previsional_ips?: number
          nombre?: string
          vigente?: boolean
        }
        Relationships: []
      }
      evento_auditoria_nomina: {
        Row: {
          accion: string
          created_at: string
          estado_nuevo: string | null
          estado_previo: string | null
          id: string
          id_nomina_periodo: string
          id_usuario: string | null
          motivo: string | null
          payload: Json | null
          version_estado_esperada: number | null
          version_estado_resultante: number | null
        }
        ComputedFields: never
        Insert: {
          accion: string
          created_at?: string
          estado_nuevo?: string | null
          estado_previo?: string | null
          id?: string
          id_nomina_periodo: string
          id_usuario?: string | null
          motivo?: string | null
          payload?: Json | null
          version_estado_esperada?: number | null
          version_estado_resultante?: number | null
        }
        Update: {
          accion?: string
          created_at?: string
          estado_nuevo?: string | null
          estado_previo?: string | null
          id?: string
          id_nomina_periodo?: string
          id_usuario?: string | null
          motivo?: string | null
          payload?: Json | null
          version_estado_esperada?: number | null
          version_estado_resultante?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "evento_auditoria_nomina_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
        ]
      }
      ex_caja_previsional: {
        Row: {
          codigo_base: string | null
          codigo_previred_ejemplo: string | null
          id_ex_caja_previsional: number
          nombre: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo_base?: string | null
          codigo_previred_ejemplo?: string | null
          id_ex_caja_previsional?: number
          nombre: string
          vigente?: boolean
        }
        Update: {
          codigo_base?: string | null
          codigo_previred_ejemplo?: string | null
          id_ex_caja_previsional?: number
          nombre?: string
          vigente?: boolean
        }
        Relationships: []
      }
      ficha_validacion_detalle: {
        Row: {
          campo: string | null
          codigo: string
          dominio: Database["public"]["Enums"]["tipo_dominio_ficha_enum"]
          id_ficha_validacion: number
          id_ficha_validacion_detalle: number
          mensaje: string
          metadata: Json | null
          orden: number
          resuelto: boolean
          severidad: Database["public"]["Enums"]["tipo_severidad_validacion_enum"]
        }
        ComputedFields: never
        Insert: {
          campo?: string | null
          codigo: string
          dominio: Database["public"]["Enums"]["tipo_dominio_ficha_enum"]
          id_ficha_validacion: number
          id_ficha_validacion_detalle?: number
          mensaje: string
          metadata?: Json | null
          orden?: number
          resuelto?: boolean
          severidad: Database["public"]["Enums"]["tipo_severidad_validacion_enum"]
        }
        Update: {
          campo?: string | null
          codigo?: string
          dominio?: Database["public"]["Enums"]["tipo_dominio_ficha_enum"]
          id_ficha_validacion?: number
          id_ficha_validacion_detalle?: number
          mensaje?: string
          metadata?: Json | null
          orden?: number
          resuelto?: boolean
          severidad?: Database["public"]["Enums"]["tipo_severidad_validacion_enum"]
        }
        Relationships: [
          {
            foreignKeyName: "ficha_validacion_detalle_id_ficha_validacion_fkey"
            columns: ["id_ficha_validacion"]
            isOneToOne: false
            referencedRelation: "ficha_validacion_resumen"
            referencedColumns: ["id_ficha_validacion"]
          },
        ]
      }
      ficha_validacion_resumen: {
        Row: {
          apto_para_activacion: boolean
          apto_para_remuneraciones: boolean
          estado_ficha_calculado: Database["public"]["Enums"]["tipo_estado_ficha_enum"]
          id_ficha_validacion: number
          id_persona: number
          observaciones: string | null
          total_advertencias: number
          total_bloqueantes: number
          total_criticos: number
          validado_en: string
          validado_por: number | null
        }
        ComputedFields: never
        Insert: {
          apto_para_activacion?: boolean
          apto_para_remuneraciones?: boolean
          estado_ficha_calculado: Database["public"]["Enums"]["tipo_estado_ficha_enum"]
          id_ficha_validacion?: number
          id_persona: number
          observaciones?: string | null
          total_advertencias?: number
          total_bloqueantes?: number
          total_criticos?: number
          validado_en?: string
          validado_por?: number | null
        }
        Update: {
          apto_para_activacion?: boolean
          apto_para_remuneraciones?: boolean
          estado_ficha_calculado?: Database["public"]["Enums"]["tipo_estado_ficha_enum"]
          id_ficha_validacion?: number
          id_persona?: number
          observaciones?: string | null
          total_advertencias?: number
          total_bloqueantes?: number
          total_criticos?: number
          validado_en?: string
          validado_por?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ficha_validacion_resumen_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "ficha_validacion_resumen_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      finiquito: {
        Row: {
          anios_servicio: number
          causal: string
          fecha: string
          gratificacion_proporcional: number
          id_contrato: number
          id_finiquito: number
          indemnizacion_anios: number
          indemnizacion_aviso_previo: number
          otros: number
          total: number
          vacaciones_proporcionales: number
        }
        ComputedFields: never
        Insert: {
          anios_servicio: number
          causal: string
          fecha: string
          gratificacion_proporcional?: number
          id_contrato: number
          id_finiquito?: number
          indemnizacion_anios?: number
          indemnizacion_aviso_previo?: number
          otros?: number
          total: number
          vacaciones_proporcionales?: number
        }
        Update: {
          anios_servicio?: number
          causal?: string
          fecha?: string
          gratificacion_proporcional?: number
          id_contrato?: number
          id_finiquito?: number
          indemnizacion_anios?: number
          indemnizacion_aviso_previo?: number
          otros?: number
          total?: number
          vacaciones_proporcionales?: number
        }
        Relationships: [
          {
            foreignKeyName: "finiquito_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "finiquito_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      finiquito_contrato: {
        Row: {
          alimentos_revisado: boolean
          actualizado_en: string
          aporte_cesantia: number
          aprobado_en: string | null
          aprobado_por: string | null
          aprobado_por_nombre: string | null
          aviso_anticipado: boolean
          aviso_enviado: boolean
          base_indemnizacion: number | null
          base_manual: boolean
          causal: number
          causal_anterior: number | null
          cotizaciones_pagadas: boolean
          creado_en: string
          creado_por: string | null
          creado_por_nombre: string | null
          estado: string
          fecha_pago_prevista: string
          firmado_ante: string | null
          firmado_el: string | null
          forma_pago: string | null
          id_contrato: number
          id_empresa: number
          id_finiquito: number
          id_liquidacion_trabajador: number | null
          lineas: Json
          liquido_ultimo_mes: number
          motivo_anulacion: string | null
          otro_pago: number
          otro_pago_glosa: string | null
          pagado_el: string | null
          recibe: string | null
          plazo_pago: string
          prestamos: number
          remuneracion_vacaciones: number | null
          remuneracion_vacaciones_manual: boolean
          reserva_derechos: string | null
          saldo_vacaciones: number
          termino: string
          termino_anterior: string | null
          total: number
          total_descuentos: number
          total_haberes: number
          uf: number | null
          uf_periodo: string | null
        }
        ComputedFields: never
        Insert: {
          alimentos_revisado?: boolean
          actualizado_en?: string
          aporte_cesantia?: number
          aprobado_en?: string | null
          aprobado_por?: string | null
          aprobado_por_nombre?: string | null
          aviso_anticipado?: boolean
          aviso_enviado?: boolean
          base_indemnizacion?: number | null
          base_manual?: boolean
          causal: number
          causal_anterior?: number | null
          cotizaciones_pagadas?: boolean
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
          estado?: string
          fecha_pago_prevista: string
          firmado_ante?: string | null
          firmado_el?: string | null
          forma_pago?: string | null
          id_contrato: number
          id_empresa: number
          id_finiquito?: number
          id_liquidacion_trabajador?: number | null
          lineas?: Json
          liquido_ultimo_mes?: number
          motivo_anulacion?: string | null
          otro_pago?: number
          otro_pago_glosa?: string | null
          pagado_el?: string | null
          recibe?: string | null
          plazo_pago: string
          prestamos?: number
          remuneracion_vacaciones?: number | null
          remuneracion_vacaciones_manual?: boolean
          reserva_derechos?: string | null
          saldo_vacaciones?: number
          termino: string
          termino_anterior?: string | null
          total?: number
          total_descuentos?: number
          total_haberes?: number
          uf?: number | null
          uf_periodo?: string | null
        }
        Update: {
          alimentos_revisado?: boolean
          actualizado_en?: string
          aporte_cesantia?: number
          aprobado_en?: string | null
          aprobado_por?: string | null
          aprobado_por_nombre?: string | null
          aviso_anticipado?: boolean
          aviso_enviado?: boolean
          base_indemnizacion?: number | null
          base_manual?: boolean
          causal?: number
          causal_anterior?: number | null
          cotizaciones_pagadas?: boolean
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
          estado?: string
          fecha_pago_prevista?: string
          firmado_ante?: string | null
          firmado_el?: string | null
          forma_pago?: string | null
          id_contrato?: number
          id_empresa?: number
          id_finiquito?: number
          id_liquidacion_trabajador?: number | null
          lineas?: Json
          liquido_ultimo_mes?: number
          motivo_anulacion?: string | null
          otro_pago?: number
          otro_pago_glosa?: string | null
          pagado_el?: string | null
          recibe?: string | null
          plazo_pago?: string
          prestamos?: number
          remuneracion_vacaciones?: number | null
          remuneracion_vacaciones_manual?: boolean
          reserva_derechos?: string | null
          saldo_vacaciones?: number
          termino?: string
          termino_anterior?: string | null
          total?: number
          total_descuentos?: number
          total_haberes?: number
          uf?: number | null
          uf_periodo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "finiquito_contrato_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      finiquito_historial: {
        Row: {
          accion: string
          creado_en: string
          detalle: Json
          id_contrato: number | null
          id_empresa: number
          id_finiquito: number | null
          id_historial: number
          usuario_id: string | null
          usuario_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          accion: string
          creado_en?: string
          detalle?: Json
          id_contrato?: number | null
          id_empresa: number
          id_finiquito?: number | null
          id_historial?: number
          usuario_id?: string | null
          usuario_nombre?: string | null
        }
        Update: {
          accion?: string
          creado_en?: string
          detalle?: Json
          id_contrato?: number | null
          id_empresa?: number
          id_finiquito?: number | null
          id_historial?: number
          usuario_id?: string | null
          usuario_nombre?: string | null
        }
        Relationships: []
      }
      forma_pago_apv: {
        Row: {
          codigo: string | null
          id_forma_pago_apv: number
          nombre: string
          periodo: string | null
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          id_forma_pago_apv?: number
          nombre: string
          periodo?: string | null
          vigente?: boolean
        }
        Update: {
          codigo?: string | null
          id_forma_pago_apv?: number
          nombre?: string
          periodo?: string | null
          vigente?: boolean
        }
        Relationships: []
      }
      haberdescuento_persona: {
        Row: {
          estado: boolean | null
          id_asignacion: number
          id_concepto: number
          id_contrato: number | null
          id_persona: number
          monto: number | null
          observacion: string | null
          periodicidad: string | null
          porcentaje: number | null
          tipo: string | null
          tipohaber: string | null
          valor_moneda: number | null
          vigencia_fin: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          estado?: boolean | null
          id_asignacion?: number
          id_concepto: number
          id_contrato?: number | null
          id_persona: number
          monto?: number | null
          observacion?: string | null
          periodicidad?: string | null
          porcentaje?: number | null
          tipo?: string | null
          tipohaber?: string | null
          valor_moneda?: number | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          estado?: boolean | null
          id_asignacion?: number
          id_concepto?: number
          id_contrato?: number | null
          id_persona?: number
          monto?: number | null
          observacion?: string | null
          periodicidad?: string | null
          porcentaje?: number | null
          tipo?: string | null
          tipohaber?: string | null
          valor_moneda?: number | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "haberdescuento_persona_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
          {
            foreignKeyName: "haberdescuento_persona_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "haberdescuento_persona_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "haberdescuento_persona_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "haberdescuento_persona_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      incidencia_nomina: {
        Row: {
          bloqueante: boolean
          created_at: string
          decidida_at: string | null
          estado_decision: string
          id: string
          id_nomina_periodo: string
          id_persona: number | null
          id_segmento_nomina: string | null
          justificacion: string | null
          mensaje: string
          resuelta_at: string | null
          severidad: string
          tipo: string
          version_calculo_snapshot: number | null
        }
        ComputedFields: never
        Insert: {
          bloqueante?: boolean
          created_at?: string
          decidida_at?: string | null
          estado_decision?: string
          id?: string
          id_nomina_periodo: string
          id_persona?: number | null
          id_segmento_nomina?: string | null
          justificacion?: string | null
          mensaje: string
          resuelta_at?: string | null
          severidad: string
          tipo: string
          version_calculo_snapshot?: number | null
        }
        Update: {
          bloqueante?: boolean
          created_at?: string
          decidida_at?: string | null
          estado_decision?: string
          id?: string
          id_nomina_periodo?: string
          id_persona?: number | null
          id_segmento_nomina?: string | null
          justificacion?: string | null
          mensaje?: string
          resuelta_at?: string | null
          severidad?: string
          tipo?: string
          version_calculo_snapshot?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "incidencia_nomina_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidencia_nomina_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "incidencia_nomina_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "incidencia_nomina_id_segmento_nomina_fkey"
            columns: ["id_segmento_nomina"]
            isOneToOne: false
            referencedRelation: "segmento_nomina"
            referencedColumns: ["id"]
          },
        ]
      }
      institucion_apv: {
        Row: {
          codigo: string | null
          id_institucion_apv: number
          nombre: string
          periodo: string | null
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          id_institucion_apv?: number
          nombre: string
          periodo?: string | null
          vigente?: boolean
        }
        Update: {
          codigo?: string | null
          id_institucion_apv?: number
          nombre?: string
          periodo?: string | null
          vigente?: boolean
        }
        Relationships: []
      }
      ips_ex_caja_tasa_basica: {
        Row: {
          escenario_empresa: string
          fuente: string | null
          grupo_trabajador: string
          id_ips_ex_caja_tasa_basica: number
          nombre_escenario: string
          nombre_grupo: string
          observacion: string | null
          tasa_cotizacion: number
          tipo_salud: string
          vigencia_fin: string | null
          vigencia_inicio: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          escenario_empresa: string
          fuente?: string | null
          grupo_trabajador: string
          id_ips_ex_caja_tasa_basica?: number
          nombre_escenario: string
          nombre_grupo: string
          observacion?: string | null
          tasa_cotizacion: number
          tipo_salud: string
          vigencia_fin?: string | null
          vigencia_inicio: string
          vigente?: boolean
        }
        Update: {
          escenario_empresa?: string
          fuente?: string | null
          grupo_trabajador?: string
          id_ips_ex_caja_tasa_basica?: number
          nombre_escenario?: string
          nombre_grupo?: string
          observacion?: string | null
          tasa_cotizacion?: number
          tipo_salud?: string
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Relationships: []
      }
      ley_16744_parametros: {
        Row: {
          codigo: string
          cotizacion_basica_empleador: number
          descripcion_tasa_adicional: string | null
          fuente_financiamiento: string | null
          fuente_organismos: string | null
          id_ley_16744_parametro: number
          periodo: string
          vigencia_fin: string | null
          vigencia_inicio: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo: string
          cotizacion_basica_empleador: number
          descripcion_tasa_adicional?: string | null
          fuente_financiamiento?: string | null
          fuente_organismos?: string | null
          id_ley_16744_parametro?: number
          periodo: string
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Update: {
          codigo?: string
          cotizacion_basica_empleador?: number
          descripcion_tasa_adicional?: string | null
          fuente_financiamiento?: string | null
          fuente_organismos?: string | null
          id_ley_16744_parametro?: number
          periodo?: string
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Relationships: []
      }
      licencia_medica: {
        Row: {
          creado_por: string | null
          dias: number | null
          estado: string
          fecha_creacion: string
          fecha_inicio: string | null
          fecha_termino: string | null
          folio: string | null
          id_contrato: number | null
          id_empresa: number | null
          id_ingreso: number | null
          id_licencia: number
          id_persona: number | null
          monto_subsidio: number | null
          observacion: string | null
          origen: string
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          creado_por?: string | null
          dias?: number | null
          estado?: string
          fecha_creacion?: string
          fecha_inicio?: string | null
          fecha_termino?: string | null
          folio?: string | null
          id_contrato?: number | null
          id_empresa?: number | null
          id_ingreso?: number | null
          id_licencia?: number
          id_persona?: number | null
          monto_subsidio?: number | null
          observacion?: string | null
          origen?: string
          tipo?: string | null
        }
        Update: {
          creado_por?: string | null
          dias?: number | null
          estado?: string
          fecha_creacion?: string
          fecha_inicio?: string | null
          fecha_termino?: string | null
          folio?: string | null
          id_contrato?: number | null
          id_empresa?: number | null
          id_ingreso?: number | null
          id_licencia?: number
          id_persona?: number | null
          monto_subsidio?: number | null
          observacion?: string | null
          origen?: string
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "licencia_medica_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "licencia_medica_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "licencia_medica_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "licencia_medica_id_ingreso_fkey"
            columns: ["id_ingreso"]
            isOneToOne: false
            referencedRelation: "licencia_medica_ingreso_correo"
            referencedColumns: ["id_ingreso"]
          },
          {
            foreignKeyName: "licencia_medica_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "licencia_medica_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      licencia_medica_ingreso_correo: {
        Row: {
          adjuntos: NonNullable<Json>
          asunto: string | null
          cuerpo_html: string | null
          cuerpo_texto: string | null
          estado: string
          fecha_creacion: string
          id_empresa: number
          id_ingreso: number
          id_licencia: number | null
          message_id: string | null
          recibido_en: string
          remitente: string
        }
        ComputedFields: never
        Insert: {
          adjuntos?: NonNullable<Json>
          asunto?: string | null
          cuerpo_html?: string | null
          cuerpo_texto?: string | null
          estado?: string
          fecha_creacion?: string
          id_empresa: number
          id_ingreso?: number
          id_licencia?: number | null
          message_id?: string | null
          recibido_en?: string
          remitente: string
        }
        Update: {
          adjuntos?: NonNullable<Json>
          asunto?: string | null
          cuerpo_html?: string | null
          cuerpo_texto?: string | null
          estado?: string
          fecha_creacion?: string
          id_empresa?: number
          id_ingreso?: number
          id_licencia?: number | null
          message_id?: string | null
          recibido_en?: string
          remitente?: string
        }
        Relationships: [
          {
            foreignKeyName: "licencia_medica_ingreso_correo_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "licencia_medica_ingreso_correo_id_licencia_fkey"
            columns: ["id_licencia"]
            isOneToOne: false
            referencedRelation: "licencia_medica"
            referencedColumns: ["id_licencia"]
          },
        ]
      }
      liquidacion: {
        Row: {
          afc_empleador: number | null
          afc_trabajador: number | null
          afp_trabajador: number | null
          descuentos_legales: number | null
          descuentos_nolegales: number | null
          dias_trabajados: number | null
          estado: string | null
          estado_v4:
            | Database["public"]["Enums"]["tipo_estado_liquidacion_enum"]
            | null
          fecha_proceso: string | null
          haberes_imponibles: number | null
          haberes_noimponibles: number | null
          id_contrato: number
          id_liquidacion: number
          id_periodo: number | null
          id_persona: number | null
          idusuario: number | null
          imponible_100sc: number | null
          impuesto_unico: number | null
          monto_liquido: number | null
          periodo: string
          renta_imponible: number | null
          salud_trabajador: number | null
          sis_empleador: number | null
          total_aportes_empleador: number | null
          total_descuentos: number | null
          total_haberes: number | null
          total_tributable: number | null
          valoruf: number | null
          valorutm: number | null
          zona_extrema: number | null
        }
        ComputedFields: never
        Insert: {
          afc_empleador?: number | null
          afc_trabajador?: number | null
          afp_trabajador?: number | null
          descuentos_legales?: number | null
          descuentos_nolegales?: number | null
          dias_trabajados?: number | null
          estado?: string | null
          estado_v4?:
            | Database["public"]["Enums"]["tipo_estado_liquidacion_enum"]
            | null
          fecha_proceso?: string | null
          haberes_imponibles?: number | null
          haberes_noimponibles?: number | null
          id_contrato: number
          id_liquidacion?: number
          id_periodo?: number | null
          id_persona?: number | null
          idusuario?: number | null
          imponible_100sc?: number | null
          impuesto_unico?: number | null
          monto_liquido?: number | null
          periodo: string
          renta_imponible?: number | null
          salud_trabajador?: number | null
          sis_empleador?: number | null
          total_aportes_empleador?: number | null
          total_descuentos?: number | null
          total_haberes?: number | null
          total_tributable?: number | null
          valoruf?: number | null
          valorutm?: number | null
          zona_extrema?: number | null
        }
        Update: {
          afc_empleador?: number | null
          afc_trabajador?: number | null
          afp_trabajador?: number | null
          descuentos_legales?: number | null
          descuentos_nolegales?: number | null
          dias_trabajados?: number | null
          estado?: string | null
          estado_v4?:
            | Database["public"]["Enums"]["tipo_estado_liquidacion_enum"]
            | null
          fecha_proceso?: string | null
          haberes_imponibles?: number | null
          haberes_noimponibles?: number | null
          id_contrato?: number
          id_liquidacion?: number
          id_periodo?: number | null
          id_persona?: number | null
          idusuario?: number | null
          imponible_100sc?: number | null
          impuesto_unico?: number | null
          monto_liquido?: number | null
          periodo?: string
          renta_imponible?: number | null
          salud_trabajador?: number | null
          sis_empleador?: number | null
          total_aportes_empleador?: number | null
          total_descuentos?: number | null
          total_haberes?: number | null
          total_tributable?: number | null
          valoruf?: number | null
          valorutm?: number | null
          zona_extrema?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "liquidacion_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "liquidacion_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "liquidacion_id_periodo_fkey"
            columns: ["id_periodo"]
            isOneToOne: false
            referencedRelation: "periodo_remuneracion"
            referencedColumns: ["id_periodo"]
          },
          {
            foreignKeyName: "liquidacion_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "liquidacion_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      liquidacion_detalle: {
        Row: {
          afecta_afc: boolean
          afecta_afp: boolean
          afecta_salud: boolean
          afecta_sis: boolean
          cantidad: number | null
          descripcion: string | null
          id_concepto: number
          id_detalle: number
          id_liquidacion: number
          imponible: boolean
          monto: number
          orden: number | null
          tipo: string | null
          tipo_haber: string | null
          tributable: boolean
        }
        ComputedFields: never
        Insert: {
          afecta_afc?: boolean
          afecta_afp?: boolean
          afecta_salud?: boolean
          afecta_sis?: boolean
          cantidad?: number | null
          descripcion?: string | null
          id_concepto: number
          id_detalle?: number
          id_liquidacion: number
          imponible?: boolean
          monto: number
          orden?: number | null
          tipo?: string | null
          tipo_haber?: string | null
          tributable?: boolean
        }
        Update: {
          afecta_afc?: boolean
          afecta_afp?: boolean
          afecta_salud?: boolean
          afecta_sis?: boolean
          cantidad?: number | null
          descripcion?: string | null
          id_concepto?: number
          id_detalle?: number
          id_liquidacion?: number
          imponible?: boolean
          monto?: number
          orden?: number | null
          tipo?: string | null
          tipo_haber?: string | null
          tributable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "liquidacion_detalle_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
          {
            foreignKeyName: "liquidacion_detalle_id_liquidacion_fkey"
            columns: ["id_liquidacion"]
            isOneToOne: false
            referencedRelation: "liquidacion"
            referencedColumns: ["id_liquidacion"]
          },
        ]
      }
      moneda: {
        Row: {
          codigo: string
          id_moneda: number
          nombre: string
          simbolo: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          id_moneda?: number
          nombre: string
          simbolo: string
        }
        Update: {
          codigo?: string
          id_moneda?: number
          nombre?: string
          simbolo?: string
        }
        Relationships: []
      }
      motivo_ausencia: {
        Row: {
          codigo: string
          descuenta_dias: boolean
          es_licencia_medica: boolean
          id_motivo_ausencia: number
          nombre: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo: string
          descuenta_dias?: boolean
          es_licencia_medica?: boolean
          id_motivo_ausencia?: number
          nombre: string
          vigente?: boolean
        }
        Update: {
          codigo?: string
          descuenta_dias?: boolean
          es_licencia_medica?: boolean
          id_motivo_ausencia?: number
          nombre?: string
          vigente?: boolean
        }
        Relationships: []
      }
      motivo_inasistencia: {
        Row: {
          activo: boolean
          codigo: string
          descuenta_dias: boolean
          id_motivo_inasistencia: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo: string
          descuenta_dias?: boolean
          id_motivo_inasistencia: number
          nombre: string
        }
        Update: {
          activo?: boolean
          codigo?: string
          descuenta_dias?: boolean
          id_motivo_inasistencia?: number
          nombre?: string
        }
        Relationships: []
      }
      movimiento: {
        Row: {
          cantidad: number | null
          diainasist: number | null
          fecha: string
          hrs_pactadas: number | null
          id_concepto: number | null
          id_contrato: number | null
          id_motivo_inasistencia: number | null
          id_movimiento: number
          id_persona: number
          id_tipo_movimiento: number | null
          monto: number | null
          motivoinasist: number | null
          observacion: string | null
          tipomovimiento: number | null
        }
        ComputedFields: never
        Insert: {
          cantidad?: number | null
          diainasist?: number | null
          fecha: string
          hrs_pactadas?: number | null
          id_concepto?: number | null
          id_contrato?: number | null
          id_motivo_inasistencia?: number | null
          id_movimiento?: number
          id_persona: number
          id_tipo_movimiento?: number | null
          monto?: number | null
          motivoinasist?: number | null
          observacion?: string | null
          tipomovimiento?: number | null
        }
        Update: {
          cantidad?: number | null
          diainasist?: number | null
          fecha?: string
          hrs_pactadas?: number | null
          id_concepto?: number | null
          id_contrato?: number | null
          id_motivo_inasistencia?: number | null
          id_movimiento?: number
          id_persona?: number
          id_tipo_movimiento?: number | null
          monto?: number | null
          motivoinasist?: number | null
          observacion?: string | null
          tipomovimiento?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
          {
            foreignKeyName: "movimiento_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "movimiento_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "movimiento_id_motivo_inasistencia_fkey"
            columns: ["id_motivo_inasistencia"]
            isOneToOne: false
            referencedRelation: "motivo_inasistencia"
            referencedColumns: ["id_motivo_inasistencia"]
          },
          {
            foreignKeyName: "movimiento_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "movimiento_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "movimiento_id_tipo_movimiento_fkey"
            columns: ["id_tipo_movimiento"]
            isOneToOne: false
            referencedRelation: "tipo_movimiento"
            referencedColumns: ["id_tipo_movimiento"]
          },
        ]
      }
      movimiento_nomina: {
        Row: {
          cantidad: number | null
          categoria: string
          created_at: string
          estado: string
          fecha_desde: string | null
          fecha_hasta: string | null
          glosa: string | null
          id: string
          id_concepto: number | null
          id_empresa: number
          id_nomina_periodo: string
          id_persona: number
          id_recurrente: string | null
          id_segmento_nomina: string | null
          monto: number | null
          origen: string
          tipo: string
          unidad: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cantidad?: number | null
          categoria: string
          created_at?: string
          estado?: string
          fecha_desde?: string | null
          fecha_hasta?: string | null
          glosa?: string | null
          id?: string
          id_concepto?: number | null
          id_empresa: number
          id_nomina_periodo: string
          id_persona: number
          id_recurrente?: string | null
          id_segmento_nomina?: string | null
          monto?: number | null
          origen?: string
          tipo: string
          unidad?: string | null
          updated_at?: string
        }
        Update: {
          cantidad?: number | null
          categoria?: string
          created_at?: string
          estado?: string
          fecha_desde?: string | null
          fecha_hasta?: string | null
          glosa?: string | null
          id?: string
          id_concepto?: number | null
          id_empresa?: number
          id_nomina_periodo?: string
          id_persona?: number
          id_recurrente?: string | null
          id_segmento_nomina?: string | null
          monto?: number | null
          origen?: string
          tipo?: string
          unidad?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_nomina_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
          {
            foreignKeyName: "movimiento_nomina_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "movimiento_nomina_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_nomina_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "movimiento_nomina_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "movimiento_nomina_id_recurrente_fkey"
            columns: ["id_recurrente"]
            isOneToOne: false
            referencedRelation: "movimiento_recurrente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimiento_nomina_id_segmento_nomina_fkey"
            columns: ["id_segmento_nomina"]
            isOneToOne: false
            referencedRelation: "segmento_nomina"
            referencedColumns: ["id"]
          },
        ]
      }
      movimiento_recurrente: {
        Row: {
          activo_desde: string
          activo_hasta: string | null
          cantidad: number | null
          categoria: string
          created_at: string
          estado: string
          frecuencia: string
          glosa: string | null
          id: string
          id_cargo: number | null
          id_centro_costo: number | null
          id_concepto: number | null
          id_empresa: number
          id_grupo: number | null
          id_haberdescuento_origen: number | null
          id_persona: number | null
          id_segmento_nomina: string | null
          id_tipo_contrato: number | null
          monto: number | null
          tipo: string
          unidad: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo_desde: string
          activo_hasta?: string | null
          cantidad?: number | null
          categoria: string
          created_at?: string
          estado?: string
          frecuencia?: string
          glosa?: string | null
          id?: string
          id_cargo?: number | null
          id_centro_costo?: number | null
          id_concepto?: number | null
          id_empresa: number
          id_grupo?: number | null
          id_haberdescuento_origen?: number | null
          id_persona?: number | null
          id_segmento_nomina?: string | null
          id_tipo_contrato?: number | null
          monto?: number | null
          tipo: string
          unidad?: string | null
          updated_at?: string
        }
        Update: {
          activo_desde?: string
          activo_hasta?: string | null
          cantidad?: number | null
          categoria?: string
          created_at?: string
          estado?: string
          frecuencia?: string
          glosa?: string | null
          id?: string
          id_cargo?: number | null
          id_centro_costo?: number | null
          id_concepto?: number | null
          id_empresa?: number
          id_grupo?: number | null
          id_haberdescuento_origen?: number | null
          id_persona?: number | null
          id_segmento_nomina?: string | null
          id_tipo_contrato?: number | null
          monto?: number | null
          tipo?: string
          unidad?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_recurrente_id_centro_costo_fkey"
            columns: ["id_centro_costo"]
            isOneToOne: false
            referencedRelation: "centro_costo"
            referencedColumns: ["id_centro_costo"]
          },
          {
            foreignKeyName: "movimiento_recurrente_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
          {
            foreignKeyName: "movimiento_recurrente_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "movimiento_recurrente_id_haberdescuento_origen_fkey"
            columns: ["id_haberdescuento_origen"]
            isOneToOne: false
            referencedRelation: "haberdescuento_persona"
            referencedColumns: ["id_asignacion"]
          },
          {
            foreignKeyName: "movimiento_recurrente_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "movimiento_recurrente_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "movimiento_recurrente_id_segmento_nomina_fkey"
            columns: ["id_segmento_nomina"]
            isOneToOne: false
            referencedRelation: "segmento_nomina"
            referencedColumns: ["id"]
          },
        ]
      }
      movimiento_variable_mensual: {
        Row: {
          estado: string
          fecha_actualizacion: string
          fecha_anulacion: string | null
          fecha_registro: string
          id_concepto: number
          id_movimiento_variable: number
          id_persona: number
          monto: number
          motivo_anulacion: string | null
          observacion: string | null
          origen: string
          periodo: string
        }
        ComputedFields: never
        Insert: {
          estado?: string
          fecha_actualizacion?: string
          fecha_anulacion?: string | null
          fecha_registro?: string
          id_concepto: number
          id_movimiento_variable?: number
          id_persona: number
          monto: number
          motivo_anulacion?: string | null
          observacion?: string | null
          origen?: string
          periodo: string
        }
        Update: {
          estado?: string
          fecha_actualizacion?: string
          fecha_anulacion?: string | null
          fecha_registro?: string
          id_concepto?: number
          id_movimiento_variable?: number
          id_persona?: number
          monto?: number
          motivo_anulacion?: string | null
          observacion?: string | null
          origen?: string
          periodo?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_variable_mensual_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
          {
            foreignKeyName: "movimiento_variable_mensual_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "movimiento_variable_mensual_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      nomina_calculo_concepto: {
        Row: {
          afecta_liquido: boolean
          codigo_lre_snapshot: string | null
          created_at: string
          id_calculo_concepto: number
          id_calculo_trabajador: number
          id_concepto: number | null
          imponible: boolean
          monto: number
          nombre_concepto_snapshot: string
          origen: string
          tipo: string
          trazabilidad_json: Json | null
          tributable: boolean
        }
        ComputedFields: never
        Insert: {
          afecta_liquido?: boolean
          codigo_lre_snapshot?: string | null
          created_at?: string
          id_calculo_concepto?: number
          id_calculo_trabajador: number
          id_concepto?: number | null
          imponible?: boolean
          monto?: number
          nombre_concepto_snapshot: string
          origen: string
          tipo: string
          trazabilidad_json?: Json | null
          tributable?: boolean
        }
        Update: {
          afecta_liquido?: boolean
          codigo_lre_snapshot?: string | null
          created_at?: string
          id_calculo_concepto?: number
          id_calculo_trabajador?: number
          id_concepto?: number | null
          imponible?: boolean
          monto?: number
          nombre_concepto_snapshot?: string
          origen?: string
          tipo?: string
          trazabilidad_json?: Json | null
          tributable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "nomina_calculo_concepto_id_calculo_trabajador_fkey"
            columns: ["id_calculo_trabajador"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_trabajador"
            referencedColumns: ["id_calculo_trabajador"]
          },
          {
            foreignKeyName: "nomina_calculo_concepto_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
        ]
      }
      nomina_calculo_issue: {
        Row: {
          campo: string | null
          codigo: string
          created_at: string
          entidad_id: string | null
          id_calculo_periodo: number
          id_calculo_trabajador: number | null
          id_issue: number
          mensaje: string
          origen: string
          severidad: string
        }
        ComputedFields: never
        Insert: {
          campo?: string | null
          codigo: string
          created_at?: string
          entidad_id?: string | null
          id_calculo_periodo: number
          id_calculo_trabajador?: number | null
          id_issue?: number
          mensaje: string
          origen: string
          severidad: string
        }
        Update: {
          campo?: string | null
          codigo?: string
          created_at?: string
          entidad_id?: string | null
          id_calculo_periodo?: number
          id_calculo_trabajador?: number | null
          id_issue?: number
          mensaje?: string
          origen?: string
          severidad?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_calculo_issue_id_calculo_periodo_fkey"
            columns: ["id_calculo_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_calculo_issue_id_calculo_periodo_fkey"
            columns: ["id_calculo_periodo"]
            isOneToOne: false
            referencedRelation: "v_nomina_estado_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_calculo_issue_id_calculo_trabajador_fkey"
            columns: ["id_calculo_trabajador"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_trabajador"
            referencedColumns: ["id_calculo_trabajador"]
          },
        ]
      }
      nomina_calculo_parametro: {
        Row: {
          clave: string
          created_at: string
          grupo: string
          id_calculo_parametro: number
          id_calculo_periodo: number
          origen: string
          valor: string | null
          valor_numerico: number | null
          vigencia: string | null
        }
        ComputedFields: never
        Insert: {
          clave: string
          created_at?: string
          grupo: string
          id_calculo_parametro?: number
          id_calculo_periodo: number
          origen?: string
          valor?: string | null
          valor_numerico?: number | null
          vigencia?: string | null
        }
        Update: {
          clave?: string
          created_at?: string
          grupo?: string
          id_calculo_parametro?: number
          id_calculo_periodo?: number
          origen?: string
          valor?: string | null
          valor_numerico?: number | null
          vigencia?: string | null
        }
        Relationships: []
      }
      nomina_calculo_periodo: {
        Row: {
          activo: boolean
          aprobacion_operativa_advertencias: NonNullable<Json>
          aprobacion_operativa_estado: string | null
          aprobacion_operativa_fecha: string | null
          aprobacion_operativa_metadata: NonNullable<Json>
          aprobacion_operativa_usuario_id: string | null
          aprobacion_operativa_usuario_label: string | null
          cierre_operativo_estado: string | null
          cierre_operativo_fecha: string | null
          cierre_operativo_metadata: NonNullable<Json>
          cierre_operativo_observacion: string | null
          cierre_operativo_usuario_id: string | null
          cierre_operativo_usuario_label: string | null
          created_at: string
          estado: string
          fecha_generacion: string
          hash_entradas: string | null
          hash_parametros: string | null
          hash_snapshot: string | null
          id_calculo_periodo: number
          id_empresa: number | null
          id_nomina_periodo: string | null
          id_preparacion_nomina: number | null
          observacion_anulacion: string | null
          origen: string
          periodo: string
          reapertura_operativa_fecha: string | null
          reapertura_operativa_metadata: NonNullable<Json>
          reapertura_operativa_usuario_id: string | null
          reapertura_operativa_usuario_label: string | null
          reemplazado_por: number | null
          tipo_preparacion: string | null
          total_advertencias: number
          total_bloqueados: number
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          total_trabajadores: number
          updated_at: string
          usuario_generador: string | null
          version_motor: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          aprobacion_operativa_advertencias?: NonNullable<Json>
          aprobacion_operativa_estado?: string | null
          aprobacion_operativa_fecha?: string | null
          aprobacion_operativa_metadata?: NonNullable<Json>
          aprobacion_operativa_usuario_id?: string | null
          aprobacion_operativa_usuario_label?: string | null
          cierre_operativo_estado?: string | null
          cierre_operativo_fecha?: string | null
          cierre_operativo_metadata?: NonNullable<Json>
          cierre_operativo_observacion?: string | null
          cierre_operativo_usuario_id?: string | null
          cierre_operativo_usuario_label?: string | null
          created_at?: string
          estado?: string
          fecha_generacion?: string
          hash_entradas?: string | null
          hash_parametros?: string | null
          hash_snapshot?: string | null
          id_calculo_periodo?: number
          id_empresa?: number | null
          id_nomina_periodo?: string | null
          id_preparacion_nomina?: number | null
          observacion_anulacion?: string | null
          origen?: string
          periodo: string
          reapertura_operativa_fecha?: string | null
          reapertura_operativa_metadata?: NonNullable<Json>
          reapertura_operativa_usuario_id?: string | null
          reapertura_operativa_usuario_label?: string | null
          reemplazado_por?: number | null
          tipo_preparacion?: string | null
          total_advertencias?: number
          total_bloqueados?: number
          total_descuentos?: number
          total_haberes?: number
          total_liquido?: number
          total_trabajadores?: number
          updated_at?: string
          usuario_generador?: string | null
          version_motor: string
        }
        Update: {
          activo?: boolean
          aprobacion_operativa_advertencias?: NonNullable<Json>
          aprobacion_operativa_estado?: string | null
          aprobacion_operativa_fecha?: string | null
          aprobacion_operativa_metadata?: NonNullable<Json>
          aprobacion_operativa_usuario_id?: string | null
          aprobacion_operativa_usuario_label?: string | null
          cierre_operativo_estado?: string | null
          cierre_operativo_fecha?: string | null
          cierre_operativo_metadata?: NonNullable<Json>
          cierre_operativo_observacion?: string | null
          cierre_operativo_usuario_id?: string | null
          cierre_operativo_usuario_label?: string | null
          created_at?: string
          estado?: string
          fecha_generacion?: string
          hash_entradas?: string | null
          hash_parametros?: string | null
          hash_snapshot?: string | null
          id_calculo_periodo?: number
          id_empresa?: number | null
          id_nomina_periodo?: string | null
          id_preparacion_nomina?: number | null
          observacion_anulacion?: string | null
          origen?: string
          periodo?: string
          reapertura_operativa_fecha?: string | null
          reapertura_operativa_metadata?: NonNullable<Json>
          reapertura_operativa_usuario_id?: string | null
          reapertura_operativa_usuario_label?: string | null
          reemplazado_por?: number | null
          tipo_preparacion?: string | null
          total_advertencias?: number
          total_bloqueados?: number
          total_descuentos?: number
          total_haberes?: number
          total_liquido?: number
          total_trabajadores?: number
          updated_at?: string
          usuario_generador?: string | null
          version_motor?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_calculo_periodo_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "nomina_calculo_periodo_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_calculo_periodo_preparacion_fk"
            columns: ["id_preparacion_nomina"]
            isOneToOne: false
            referencedRelation: "nomina_preparacion"
            referencedColumns: ["id_preparacion_nomina"]
          },
          {
            foreignKeyName: "nomina_calculo_periodo_reemplazado_por_fkey"
            columns: ["reemplazado_por"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_calculo_periodo_reemplazado_por_fkey"
            columns: ["reemplazado_por"]
            isOneToOne: false
            referencedRelation: "v_nomina_estado_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
        ]
      }
      nomina_calculo_trabajador: {
        Row: {
          base_imponible_previsional: number
          base_tributable: number
          cotizacion_afc: number
          cotizacion_afp: number
          cotizacion_ley_16744_empleador: number
          cotizacion_salud: number
          cotizacion_sanna: number
          cotizacion_sis: number
          created_at: string
          estado: string
          id_calculo_periodo: number
          id_calculo_trabajador: number
          id_persona: number
          impuesto_unico: number
          liquido_preliminar: number
          nombre_completo_snapshot: string
          rut: string
          sueldo_base: number
          total_descuentos_legales: number
          total_descuentos_voluntarios: number
          total_haberes_imponibles: number
          total_haberes_no_imponibles: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_imponible_previsional?: number
          base_tributable?: number
          cotizacion_afc?: number
          cotizacion_afp?: number
          cotizacion_ley_16744_empleador?: number
          cotizacion_salud?: number
          cotizacion_sanna?: number
          cotizacion_sis?: number
          created_at?: string
          estado: string
          id_calculo_periodo: number
          id_calculo_trabajador?: number
          id_persona: number
          impuesto_unico?: number
          liquido_preliminar?: number
          nombre_completo_snapshot: string
          rut: string
          sueldo_base?: number
          total_descuentos_legales?: number
          total_descuentos_voluntarios?: number
          total_haberes_imponibles?: number
          total_haberes_no_imponibles?: number
          updated_at?: string
        }
        Update: {
          base_imponible_previsional?: number
          base_tributable?: number
          cotizacion_afc?: number
          cotizacion_afp?: number
          cotizacion_ley_16744_empleador?: number
          cotizacion_salud?: number
          cotizacion_sanna?: number
          cotizacion_sis?: number
          created_at?: string
          estado?: string
          id_calculo_periodo?: number
          id_calculo_trabajador?: number
          id_persona?: number
          impuesto_unico?: number
          liquido_preliminar?: number
          nombre_completo_snapshot?: string
          rut?: string
          sueldo_base?: number
          total_descuentos_legales?: number
          total_descuentos_voluntarios?: number
          total_haberes_imponibles?: number
          total_haberes_no_imponibles?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_calculo_trabajador_id_calculo_periodo_fkey"
            columns: ["id_calculo_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_calculo_trabajador_id_calculo_periodo_fkey"
            columns: ["id_calculo_periodo"]
            isOneToOne: false
            referencedRelation: "v_nomina_estado_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_calculo_trabajador_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "nomina_calculo_trabajador_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      nomina_calculo_trazabilidad: {
        Row: {
          campo_fuente: string
          codigo: string
          created_at: string
          formula: string
          id_calculo_periodo: number
          id_calculo_trabajador: number | null
          id_trazabilidad: number
          observacion: string | null
          origen: string
          tabla_fuente: string
          valor_entrada: Json | null
          valor_resultado: Json | null
          vigencia_fin: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          campo_fuente: string
          codigo: string
          created_at?: string
          formula: string
          id_calculo_periodo: number
          id_calculo_trabajador?: number | null
          id_trazabilidad?: number
          observacion?: string | null
          origen: string
          tabla_fuente: string
          valor_entrada?: Json | null
          valor_resultado?: Json | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          campo_fuente?: string
          codigo?: string
          created_at?: string
          formula?: string
          id_calculo_periodo?: number
          id_calculo_trabajador?: number | null
          id_trazabilidad?: number
          observacion?: string | null
          origen?: string
          tabla_fuente?: string
          valor_entrada?: Json | null
          valor_resultado?: Json | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nomina_calculo_trazabilidad_id_calculo_periodo_fkey"
            columns: ["id_calculo_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_calculo_trazabilidad_id_calculo_periodo_fkey"
            columns: ["id_calculo_periodo"]
            isOneToOne: false
            referencedRelation: "v_nomina_estado_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_calculo_trazabilidad_id_calculo_trabajador_fkey"
            columns: ["id_calculo_trabajador"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_trabajador"
            referencedColumns: ["id_calculo_trabajador"]
          },
        ]
      }
      nomina_calculo_verificacion: {
        Row: {
          coincide: boolean
          diferencias: NonNullable<Json>
          duracion_ms: number | null
          id: number
          id_calculo_periodo: number | null
          id_empresa: number
          id_nomina_periodo: string
          totales: NonNullable<Json>
          trabajadores_comparados: number
          trabajadores_con_diferencia: number
          verificado_at: string
          verificado_por: string | null
        }
        ComputedFields: never
        Insert: {
          coincide: boolean
          diferencias?: NonNullable<Json>
          duracion_ms?: number | null
          id?: never
          id_calculo_periodo?: number | null
          id_empresa: number
          id_nomina_periodo: string
          totales?: NonNullable<Json>
          trabajadores_comparados?: number
          trabajadores_con_diferencia?: number
          verificado_at?: string
          verificado_por?: string | null
        }
        Update: {
          coincide?: boolean
          diferencias?: NonNullable<Json>
          duracion_ms?: number | null
          id?: never
          id_calculo_periodo?: number | null
          id_empresa?: number
          id_nomina_periodo?: string
          totales?: NonNullable<Json>
          trabajadores_comparados?: number
          trabajadores_con_diferencia?: number
          verificado_at?: string
          verificado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nomina_calculo_verificacion_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "nomina_calculo_verificacion_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_consolidacion: {
        Row: {
          created_at: string
          estado: string
          id: string
          id_empresa: number
          id_nomina_destino: string
          id_nomina_origen: string
          metadata: NonNullable<Json>
          monto_pagado: number
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado?: string
          id?: string
          id_empresa: number
          id_nomina_destino: string
          id_nomina_origen: string
          metadata?: NonNullable<Json>
          monto_pagado?: number
          tipo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          estado?: string
          id?: string
          id_empresa?: number
          id_nomina_destino?: string
          id_nomina_origen?: string
          metadata?: NonNullable<Json>
          monto_pagado?: number
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_consolidacion_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "nomina_consolidacion_id_nomina_destino_fkey"
            columns: ["id_nomina_destino"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_consolidacion_id_nomina_origen_fkey"
            columns: ["id_nomina_origen"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_insumo_trabajador: {
        Row: {
          congelado_at: string
          congelado_by: string | null
          datos: NonNullable<Json>
          huella: string
          id: number
          id_contrato: number | null
          id_empresa: number
          id_nomina_periodo: string
          id_persona: number
        }
        ComputedFields: never
        Insert: {
          congelado_at?: string
          congelado_by?: string | null
          datos: NonNullable<Json>
          huella: string
          id?: never
          id_contrato?: number | null
          id_empresa: number
          id_nomina_periodo: string
          id_persona: number
        }
        Update: {
          congelado_at?: string
          congelado_by?: string | null
          datos?: NonNullable<Json>
          huella?: string
          id?: never
          id_contrato?: number | null
          id_empresa?: number
          id_nomina_periodo?: string
          id_persona?: number
        }
        Relationships: [
          {
            foreignKeyName: "nomina_insumo_trabajador_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "nomina_insumo_trabajador_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_liquidacion_concepto: {
        Row: {
          base: number | null
          cantidad: number | null
          clasificacion: string | null
          codigo: string | null
          codigo_lre: string | null
          created_at: string
          id_concepto: number | null
          id_liquidacion_concepto: number
          id_liquidacion_trabajador: number
          metadata: NonNullable<Json>
          monto: number
          nombre: string
          orden: number
          tasa: number | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          base?: number | null
          cantidad?: number | null
          clasificacion?: string | null
          codigo?: string | null
          codigo_lre?: string | null
          created_at?: string
          id_concepto?: number | null
          id_liquidacion_concepto?: number
          id_liquidacion_trabajador: number
          metadata?: NonNullable<Json>
          monto?: number
          nombre: string
          orden?: number
          tasa?: number | null
          tipo: string
        }
        Update: {
          base?: number | null
          cantidad?: number | null
          clasificacion?: string | null
          codigo?: string | null
          codigo_lre?: string | null
          created_at?: string
          id_concepto?: number | null
          id_liquidacion_concepto?: number
          id_liquidacion_trabajador?: number
          metadata?: NonNullable<Json>
          monto?: number
          nombre?: string
          orden?: number
          tasa?: number | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_liquidacion_concepto_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
          {
            foreignKeyName: "nomina_liquidacion_concepto_id_liquidacion_trabajador_fkey"
            columns: ["id_liquidacion_trabajador"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_trabajador"
            referencedColumns: ["id_liquidacion_trabajador"]
          },
        ]
      }
      nomina_liquidacion_emision: {
        Row: {
          canal: string
          emitido_en: string
          id_liquidacion_emision: number
          id_liquidacion_periodo: number
          id_liquidacion_trabajador: number
          metadata: NonNullable<Json>
          usuario_id: string | null
          usuario_label: string
          version_liquidacion: number
        }
        ComputedFields: never
        Insert: {
          canal?: string
          emitido_en?: string
          id_liquidacion_emision?: number
          id_liquidacion_periodo: number
          id_liquidacion_trabajador: number
          metadata?: NonNullable<Json>
          usuario_id?: string | null
          usuario_label: string
          version_liquidacion?: number
        }
        Update: {
          canal?: string
          emitido_en?: string
          id_liquidacion_emision?: number
          id_liquidacion_periodo?: number
          id_liquidacion_trabajador?: number
          metadata?: NonNullable<Json>
          usuario_id?: string | null
          usuario_label?: string
          version_liquidacion?: number
        }
        Relationships: [
          {
            foreignKeyName: "nomina_liquidacion_emision_id_liquidacion_periodo_fkey"
            columns: ["id_liquidacion_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_periodo"
            referencedColumns: ["id_liquidacion_periodo"]
          },
          {
            foreignKeyName: "nomina_liquidacion_emision_id_liquidacion_trabajador_fkey"
            columns: ["id_liquidacion_trabajador"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_trabajador"
            referencedColumns: ["id_liquidacion_trabajador"]
          },
        ]
      }
      nomina_liquidacion_periodo: {
        Row: {
          activo: boolean
          created_at: string
          estado: string
          fecha_generacion: string
          id_calculo_periodo: number
          id_empresa: number | null
          id_liquidacion_origen: number | null
          id_liquidacion_periodo: number
          id_liquidacion_reemplazada: number | null
          id_nomina_periodo: string | null
          id_preparacion_nomina: number | null
          metadata: NonNullable<Json>
          periodo: string
          tipo_liquidacion: string
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          total_trabajadores: number
          updated_at: string
          usuario_generacion_id: string | null
          usuario_generacion_label: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          estado?: string
          fecha_generacion?: string
          id_calculo_periodo: number
          id_empresa?: number | null
          id_liquidacion_origen?: number | null
          id_liquidacion_periodo?: number
          id_liquidacion_reemplazada?: number | null
          id_nomina_periodo?: string | null
          id_preparacion_nomina?: number | null
          metadata?: NonNullable<Json>
          periodo: string
          tipo_liquidacion?: string
          total_descuentos?: number
          total_haberes?: number
          total_liquido?: number
          total_trabajadores?: number
          updated_at?: string
          usuario_generacion_id?: string | null
          usuario_generacion_label?: string | null
          version?: number
        }
        Update: {
          activo?: boolean
          created_at?: string
          estado?: string
          fecha_generacion?: string
          id_calculo_periodo?: number
          id_empresa?: number | null
          id_liquidacion_origen?: number | null
          id_liquidacion_periodo?: number
          id_liquidacion_reemplazada?: number | null
          id_nomina_periodo?: string | null
          id_preparacion_nomina?: number | null
          metadata?: NonNullable<Json>
          periodo?: string
          tipo_liquidacion?: string
          total_descuentos?: number
          total_haberes?: number
          total_liquido?: number
          total_trabajadores?: number
          updated_at?: string
          usuario_generacion_id?: string | null
          usuario_generacion_label?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "nomina_liquidacion_periodo_id_calculo_periodo_fkey"
            columns: ["id_calculo_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_liquidacion_periodo_id_calculo_periodo_fkey"
            columns: ["id_calculo_periodo"]
            isOneToOne: false
            referencedRelation: "v_nomina_estado_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_liquidacion_periodo_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "nomina_liquidacion_periodo_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_liquidacion_periodo_origen_fk"
            columns: ["id_liquidacion_origen"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_periodo"
            referencedColumns: ["id_liquidacion_periodo"]
          },
          {
            foreignKeyName: "nomina_liquidacion_periodo_preparacion_fk"
            columns: ["id_preparacion_nomina"]
            isOneToOne: false
            referencedRelation: "nomina_preparacion"
            referencedColumns: ["id_preparacion_nomina"]
          },
          {
            foreignKeyName: "nomina_liquidacion_periodo_reemplazada_fk"
            columns: ["id_liquidacion_reemplazada"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_periodo"
            referencedColumns: ["id_liquidacion_periodo"]
          },
        ]
      }
      nomina_liquidacion_revision_evento: {
        Row: {
          accion: string
          estado_nuevo: string
          estado_previo: string | null
          id_liquidacion_periodo: number
          id_liquidacion_revision_evento: number
          id_liquidacion_trabajador: number
          metadata: NonNullable<Json>
          registrado_en: string
          usuario_id: string | null
          usuario_label: string
        }
        ComputedFields: never
        Insert: {
          accion: string
          estado_nuevo: string
          estado_previo?: string | null
          id_liquidacion_periodo: number
          id_liquidacion_revision_evento?: number
          id_liquidacion_trabajador: number
          metadata?: NonNullable<Json>
          registrado_en?: string
          usuario_id?: string | null
          usuario_label: string
        }
        Update: {
          accion?: string
          estado_nuevo?: string
          estado_previo?: string | null
          id_liquidacion_periodo?: number
          id_liquidacion_revision_evento?: number
          id_liquidacion_trabajador?: number
          metadata?: NonNullable<Json>
          registrado_en?: string
          usuario_id?: string | null
          usuario_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_liquidacion_revision_even_id_liquidacion_trabajador_fkey"
            columns: ["id_liquidacion_trabajador"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_trabajador"
            referencedColumns: ["id_liquidacion_trabajador"]
          },
          {
            foreignKeyName: "nomina_liquidacion_revision_evento_id_liquidacion_periodo_fkey"
            columns: ["id_liquidacion_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_periodo"
            referencedColumns: ["id_liquidacion_periodo"]
          },
        ]
      }
      nomina_liquidacion_trabajador: {
        Row: {
          base_imponible: number
          base_tributable: number
          cargo: string | null
          centro_costo: string | null
          created_at: string
          dias_trabajados: number | null
          estado: string
          estado_revision: string | null
          fecha_ingreso: string | null
          fecha_pago: string | null
          forma_pago: string | null
          id_calculo_periodo: number
          id_contrato: number | null
          id_liquidacion_periodo: number
          id_liquidacion_trabajador: number
          id_persona: number | null
          liquido_pagar: number
          metadata: NonNullable<Json>
          nombre_trabajador: string
          observaciones: NonNullable<Json>
          rut: string | null
          total_aportes_empleador_referencia: number
          total_descuentos: number
          total_haberes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_imponible?: number
          base_tributable?: number
          cargo?: string | null
          centro_costo?: string | null
          created_at?: string
          dias_trabajados?: number | null
          estado?: string
          estado_revision?: string | null
          fecha_ingreso?: string | null
          fecha_pago?: string | null
          forma_pago?: string | null
          id_calculo_periodo: number
          id_contrato?: number | null
          id_liquidacion_periodo: number
          id_liquidacion_trabajador?: number
          id_persona?: number | null
          liquido_pagar?: number
          metadata?: NonNullable<Json>
          nombre_trabajador: string
          observaciones?: NonNullable<Json>
          rut?: string | null
          total_aportes_empleador_referencia?: number
          total_descuentos?: number
          total_haberes?: number
          updated_at?: string
        }
        Update: {
          base_imponible?: number
          base_tributable?: number
          cargo?: string | null
          centro_costo?: string | null
          created_at?: string
          dias_trabajados?: number | null
          estado?: string
          estado_revision?: string | null
          fecha_ingreso?: string | null
          fecha_pago?: string | null
          forma_pago?: string | null
          id_calculo_periodo?: number
          id_contrato?: number | null
          id_liquidacion_periodo?: number
          id_liquidacion_trabajador?: number
          id_persona?: number | null
          liquido_pagar?: number
          metadata?: NonNullable<Json>
          nombre_trabajador?: string
          observaciones?: NonNullable<Json>
          rut?: string | null
          total_aportes_empleador_referencia?: number
          total_descuentos?: number
          total_haberes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_liquidacion_trabajador_id_liquidacion_periodo_fkey"
            columns: ["id_liquidacion_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_periodo"
            referencedColumns: ["id_liquidacion_periodo"]
          },
          {
            foreignKeyName: "nomina_liquidacion_trabajador_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "nomina_liquidacion_trabajador_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      nomina_lre_exportacion: {
        Row: {
          canal: string
          conceptos_sin_codigo: number
          exportado_en: string
          id_liquidacion_periodo: number
          id_lre_exportacion: number
          id_nomina_periodo: string | null
          metadata: NonNullable<Json>
          periodo: string
          total_lineas: number
          total_trabajadores: number
          usuario_id: string | null
          usuario_label: string
          version_liquidacion: number
        }
        ComputedFields: never
        Insert: {
          canal?: string
          conceptos_sin_codigo?: number
          exportado_en?: string
          id_liquidacion_periodo: number
          id_lre_exportacion?: number
          id_nomina_periodo?: string | null
          metadata?: NonNullable<Json>
          periodo: string
          total_lineas?: number
          total_trabajadores?: number
          usuario_id?: string | null
          usuario_label: string
          version_liquidacion?: number
        }
        Update: {
          canal?: string
          conceptos_sin_codigo?: number
          exportado_en?: string
          id_liquidacion_periodo?: number
          id_lre_exportacion?: number
          id_nomina_periodo?: string | null
          metadata?: NonNullable<Json>
          periodo?: string
          total_lineas?: number
          total_trabajadores?: number
          usuario_id?: string | null
          usuario_label?: string
          version_liquidacion?: number
        }
        Relationships: [
          {
            foreignKeyName: "nomina_lre_exportacion_id_liquidacion_periodo_fkey"
            columns: ["id_liquidacion_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_periodo"
            referencedColumns: ["id_liquidacion_periodo"]
          },
          {
            foreignKeyName: "nomina_lre_exportacion_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_periodo: {
        Row: {
          aprobado_at: string | null
          calculado_at: string | null
          calculo_vigente: boolean
          closed_at: string | null
          codigo_ciclo: string
          created_at: string
          empresa_nombre: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          id: string
          id_calculo_periodo_vigente: number | null
          id_empresa: number
          maximo_paso_completado: string | null
          maximo_paso_completado_at: string | null
          motivo_cierre: string | null
          naturaleza: string
          nomina_origen_id: string | null
          paso_visitado_at: string | null
          periodo: string
          plantilla_ciclo_id: string | null
          tipo: string
          total_advertencias: number
          total_descuentos: number
          total_haberes: number
          total_incidencias_criticas: number
          total_liquido: number
          total_segmentos: number
          total_trabajadores: number
          ultimo_paso_visitado: string | null
          updated_at: string
          validado_at: string | null
          version_calculo: number
          version_estado: number
        }
        ComputedFields: never
        Insert: {
          aprobado_at?: string | null
          calculado_at?: string | null
          calculo_vigente?: boolean
          closed_at?: string | null
          codigo_ciclo: string
          created_at?: string
          empresa_nombre?: string | null
          estado?: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago?: string | null
          id?: string
          id_calculo_periodo_vigente?: number | null
          id_empresa: number
          maximo_paso_completado?: string | null
          maximo_paso_completado_at?: string | null
          motivo_cierre?: string | null
          naturaleza: string
          nomina_origen_id?: string | null
          paso_visitado_at?: string | null
          periodo: string
          plantilla_ciclo_id?: string | null
          tipo?: string
          total_advertencias?: number
          total_descuentos?: number
          total_haberes?: number
          total_incidencias_criticas?: number
          total_liquido?: number
          total_segmentos?: number
          total_trabajadores?: number
          ultimo_paso_visitado?: string | null
          updated_at?: string
          validado_at?: string | null
          version_calculo?: number
          version_estado?: number
        }
        Update: {
          aprobado_at?: string | null
          calculado_at?: string | null
          calculo_vigente?: boolean
          closed_at?: string | null
          codigo_ciclo?: string
          created_at?: string
          empresa_nombre?: string | null
          estado?: string
          fecha_fin?: string
          fecha_inicio?: string
          fecha_pago?: string | null
          id?: string
          id_calculo_periodo_vigente?: number | null
          id_empresa?: number
          maximo_paso_completado?: string | null
          maximo_paso_completado_at?: string | null
          motivo_cierre?: string | null
          naturaleza?: string
          nomina_origen_id?: string | null
          paso_visitado_at?: string | null
          periodo?: string
          plantilla_ciclo_id?: string | null
          tipo?: string
          total_advertencias?: number
          total_descuentos?: number
          total_haberes?: number
          total_incidencias_criticas?: number
          total_liquido?: number
          total_segmentos?: number
          total_trabajadores?: number
          ultimo_paso_visitado?: string | null
          updated_at?: string
          validado_at?: string | null
          version_calculo?: number
          version_estado?: number
        }
        Relationships: [
          {
            foreignKeyName: "nomina_periodo_id_calculo_periodo_vigente_fkey"
            columns: ["id_calculo_periodo_vigente"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_periodo_id_calculo_periodo_vigente_fkey"
            columns: ["id_calculo_periodo_vigente"]
            isOneToOne: false
            referencedRelation: "v_nomina_estado_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_periodo_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "nomina_periodo_nomina_origen_id_fkey"
            columns: ["nomina_origen_id"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_periodo_plantilla_ciclo_id_fkey"
            columns: ["plantilla_ciclo_id"]
            isOneToOne: false
            referencedRelation: "nomina_plantilla_ciclo"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_periodo_diagnostico: {
        Row: {
          activo: boolean
          cerrado_en: string | null
          cerrado_motivo: string | null
          created_at: string
          estado: string
          fingerprint: string | null
          id_diagnostico: number
          id_empresa: number
          payload: NonNullable<Json>
          periodo: string
          updated_at: string
          verificado_en: string
          verificado_por: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          cerrado_en?: string | null
          cerrado_motivo?: string | null
          created_at?: string
          estado?: string
          fingerprint?: string | null
          id_diagnostico?: number
          id_empresa?: number
          payload: NonNullable<Json>
          periodo: string
          updated_at?: string
          verificado_en?: string
          verificado_por: string
        }
        Update: {
          activo?: boolean
          cerrado_en?: string | null
          cerrado_motivo?: string | null
          created_at?: string
          estado?: string
          fingerprint?: string | null
          id_diagnostico?: number
          id_empresa?: number
          payload?: NonNullable<Json>
          periodo?: string
          updated_at?: string
          verificado_en?: string
          verificado_por?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_periodo_diagnostico_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
        ]
      }
      nomina_plantilla_ciclo: {
        Row: {
          activo: boolean
          codigo: string
          configuracion: NonNullable<Json>
          created_at: string
          descripcion: string | null
          id: string
          id_empresa: number
          naturaleza: string
          nombre: string
          politica_fin_semana: string
          regla_anticipo: Json | null
          regla_fecha_pago: NonNullable<Json>
          tipo: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo: string
          configuracion?: NonNullable<Json>
          created_at?: string
          descripcion?: string | null
          id?: string
          id_empresa: number
          naturaleza: string
          nombre: string
          politica_fin_semana?: string
          regla_anticipo?: Json | null
          regla_fecha_pago: NonNullable<Json>
          tipo: string
          updated_at?: string
          version?: number
        }
        Update: {
          activo?: boolean
          codigo?: string
          configuracion?: NonNullable<Json>
          created_at?: string
          descripcion?: string | null
          id?: string
          id_empresa?: number
          naturaleza?: string
          nombre?: string
          politica_fin_semana?: string
          regla_anticipo?: Json | null
          regla_fecha_pago?: NonNullable<Json>
          tipo?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "nomina_plantilla_ciclo_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
        ]
      }
      nomina_politica_calculo: {
        Row: {
          actualizado_at: string
          calculo_solo_servidor: boolean
          id_empresa: number
          verificacion_servidor_obligatoria: boolean
        }
        ComputedFields: never
        Insert: {
          actualizado_at?: string
          calculo_solo_servidor?: boolean
          id_empresa: number
          verificacion_servidor_obligatoria?: boolean
        }
        Update: {
          actualizado_at?: string
          calculo_solo_servidor?: boolean
          id_empresa?: number
          verificacion_servidor_obligatoria?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "nomina_politica_calculo_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: true
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
        ]
      }
      nomina_preparacion: {
        Row: {
          activo: boolean
          anulada_at: string | null
          anulada_by: string | null
          cerrada_at: string | null
          cerrada_by: string | null
          confirmada_at: string | null
          confirmada_by: string | null
          created_at: string
          created_by: string | null
          created_by_label: string | null
          estado: string
          id_calculo_origen: number | null
          id_empresa: number
          id_liquidacion_origen: number | null
          id_preparacion_nomina: number
          id_preparacion_origen: number | null
          metadata: NonNullable<Json>
          metodo_alcance: string
          modo_reproceso: string | null
          motivo: string | null
          motivo_anulacion: string | null
          periodo_origen: string | null
          periodo_pago: string
          tipo_preparacion: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          anulada_at?: string | null
          anulada_by?: string | null
          cerrada_at?: string | null
          cerrada_by?: string | null
          confirmada_at?: string | null
          confirmada_by?: string | null
          created_at?: string
          created_by?: string | null
          created_by_label?: string | null
          estado?: string
          id_calculo_origen?: number | null
          id_empresa: number
          id_liquidacion_origen?: number | null
          id_preparacion_nomina?: number
          id_preparacion_origen?: number | null
          metadata?: NonNullable<Json>
          metodo_alcance: string
          modo_reproceso?: string | null
          motivo?: string | null
          motivo_anulacion?: string | null
          periodo_origen?: string | null
          periodo_pago: string
          tipo_preparacion: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          anulada_at?: string | null
          anulada_by?: string | null
          cerrada_at?: string | null
          cerrada_by?: string | null
          confirmada_at?: string | null
          confirmada_by?: string | null
          created_at?: string
          created_by?: string | null
          created_by_label?: string | null
          estado?: string
          id_calculo_origen?: number | null
          id_empresa?: number
          id_liquidacion_origen?: number | null
          id_preparacion_nomina?: number
          id_preparacion_origen?: number | null
          metadata?: NonNullable<Json>
          metodo_alcance?: string
          modo_reproceso?: string | null
          motivo?: string | null
          motivo_anulacion?: string | null
          periodo_origen?: string | null
          periodo_pago?: string
          tipo_preparacion?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_preparacion_calculo_origen_fk"
            columns: ["id_calculo_origen"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_preparacion_calculo_origen_fk"
            columns: ["id_calculo_origen"]
            isOneToOne: false
            referencedRelation: "v_nomina_estado_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_preparacion_empresa_fk"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "nomina_preparacion_liquidacion_origen_fk"
            columns: ["id_liquidacion_origen"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_periodo"
            referencedColumns: ["id_liquidacion_periodo"]
          },
          {
            foreignKeyName: "nomina_preparacion_origen_fk"
            columns: ["id_preparacion_origen"]
            isOneToOne: false
            referencedRelation: "nomina_preparacion"
            referencedColumns: ["id_preparacion_nomina"]
          },
        ]
      }
      nomina_preparacion_evento: {
        Row: {
          created_at: string
          id_preparacion_evento: number
          id_preparacion_nomina: number
          metadata: NonNullable<Json>
          tipo_evento: string
          usuario_id: string | null
          usuario_label: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id_preparacion_evento?: number
          id_preparacion_nomina: number
          metadata?: NonNullable<Json>
          tipo_evento: string
          usuario_id?: string | null
          usuario_label?: string | null
        }
        Update: {
          created_at?: string
          id_preparacion_evento?: number
          id_preparacion_nomina?: number
          metadata?: NonNullable<Json>
          tipo_evento?: string
          usuario_id?: string | null
          usuario_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nomina_preparacion_evento_id_preparacion_nomina_fkey"
            columns: ["id_preparacion_nomina"]
            isOneToOne: false
            referencedRelation: "nomina_preparacion"
            referencedColumns: ["id_preparacion_nomina"]
          },
        ]
      }
      nomina_preparacion_trabajador: {
        Row: {
          created_at: string
          estado: string
          id_contrato: number | null
          id_persona: number
          id_preparacion_nomina: number
          id_preparacion_trabajador: number
          metadata: NonNullable<Json>
          motivo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado: string
          id_contrato?: number | null
          id_persona: number
          id_preparacion_nomina: number
          id_preparacion_trabajador?: number
          metadata?: NonNullable<Json>
          motivo?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          estado?: string
          id_contrato?: number | null
          id_persona?: number
          id_preparacion_nomina?: number
          id_preparacion_trabajador?: number
          metadata?: NonNullable<Json>
          motivo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_preparacion_trabajador_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "nomina_preparacion_trabajador_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "nomina_preparacion_trabajador_id_preparacion_nomina_fkey"
            columns: ["id_preparacion_nomina"]
            isOneToOne: false
            referencedRelation: "nomina_preparacion"
            referencedColumns: ["id_preparacion_nomina"]
          },
        ]
      }
      nomina_previred_exportacion: {
        Row: {
          canal: string
          conceptos_sin_codigo: number
          conceptos_sin_mapeo: number
          exportado_en: string
          id_liquidacion_periodo: number
          id_nomina_periodo: string | null
          id_previred_exportacion: number
          metadata: NonNullable<Json>
          periodo: string
          total_lineas: number
          total_trabajadores: number
          usuario_id: string | null
          usuario_label: string
          version_liquidacion: number
        }
        ComputedFields: never
        Insert: {
          canal?: string
          conceptos_sin_codigo?: number
          conceptos_sin_mapeo?: number
          exportado_en?: string
          id_liquidacion_periodo: number
          id_nomina_periodo?: string | null
          id_previred_exportacion?: number
          metadata?: NonNullable<Json>
          periodo: string
          total_lineas?: number
          total_trabajadores?: number
          usuario_id?: string | null
          usuario_label: string
          version_liquidacion?: number
        }
        Update: {
          canal?: string
          conceptos_sin_codigo?: number
          conceptos_sin_mapeo?: number
          exportado_en?: string
          id_liquidacion_periodo?: number
          id_nomina_periodo?: string | null
          id_previred_exportacion?: number
          metadata?: NonNullable<Json>
          periodo?: string
          total_lineas?: number
          total_trabajadores?: number
          usuario_id?: string | null
          usuario_label?: string
          version_liquidacion?: number
        }
        Relationships: [
          {
            foreignKeyName: "nomina_previred_exportacion_id_liquidacion_periodo_fkey"
            columns: ["id_liquidacion_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_liquidacion_periodo"
            referencedColumns: ["id_liquidacion_periodo"]
          },
          {
            foreignKeyName: "nomina_previred_exportacion_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
        ]
      }
      novedad_remuneracion_periodo: {
        Row: {
          aprobado_por: string | null
          cantidad: number | null
          categoria: string
          codigo_motivo_ausencia: string | null
          creado_por: string | null
          estado: string
          fecha_actualizacion: string
          fecha_aprobacion: string | null
          fecha_creacion: string
          fecha_evento: string | null
          id_concepto: number | null
          id_contrato: number | null
          id_licencia: number | null
          id_novedad_remuneracion_periodo: number
          id_persona: number
          moneda: string
          monto: number | null
          observacion: string | null
          origen: string
          periodo: string
          referencia_externa: string | null
          tipo_movimiento: string
          unidad: string | null
        }
        ComputedFields: never
        Insert: {
          aprobado_por?: string | null
          cantidad?: number | null
          categoria: string
          codigo_motivo_ausencia?: string | null
          creado_por?: string | null
          estado?: string
          fecha_actualizacion?: string
          fecha_aprobacion?: string | null
          fecha_creacion?: string
          fecha_evento?: string | null
          id_concepto?: number | null
          id_contrato?: number | null
          id_licencia?: number | null
          id_novedad_remuneracion_periodo?: number
          id_persona: number
          moneda?: string
          monto?: number | null
          observacion?: string | null
          origen?: string
          periodo: string
          referencia_externa?: string | null
          tipo_movimiento: string
          unidad?: string | null
        }
        Update: {
          aprobado_por?: string | null
          cantidad?: number | null
          categoria?: string
          codigo_motivo_ausencia?: string | null
          creado_por?: string | null
          estado?: string
          fecha_actualizacion?: string
          fecha_aprobacion?: string | null
          fecha_creacion?: string
          fecha_evento?: string | null
          id_concepto?: number | null
          id_contrato?: number | null
          id_licencia?: number | null
          id_novedad_remuneracion_periodo?: number
          id_persona?: number
          moneda?: string
          monto?: number | null
          observacion?: string | null
          origen?: string
          periodo?: string
          referencia_externa?: string | null
          tipo_movimiento?: string
          unidad?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "novedad_remuneracion_periodo_codigo_motivo_ausencia_fkey"
            columns: ["codigo_motivo_ausencia"]
            isOneToOne: false
            referencedRelation: "motivo_ausencia"
            referencedColumns: ["codigo"]
          },
          {
            foreignKeyName: "novedad_remuneracion_periodo_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
          {
            foreignKeyName: "novedad_remuneracion_periodo_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "novedad_remuneracion_periodo_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "novedad_remuneracion_periodo_id_licencia_fkey"
            columns: ["id_licencia"]
            isOneToOne: false
            referencedRelation: "licencia_medica"
            referencedColumns: ["id_licencia"]
          },
          {
            foreignKeyName: "novedad_remuneracion_periodo_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "novedad_remuneracion_periodo_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "novedad_remuneracion_periodo_periodo_fkey"
            columns: ["periodo"]
            isOneToOne: false
            referencedRelation: "periodo_remuneracion"
            referencedColumns: ["codigo"]
          },
        ]
      }
      organismo_administrador_ley_16744: {
        Row: {
          codigo: string
          id_organismo_administrador_ley_16744: number
          nombre: string
          periodo: string | null
          tipo: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo: string
          id_organismo_administrador_ley_16744?: number
          nombre: string
          periodo?: string | null
          tipo: string
          vigente?: boolean
        }
        Update: {
          codigo?: string
          id_organismo_administrador_ley_16744?: number
          nombre?: string
          periodo?: string | null
          tipo?: string
          vigente?: boolean
        }
        Relationships: []
      }
      pago_archivo: {
        Row: {
          id_archivo: number
          id_empresa: number
          id_cuenta_empresa: number
          fecha_pago: string
          glosa: string
          estado: string
          total: number
          cantidad: number
          creado_en: string
          creado_por: string | null
          creado_por_nombre: string | null
          conciliado_en: string | null
          conciliado_por: string | null
          conciliado_por_nombre: string | null
          anulado_en: string | null
          anulado_por: string | null
          anulado_por_nombre: string | null
          descargado_en: string | null
          descargado_por_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          id_archivo?: number
          id_empresa?: number
          id_cuenta_empresa?: number
          fecha_pago?: string
          glosa?: string
          estado?: string
          total?: number
          cantidad?: number
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
          conciliado_en?: string | null
          conciliado_por?: string | null
          conciliado_por_nombre?: string | null
          anulado_en?: string | null
          anulado_por?: string | null
          anulado_por_nombre?: string | null
          descargado_en?: string | null
          descargado_por_nombre?: string | null
        }
        Update: {
          id_archivo?: number
          id_empresa?: number
          id_cuenta_empresa?: number
          fecha_pago?: string
          glosa?: string
          estado?: string
          total?: number
          cantidad?: number
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
          conciliado_en?: string | null
          conciliado_por?: string | null
          conciliado_por_nombre?: string | null
          anulado_en?: string | null
          anulado_por?: string | null
          anulado_por_nombre?: string | null
          descargado_en?: string | null
          descargado_por_nombre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pago_archivo_id_cuenta_empresa_fkey"
            columns: ["id_cuenta_empresa"]
            isOneToOne: false
            referencedRelation: "pago_cuenta_empresa"
            referencedColumns: ["id_cuenta_empresa"]
          },
        ]
      }
      pago_archivo_detalle: {
        Row: {
          id_detalle: number
          id_archivo: number
          id_empresa: number
          origen: string
          id_liquidacion_trabajador: number | null
          id_finiquito: number | null
          id_contrato: number
          id_persona: number
          periodo: string | null
          grupo: string | null
          id_pagadas: number[]
          id_cubiertas: number[]
          concepto: string
          rut: string
          dv: string
          nombre: string
          id_banco: number | null
          banco_nombre: string | null
          banco_codigo: string | null
          tipo_cuenta: string | null
          numero_cuenta: string
          cuenta_final: string
          email: string | null
          monto: number
          resultado: string
          motivo_rechazo: string | null
        }
        ComputedFields: never
        Insert: {
          id_detalle?: number
          id_archivo?: number
          id_empresa?: number
          origen?: string
          id_liquidacion_trabajador?: number | null
          id_finiquito?: number | null
          id_contrato?: number
          id_persona?: number
          periodo?: string | null
          grupo?: string | null
          id_pagadas?: number[]
          id_cubiertas?: number[]
          concepto?: string
          rut?: string
          dv?: string
          nombre?: string
          id_banco?: number | null
          banco_nombre?: string | null
          banco_codigo?: string | null
          tipo_cuenta?: string | null
          numero_cuenta?: string
          cuenta_final?: string
          email?: string | null
          monto?: number
          resultado?: string
          motivo_rechazo?: string | null
        }
        Update: {
          id_detalle?: number
          id_archivo?: number
          id_empresa?: number
          origen?: string
          id_liquidacion_trabajador?: number | null
          id_finiquito?: number | null
          id_contrato?: number
          id_persona?: number
          periodo?: string | null
          grupo?: string | null
          id_pagadas?: number[]
          id_cubiertas?: number[]
          concepto?: string
          rut?: string
          dv?: string
          nombre?: string
          id_banco?: number | null
          banco_nombre?: string | null
          banco_codigo?: string | null
          tipo_cuenta?: string | null
          numero_cuenta?: string
          cuenta_final?: string
          email?: string | null
          monto?: number
          resultado?: string
          motivo_rechazo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pago_archivo_detalle_id_archivo_fkey"
            columns: ["id_archivo"]
            isOneToOne: false
            referencedRelation: "pago_archivo"
            referencedColumns: ["id_archivo"]
          },
        ]
      }
      pago_cuenta_empresa: {
        Row: {
          id_cuenta_empresa: number
          id_empresa: number
          id_banco: number
          id_tipo_cuenta_bancaria: number | null
          numero: string
          cuenta_final: string
          activa: boolean
          creado_en: string
          creado_por: string | null
        }
        ComputedFields: never
        Insert: {
          id_cuenta_empresa?: number
          id_empresa?: number
          id_banco?: number
          id_tipo_cuenta_bancaria?: number | null
          numero?: string
          cuenta_final?: string
          activa?: boolean
          creado_en?: string
          creado_por?: string | null
        }
        Update: {
          id_cuenta_empresa?: number
          id_empresa?: number
          id_banco?: number
          id_tipo_cuenta_bancaria?: number | null
          numero?: string
          cuenta_final?: string
          activa?: boolean
          creado_en?: string
          creado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pago_cuenta_empresa_id_banco_fkey"
            columns: ["id_banco"]
            isOneToOne: false
            referencedRelation: "banco"
            referencedColumns: ["id_banco"]
          },
          {
            foreignKeyName: "pago_cuenta_empresa_id_tipo_cuenta_bancaria_fkey"
            columns: ["id_tipo_cuenta_bancaria"]
            isOneToOne: false
            referencedRelation: "tipo_cuenta_bancaria"
            referencedColumns: ["id_tipo_cuenta_bancaria"]
          },
        ]
      }
      pais: {
        Row: {
          activo: boolean
          codigo_iso2: string
          codigo_iso3: string
          codigo_numerico: string
          fecha_actualizacion: string
          fecha_creacion: string
          id_pais: number
          nombre: string
          nombre_iso: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo_iso2: string
          codigo_iso3: string
          codigo_numerico: string
          fecha_actualizacion?: string
          fecha_creacion?: string
          id_pais?: number
          nombre: string
          nombre_iso: string
        }
        Update: {
          activo?: boolean
          codigo_iso2?: string
          codigo_iso3?: string
          codigo_numerico?: string
          fecha_actualizacion?: string
          fecha_creacion?: string
          id_pais?: number
          nombre?: string
          nombre_iso?: string
        }
        Relationships: []
      }
      parametros_empresa_mes: {
        Row: {
          afc_empleador_casa_particular: number | null
          afc_empleador_indefinido: number | null
          afc_empleador_indefinido_11_anos_mas: number | null
          afc_empleador_plazo: number | null
          afc_trabajador_indefinido: number | null
          aporte_empleador_afp: number | null
          descuentos_base_por_dia: boolean | null
          estado_reconciliacion_oficial: string
          fecha_actualizacion: string | null
          fecha_reconciliacion_oficial: string | null
          gratificacion: boolean | null
          id_ccaf_entidad: number | null
          id_empresa: number
          id_organismo_administrador_ley_16744: number | null
          imm_gratificacion: number | null
          ingreso_minimo_no_remuneracional: number | null
          observacion_reconciliacion: string | null
          origen_reconciliacion: string | null
          periodo: string
          salud_ccaf: number | null
          salud_fonasa_con_ccaf: number | null
          salud_obligatoria: number | null
          sanna: number | null
          seguro_social_expectativa_vida: number | null
          sis: number | null
          sueldo_minimo: number | null
          sueldo_minimo_casa_particular: number | null
          sueldo_minimo_menor18_mayor65: number | null
          sueldo_minimo18_65: number | null
          tope_afp: number | null
          tope_afp_uf: number | null
          tope_afpvoluntario: number | null
          tope_apv_anual: number | null
          tope_apv_anual_uf: number | null
          tope_apv_mensual: number | null
          tope_apv_mensual_uf: number | null
          tope_cesantia: number | null
          tope_cesantia_uf: number | null
          tope_deposito_convenido_anual: number | null
          tope_deposito_convenido_anual_uf: number | null
          tope_ips: number | null
          tope_ips_uf: number | null
          trabajo_menos_pesado_empleador: number | null
          trabajo_menos_pesado_trabajador: number | null
          trabajo_pesado_empleador: number | null
          trabajo_pesado_trabajador: number | null
          uf: number | null
          uta: number | null
          utm: number | null
        }
        ComputedFields: never
        Insert: {
          afc_empleador_casa_particular?: number | null
          afc_empleador_indefinido?: number | null
          afc_empleador_indefinido_11_anos_mas?: number | null
          afc_empleador_plazo?: number | null
          afc_trabajador_indefinido?: number | null
          aporte_empleador_afp?: number | null
          descuentos_base_por_dia?: boolean | null
          estado_reconciliacion_oficial?: string
          fecha_actualizacion?: string | null
          fecha_reconciliacion_oficial?: string | null
          gratificacion?: boolean | null
          id_ccaf_entidad?: number | null
          id_empresa?: number
          id_organismo_administrador_ley_16744?: number | null
          imm_gratificacion?: number | null
          ingreso_minimo_no_remuneracional?: number | null
          observacion_reconciliacion?: string | null
          origen_reconciliacion?: string | null
          periodo: string
          salud_ccaf?: number | null
          salud_fonasa_con_ccaf?: number | null
          salud_obligatoria?: number | null
          sanna?: number | null
          seguro_social_expectativa_vida?: number | null
          sis?: number | null
          sueldo_minimo?: number | null
          sueldo_minimo_casa_particular?: number | null
          sueldo_minimo_menor18_mayor65?: number | null
          sueldo_minimo18_65?: number | null
          tope_afp?: number | null
          tope_afp_uf?: number | null
          tope_afpvoluntario?: number | null
          tope_apv_anual?: number | null
          tope_apv_anual_uf?: number | null
          tope_apv_mensual?: number | null
          tope_apv_mensual_uf?: number | null
          tope_cesantia?: number | null
          tope_cesantia_uf?: number | null
          tope_deposito_convenido_anual?: number | null
          tope_deposito_convenido_anual_uf?: number | null
          tope_ips?: number | null
          tope_ips_uf?: number | null
          trabajo_menos_pesado_empleador?: number | null
          trabajo_menos_pesado_trabajador?: number | null
          trabajo_pesado_empleador?: number | null
          trabajo_pesado_trabajador?: number | null
          uf?: number | null
          uta?: number | null
          utm?: number | null
        }
        Update: {
          afc_empleador_casa_particular?: number | null
          afc_empleador_indefinido?: number | null
          afc_empleador_indefinido_11_anos_mas?: number | null
          afc_empleador_plazo?: number | null
          afc_trabajador_indefinido?: number | null
          aporte_empleador_afp?: number | null
          descuentos_base_por_dia?: boolean | null
          estado_reconciliacion_oficial?: string
          fecha_actualizacion?: string | null
          fecha_reconciliacion_oficial?: string | null
          gratificacion?: boolean | null
          id_ccaf_entidad?: number | null
          id_empresa?: number
          id_organismo_administrador_ley_16744?: number | null
          imm_gratificacion?: number | null
          ingreso_minimo_no_remuneracional?: number | null
          observacion_reconciliacion?: string | null
          origen_reconciliacion?: string | null
          periodo?: string
          salud_ccaf?: number | null
          salud_fonasa_con_ccaf?: number | null
          salud_obligatoria?: number | null
          sanna?: number | null
          seguro_social_expectativa_vida?: number | null
          sis?: number | null
          sueldo_minimo?: number | null
          sueldo_minimo_casa_particular?: number | null
          sueldo_minimo_menor18_mayor65?: number | null
          sueldo_minimo18_65?: number | null
          tope_afp?: number | null
          tope_afp_uf?: number | null
          tope_afpvoluntario?: number | null
          tope_apv_anual?: number | null
          tope_apv_anual_uf?: number | null
          tope_apv_mensual?: number | null
          tope_apv_mensual_uf?: number | null
          tope_cesantia?: number | null
          tope_cesantia_uf?: number | null
          tope_deposito_convenido_anual?: number | null
          tope_deposito_convenido_anual_uf?: number | null
          tope_ips?: number | null
          tope_ips_uf?: number | null
          trabajo_menos_pesado_empleador?: number | null
          trabajo_menos_pesado_trabajador?: number | null
          trabajo_pesado_empleador?: number | null
          trabajo_pesado_trabajador?: number | null
          uf?: number | null
          uta?: number | null
          utm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "parametros_empresa_mes_id_ccaf_entidad_fkey"
            columns: ["id_ccaf_entidad"]
            isOneToOne: false
            referencedRelation: "ccaf_entidad"
            referencedColumns: ["id_ccaf_entidad"]
          },
          {
            foreignKeyName: "parametros_empresa_mes_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "parametros_empresa_mes_id_organismo_administrador_le_fkey"
            columns: ["id_organismo_administrador_ley_16744"]
            isOneToOne: false
            referencedRelation: "organismo_administrador_ley_16744"
            referencedColumns: ["id_organismo_administrador_ley_16744"]
          },
        ]
      }
      parametros_generales: {
        Row: {
          afc_empleador_indefinido: number | null
          afc_empleador_plazo: number | null
          afc_trabajador_indefinido: number | null
          dsctosbpordia: boolean | null
          fecha_actualizacion: string | null
          gratificacion: boolean | null
          imm_gratificacion: number | null
          ingreso_minimo_no_remuneracional: number | null
          periodo: string
          salud_ccaf: number | null
          salud_fonasa_con_ccaf: number | null
          salud_obligatoria: number | null
          sanna: number | null
          sis: number | null
          sueldo_minimo: number | null
          sueldo_minimo_casa_particular: number | null
          sueldo_minimo_menor18_mayor65: number | null
          sueldo_minimo18_65: number | null
          tope_afp: number | null
          tope_afp_uf: number | null
          tope_afpvoluntario: number | null
          tope_apv_anual: number | null
          tope_apv_anual_uf: number | null
          tope_apv_mensual: number | null
          tope_apv_mensual_uf: number | null
          tope_cesantia: number | null
          tope_cesantia_uf: number | null
          tope_deposito_convenido_anual: number | null
          tope_deposito_convenido_anual_uf: number | null
          tope_ips: number | null
          tope_ips_uf: number | null
          uf: number | null
          uta: number | null
          utm: number | null
        }
        ComputedFields: never
        Insert: {
          afc_empleador_indefinido?: number | null
          afc_empleador_plazo?: number | null
          afc_trabajador_indefinido?: number | null
          dsctosbpordia?: boolean | null
          fecha_actualizacion?: string | null
          gratificacion?: boolean | null
          imm_gratificacion?: number | null
          ingreso_minimo_no_remuneracional?: number | null
          periodo: string
          salud_ccaf?: number | null
          salud_fonasa_con_ccaf?: number | null
          salud_obligatoria?: number | null
          sanna?: number | null
          sis?: number | null
          sueldo_minimo?: number | null
          sueldo_minimo_casa_particular?: number | null
          sueldo_minimo_menor18_mayor65?: number | null
          sueldo_minimo18_65?: number | null
          tope_afp?: number | null
          tope_afp_uf?: number | null
          tope_afpvoluntario?: number | null
          tope_apv_anual?: number | null
          tope_apv_anual_uf?: number | null
          tope_apv_mensual?: number | null
          tope_apv_mensual_uf?: number | null
          tope_cesantia?: number | null
          tope_cesantia_uf?: number | null
          tope_deposito_convenido_anual?: number | null
          tope_deposito_convenido_anual_uf?: number | null
          tope_ips?: number | null
          tope_ips_uf?: number | null
          uf?: number | null
          uta?: number | null
          utm?: number | null
        }
        Update: {
          afc_empleador_indefinido?: number | null
          afc_empleador_plazo?: number | null
          afc_trabajador_indefinido?: number | null
          dsctosbpordia?: boolean | null
          fecha_actualizacion?: string | null
          gratificacion?: boolean | null
          imm_gratificacion?: number | null
          ingreso_minimo_no_remuneracional?: number | null
          periodo?: string
          salud_ccaf?: number | null
          salud_fonasa_con_ccaf?: number | null
          salud_obligatoria?: number | null
          sanna?: number | null
          sis?: number | null
          sueldo_minimo?: number | null
          sueldo_minimo_casa_particular?: number | null
          sueldo_minimo_menor18_mayor65?: number | null
          sueldo_minimo18_65?: number | null
          tope_afp?: number | null
          tope_afp_uf?: number | null
          tope_afpvoluntario?: number | null
          tope_apv_anual?: number | null
          tope_apv_anual_uf?: number | null
          tope_apv_mensual?: number | null
          tope_apv_mensual_uf?: number | null
          tope_cesantia?: number | null
          tope_cesantia_uf?: number | null
          tope_deposito_convenido_anual?: number | null
          tope_deposito_convenido_anual_uf?: number | null
          tope_ips?: number | null
          tope_ips_uf?: number | null
          uf?: number | null
          uta?: number | null
          utm?: number | null
        }
        Relationships: []
      }
      parametros_generales_cliente: {
        Row: {
          afc_empleador_casa_particular: number | null
          afc_empleador_indefinido: number | null
          afc_empleador_indefinido_11_anos_mas: number | null
          afc_empleador_plazo: number | null
          afc_trabajador_indefinido: number | null
          aporte_empleador_afp: number | null
          descuentos_base_por_dia: boolean | null
          estado_reconciliacion_oficial: string
          fecha_actualizacion: string | null
          fecha_reconciliacion_oficial: string | null
          gratificacion: boolean | null
          id_ccaf_entidad: number | null
          id_organismo_administrador_ley_16744: number | null
          imm_gratificacion: number | null
          ingreso_minimo_no_remuneracional: number | null
          observacion_reconciliacion: string | null
          origen_reconciliacion: string | null
          periodo: string
          salud_ccaf: number | null
          salud_fonasa_con_ccaf: number | null
          salud_obligatoria: number | null
          sanna: number | null
          seguro_social_expectativa_vida: number | null
          sis: number | null
          sueldo_minimo: number | null
          sueldo_minimo_casa_particular: number | null
          sueldo_minimo_menor18_mayor65: number | null
          sueldo_minimo18_65: number | null
          tope_afp: number | null
          tope_afp_uf: number | null
          tope_afpvoluntario: number | null
          tope_apv_anual: number | null
          tope_apv_anual_uf: number | null
          tope_apv_mensual: number | null
          tope_apv_mensual_uf: number | null
          tope_cesantia: number | null
          tope_cesantia_uf: number | null
          tope_deposito_convenido_anual: number | null
          tope_deposito_convenido_anual_uf: number | null
          tope_ips: number | null
          tope_ips_uf: number | null
          trabajo_menos_pesado_empleador: number | null
          trabajo_menos_pesado_trabajador: number | null
          trabajo_pesado_empleador: number | null
          trabajo_pesado_trabajador: number | null
          uf: number | null
          uta: number | null
          utm: number | null
        }
        ComputedFields: never
        Insert: {
          afc_empleador_casa_particular?: number | null
          afc_empleador_indefinido?: number | null
          afc_empleador_indefinido_11_anos_mas?: number | null
          afc_empleador_plazo?: number | null
          afc_trabajador_indefinido?: number | null
          aporte_empleador_afp?: number | null
          descuentos_base_por_dia?: boolean | null
          estado_reconciliacion_oficial?: string
          fecha_actualizacion?: string | null
          fecha_reconciliacion_oficial?: string | null
          gratificacion?: boolean | null
          id_ccaf_entidad?: number | null
          id_organismo_administrador_ley_16744?: number | null
          imm_gratificacion?: number | null
          ingreso_minimo_no_remuneracional?: number | null
          observacion_reconciliacion?: string | null
          origen_reconciliacion?: string | null
          periodo: string
          salud_ccaf?: number | null
          salud_fonasa_con_ccaf?: number | null
          salud_obligatoria?: number | null
          sanna?: number | null
          seguro_social_expectativa_vida?: number | null
          sis?: number | null
          sueldo_minimo?: number | null
          sueldo_minimo_casa_particular?: number | null
          sueldo_minimo_menor18_mayor65?: number | null
          sueldo_minimo18_65?: number | null
          tope_afp?: number | null
          tope_afp_uf?: number | null
          tope_afpvoluntario?: number | null
          tope_apv_anual?: number | null
          tope_apv_anual_uf?: number | null
          tope_apv_mensual?: number | null
          tope_apv_mensual_uf?: number | null
          tope_cesantia?: number | null
          tope_cesantia_uf?: number | null
          tope_deposito_convenido_anual?: number | null
          tope_deposito_convenido_anual_uf?: number | null
          tope_ips?: number | null
          tope_ips_uf?: number | null
          trabajo_menos_pesado_empleador?: number | null
          trabajo_menos_pesado_trabajador?: number | null
          trabajo_pesado_empleador?: number | null
          trabajo_pesado_trabajador?: number | null
          uf?: number | null
          uta?: number | null
          utm?: number | null
        }
        Update: {
          afc_empleador_casa_particular?: number | null
          afc_empleador_indefinido?: number | null
          afc_empleador_indefinido_11_anos_mas?: number | null
          afc_empleador_plazo?: number | null
          afc_trabajador_indefinido?: number | null
          aporte_empleador_afp?: number | null
          descuentos_base_por_dia?: boolean | null
          estado_reconciliacion_oficial?: string
          fecha_actualizacion?: string | null
          fecha_reconciliacion_oficial?: string | null
          gratificacion?: boolean | null
          id_ccaf_entidad?: number | null
          id_organismo_administrador_ley_16744?: number | null
          imm_gratificacion?: number | null
          ingreso_minimo_no_remuneracional?: number | null
          observacion_reconciliacion?: string | null
          origen_reconciliacion?: string | null
          periodo?: string
          salud_ccaf?: number | null
          salud_fonasa_con_ccaf?: number | null
          salud_obligatoria?: number | null
          sanna?: number | null
          seguro_social_expectativa_vida?: number | null
          sis?: number | null
          sueldo_minimo?: number | null
          sueldo_minimo_casa_particular?: number | null
          sueldo_minimo_menor18_mayor65?: number | null
          sueldo_minimo18_65?: number | null
          tope_afp?: number | null
          tope_afp_uf?: number | null
          tope_afpvoluntario?: number | null
          tope_apv_anual?: number | null
          tope_apv_anual_uf?: number | null
          tope_apv_mensual?: number | null
          tope_apv_mensual_uf?: number | null
          tope_cesantia?: number | null
          tope_cesantia_uf?: number | null
          tope_deposito_convenido_anual?: number | null
          tope_deposito_convenido_anual_uf?: number | null
          tope_ips?: number | null
          tope_ips_uf?: number | null
          trabajo_menos_pesado_empleador?: number | null
          trabajo_menos_pesado_trabajador?: number | null
          trabajo_pesado_empleador?: number | null
          trabajo_pesado_trabajador?: number | null
          uf?: number | null
          uta?: number | null
          utm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "parametros_generales_cliente_id_ccaf_entidad_fkey"
            columns: ["id_ccaf_entidad"]
            isOneToOne: false
            referencedRelation: "ccaf_entidad"
            referencedColumns: ["id_ccaf_entidad"]
          },
          {
            foreignKeyName: "parametros_generales_cliente_id_organismo_administrador_le_fkey"
            columns: ["id_organismo_administrador_ley_16744"]
            isOneToOne: false
            referencedRelation: "organismo_administrador_ley_16744"
            referencedColumns: ["id_organismo_administrador_ley_16744"]
          },
        ]
      }
      parametros_legales: {
        Row: {
          id_parametro: number
          nombre: string
          periodo: string | null
          valor_decimal: number | null
          valor_entero: number | null
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          id_parametro?: number
          nombre: string
          periodo?: string | null
          valor_decimal?: number | null
          valor_entero?: number | null
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          id_parametro?: number
          nombre?: string
          periodo?: string | null
          valor_decimal?: number | null
          valor_entero?: number | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: []
      }
      perfil_acceso: {
        Row: {
          activo: boolean
          descripcion: string | null
          fecha_creacion: string
          id_empresa: number
          id_perfil: number
          nombre: string
          permisos: NonNullable<Json>
          rol_base: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          descripcion?: string | null
          fecha_creacion?: string
          id_empresa: number
          id_perfil?: number
          nombre: string
          permisos?: NonNullable<Json>
          rol_base: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          descripcion?: string | null
          fecha_creacion?: string
          id_empresa?: number
          id_perfil?: number
          nombre?: string
          permisos?: NonNullable<Json>
          rol_base?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "perfil_acceso_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
        ]
      }
      periodo_remuneracion: {
        Row: {
          anio: number
          codigo: string
          estado: string
          fecha_creacion: string
          fecha_fin: string
          fecha_inicio: string
          id_periodo: number
          mes: number
        }
        ComputedFields: never
        Insert: {
          anio: number
          codigo: string
          estado?: string
          fecha_creacion?: string
          fecha_fin: string
          fecha_inicio: string
          id_periodo?: number
          mes: number
        }
        Update: {
          anio?: number
          codigo?: string
          estado?: string
          fecha_creacion?: string
          fecha_fin?: string
          fecha_inicio?: string
          id_periodo?: number
          mes?: number
        }
        Relationships: []
      }
      persona: {
        Row: {
          apellido_materno: string | null
          apellido_paterno: string
          apto_para_remuneraciones: boolean
          cargas: number | null
          cargas_invalidas: number
          cargas_maternales: number
          casa: string | null
          departamento_direccion: string | null
          direccion: string | null
          dv: string
          email: string | null
          estado: Database["public"]["Enums"]["tipo_estado_persona_enum"]
          estado_civil:
            | Database["public"]["Enums"]["tipo_estado_civil_enum"]
            | null
          estado_ficha: Database["public"]["Enums"]["tipo_estado_ficha_enum"]
          fax: string | null
          fecha_activacion: string | null
          fecha_actualizacion: string
          fecha_creacion: string
          fecha_nacimiento: string
          id_comuna: number | null
          id_empresa_registro: number | null
          id_pais: number | null
          id_persona: number
          id_tramo_carga: number | null
          id_usuario_activacion: number | null
          nombres: string
          numero_direccion: string | null
          observaciones_direccion: string | null
          pasaporte: string | null
          paso_alta_avanzada: number | null
          poblacion: string | null
          rut: string
          sexo: string | null
          telefono: string | null
          tramo_carga_manual: boolean
          villa: string | null
        }
        ComputedFields: never
        Insert: {
          apellido_materno?: string | null
          apellido_paterno: string
          apto_para_remuneraciones?: boolean
          cargas?: number | null
          cargas_invalidas?: number
          cargas_maternales?: number
          casa?: string | null
          departamento_direccion?: string | null
          direccion?: string | null
          dv: string
          email?: string | null
          estado?: Database["public"]["Enums"]["tipo_estado_persona_enum"]
          estado_civil?:
            | Database["public"]["Enums"]["tipo_estado_civil_enum"]
            | null
          estado_ficha?: Database["public"]["Enums"]["tipo_estado_ficha_enum"]
          fax?: string | null
          fecha_activacion?: string | null
          fecha_actualizacion?: string
          fecha_creacion?: string
          fecha_nacimiento: string
          id_comuna?: number | null
          id_empresa_registro?: number | null
          id_pais?: number | null
          id_persona?: number
          id_tramo_carga?: number | null
          id_usuario_activacion?: number | null
          nombres: string
          numero_direccion?: string | null
          observaciones_direccion?: string | null
          pasaporte?: string | null
          paso_alta_avanzada?: number | null
          poblacion?: string | null
          rut: string
          sexo?: string | null
          telefono?: string | null
          tramo_carga_manual?: boolean
          villa?: string | null
        }
        Update: {
          apellido_materno?: string | null
          apellido_paterno?: string
          apto_para_remuneraciones?: boolean
          cargas?: number | null
          cargas_invalidas?: number
          cargas_maternales?: number
          casa?: string | null
          departamento_direccion?: string | null
          direccion?: string | null
          dv?: string
          email?: string | null
          estado?: Database["public"]["Enums"]["tipo_estado_persona_enum"]
          estado_civil?:
            | Database["public"]["Enums"]["tipo_estado_civil_enum"]
            | null
          estado_ficha?: Database["public"]["Enums"]["tipo_estado_ficha_enum"]
          fax?: string | null
          fecha_activacion?: string | null
          fecha_actualizacion?: string
          fecha_creacion?: string
          fecha_nacimiento?: string
          id_comuna?: number | null
          id_empresa_registro?: number | null
          id_pais?: number | null
          id_persona?: number
          id_tramo_carga?: number | null
          id_usuario_activacion?: number | null
          nombres?: string
          numero_direccion?: string | null
          observaciones_direccion?: string | null
          pasaporte?: string | null
          paso_alta_avanzada?: number | null
          poblacion?: string | null
          rut?: string
          sexo?: string | null
          telefono?: string | null
          tramo_carga_manual?: boolean
          villa?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "persona_id_comuna_fkey"
            columns: ["id_comuna"]
            isOneToOne: false
            referencedRelation: "comuna"
            referencedColumns: ["id_comuna"]
          },
          {
            foreignKeyName: "persona_id_empresa_registro_fkey"
            columns: ["id_empresa_registro"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "persona_id_pais_fkey"
            columns: ["id_pais"]
            isOneToOne: false
            referencedRelation: "pais"
            referencedColumns: ["id_pais"]
          },
          {
            foreignKeyName: "persona_id_tramo_carga_fkey"
            columns: ["id_tramo_carga"]
            isOneToOne: false
            referencedRelation: "tramo_carga"
            referencedColumns: ["id_tramo"]
          },
        ]
      }
      persona_condicion_trabajador: {
        Row: {
          activa: boolean
          created_at: string
          id_contrato: number | null
          id_persona: number
          id_persona_condicion_trabajador: number
          id_tipo_condicion_trabajador: number
          observacion: string | null
          respaldo_registrado: boolean
          updated_at: string | null
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          created_at?: string
          id_contrato?: number | null
          id_persona: number
          id_persona_condicion_trabajador?: number
          id_tipo_condicion_trabajador: number
          observacion?: string | null
          respaldo_registrado?: boolean
          updated_at?: string | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Update: {
          activa?: boolean
          created_at?: string
          id_contrato?: number | null
          id_persona?: number
          id_persona_condicion_trabajador?: number
          id_tipo_condicion_trabajador?: number
          observacion?: string | null
          respaldo_registrado?: boolean
          updated_at?: string | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "persona_condicion_trabajador_id_tipo_condicion_trabajador_fkey"
            columns: ["id_tipo_condicion_trabajador"]
            isOneToOne: false
            referencedRelation: "tipo_condicion_trabajador"
            referencedColumns: ["id_tipo_condicion_trabajador"]
          },
        ]
      }
      persona_tramo_carga: {
        Row: {
          id_persona: number
          id_persona_tramo_carga: number
          id_tramo: number
          observacion: string | null
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          id_persona: number
          id_persona_tramo_carga?: number
          id_tramo: number
          observacion?: string | null
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          id_persona?: number
          id_persona_tramo_carga?: number
          id_tramo?: number
          observacion?: string | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "persona_tramo_carga_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "persona_tramo_carga_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "persona_tramo_carga_id_tramo_fkey"
            columns: ["id_tramo"]
            isOneToOne: false
            referencedRelation: "tramo_carga"
            referencedColumns: ["id_tramo"]
          },
        ]
      }
      prestamo: {
        Row: {
          caja: string | null
          cuotas_pagadas: number | null
          cuotas_total: number | null
          descripcion: string | null
          estado: string | null
          fecha_otorgamiento: string | null
          id_persona: number
          id_prestamo: number
          monto_total: number | null
          saldo_pendiente: number | null
          valor_cuota: number | null
        }
        ComputedFields: never
        Insert: {
          caja?: string | null
          cuotas_pagadas?: number | null
          cuotas_total?: number | null
          descripcion?: string | null
          estado?: string | null
          fecha_otorgamiento?: string | null
          id_persona: number
          id_prestamo?: number
          monto_total?: number | null
          saldo_pendiente?: number | null
          valor_cuota?: number | null
        }
        Update: {
          caja?: string | null
          cuotas_pagadas?: number | null
          cuotas_total?: number | null
          descripcion?: string | null
          estado?: string | null
          fecha_otorgamiento?: string | null
          id_persona?: number
          id_prestamo?: number
          monto_total?: number | null
          saldo_pendiente?: number | null
          valor_cuota?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "prestamo_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "persona"
            referencedColumns: ["id_persona"]
          },
          {
            foreignKeyName: "prestamo_id_persona_fkey"
            columns: ["id_persona"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_persona"]
          },
        ]
      }
      prevision: {
        Row: {
          id_afp: number | null
          id_contrato: number
          id_entidad_previsional_ips: number | null
          id_ex_caja_previsional: number | null
          id_prevision: number
          id_regimen_ex_caja: number | null
          id_regimen_previsional: number | null
          monto_ips: number | null
          nombre_entidad_ips: string | null
          nombre_ex_caja: string | null
          observacion_prevision: string | null
          regimen_ex_caja: string | null
          tasa_ex_caja: number | null
          tipo_prevision: Database["public"]["Enums"]["tipo_prevision_enum"]
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          id_afp?: number | null
          id_contrato: number
          id_entidad_previsional_ips?: number | null
          id_ex_caja_previsional?: number | null
          id_prevision?: number
          id_regimen_ex_caja?: number | null
          id_regimen_previsional?: number | null
          monto_ips?: number | null
          nombre_entidad_ips?: string | null
          nombre_ex_caja?: string | null
          observacion_prevision?: string | null
          regimen_ex_caja?: string | null
          tasa_ex_caja?: number | null
          tipo_prevision: Database["public"]["Enums"]["tipo_prevision_enum"]
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          id_afp?: number | null
          id_contrato?: number
          id_entidad_previsional_ips?: number | null
          id_ex_caja_previsional?: number | null
          id_prevision?: number
          id_regimen_ex_caja?: number | null
          id_regimen_previsional?: number | null
          monto_ips?: number | null
          nombre_entidad_ips?: string | null
          nombre_ex_caja?: string | null
          observacion_prevision?: string | null
          regimen_ex_caja?: string | null
          tasa_ex_caja?: number | null
          tipo_prevision?: Database["public"]["Enums"]["tipo_prevision_enum"]
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "prevision_id_afp_fkey"
            columns: ["id_afp"]
            isOneToOne: false
            referencedRelation: "afp"
            referencedColumns: ["id_afp"]
          },
          {
            foreignKeyName: "prevision_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "prevision_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "prevision_id_entidad_previsional_ips_fkey"
            columns: ["id_entidad_previsional_ips"]
            isOneToOne: false
            referencedRelation: "entidad_previsional_ips"
            referencedColumns: ["id_entidad_previsional_ips"]
          },
          {
            foreignKeyName: "prevision_id_ex_caja_previsional_fkey"
            columns: ["id_ex_caja_previsional"]
            isOneToOne: false
            referencedRelation: "ex_caja_previsional"
            referencedColumns: ["id_ex_caja_previsional"]
          },
          {
            foreignKeyName: "prevision_id_regimen_ex_caja_fkey"
            columns: ["id_regimen_ex_caja"]
            isOneToOne: false
            referencedRelation: "regimen_ex_caja"
            referencedColumns: ["id_regimen_ex_caja"]
          },
          {
            foreignKeyName: "prevision_id_regimen_previsional_fkey"
            columns: ["id_regimen_previsional"]
            isOneToOne: false
            referencedRelation: "regimen_previsional"
            referencedColumns: ["id_regimen"]
          },
        ]
      }
      provincia: {
        Row: {
          activo: boolean
          fecha_creacion: string
          id_provincia: number
          id_region: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          fecha_creacion?: string
          id_provincia: number
          id_region: number
          nombre: string
        }
        Update: {
          activo?: boolean
          fecha_creacion?: string
          id_provincia?: number
          id_region?: number
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "provincia_id_region_fkey"
            columns: ["id_region"]
            isOneToOne: false
            referencedRelation: "region"
            referencedColumns: ["id_region"]
          },
          {
            foreignKeyName: "provincia_id_region_fkey"
            columns: ["id_region"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_region"]
          },
        ]
      }
      recordatorio: {
        Row: {
          id_recordatorio: number
          id_empresa: number
          titulo: string
          fecha: string
          detalle: string | null
          listo_en: string | null
          listo_por_nombre: string | null
          creado_en: string
          creado_por: string | null
          creado_por_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          id_recordatorio?: number
          id_empresa: number
          titulo: string
          fecha: string
          detalle?: string | null
          listo_en?: string | null
          listo_por_nombre?: string | null
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Update: {
          id_recordatorio?: number
          id_empresa?: number
          titulo?: string
          fecha?: string
          detalle?: string | null
          listo_en?: string | null
          listo_por_nombre?: string | null
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
        }
        Relationships: []
      }
      reforma_previsional_parametro: {
        Row: {
          aporte_empleador_total: number
          codigo: string | null
          cotizacion_rentabilidad_protegida: number
          cuenta_capitalizacion_individual: number
          fapp_seguro_social: number
          fuente: string | null
          id_reforma_previsional_parametro: number
          ley_referencia: string | null
          observacion: string | null
          periodo: string | null
          seguro_social_sis_cev: number
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          aporte_empleador_total: number
          codigo?: string | null
          cotizacion_rentabilidad_protegida?: number
          cuenta_capitalizacion_individual: number
          fapp_seguro_social: number
          fuente?: string | null
          id_reforma_previsional_parametro?: number
          ley_referencia?: string | null
          observacion?: string | null
          periodo?: string | null
          seguro_social_sis_cev?: number
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          aporte_empleador_total?: number
          codigo?: string | null
          cotizacion_rentabilidad_protegida?: number
          cuenta_capitalizacion_individual?: number
          fapp_seguro_social?: number
          fuente?: string | null
          id_reforma_previsional_parametro?: number
          ley_referencia?: string | null
          observacion?: string | null
          periodo?: string | null
          seguro_social_sis_cev?: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: []
      }
      regimen_ex_caja: {
        Row: {
          codigo_base: string | null
          codigo_previred: string | null
          codigo_subcaja: string | null
          glosa_previred: string | null
          id_ex_caja_previsional: number
          id_regimen_ex_caja: number
          nombre: string
          tasa_cotizacion_referencia: number | null
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo_base?: string | null
          codigo_previred?: string | null
          codigo_subcaja?: string | null
          glosa_previred?: string | null
          id_ex_caja_previsional: number
          id_regimen_ex_caja?: number
          nombre: string
          tasa_cotizacion_referencia?: number | null
          vigente?: boolean
        }
        Update: {
          codigo_base?: string | null
          codigo_previred?: string | null
          codigo_subcaja?: string | null
          glosa_previred?: string | null
          id_ex_caja_previsional?: number
          id_regimen_ex_caja?: number
          nombre?: string
          tasa_cotizacion_referencia?: number | null
          vigente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "regimen_ex_caja_id_ex_caja_previsional_fkey"
            columns: ["id_ex_caja_previsional"]
            isOneToOne: false
            referencedRelation: "ex_caja_previsional"
            referencedColumns: ["id_ex_caja_previsional"]
          },
        ]
      }
      regimen_previsional: {
        Row: {
          id_regimen: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          id_regimen?: number
          nombre: string
        }
        Update: {
          id_regimen?: number
          nombre?: string
        }
        Relationships: []
      }
      region: {
        Row: {
          activo: boolean
          fecha_creacion: string
          id_region: number
          nombre: string
          ordinal: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          fecha_creacion?: string
          id_region: number
          nombre: string
          ordinal: string
        }
        Update: {
          activo?: boolean
          fecha_creacion?: string
          id_region?: number
          nombre?: string
          ordinal?: string
        }
        Relationships: []
      }
      regla_concepto_calculo: {
        Row: {
          activo: boolean
          base_calculo: string | null
          calculo_automatico: boolean
          codigo_regla: string
          formula_sql: string | null
          id_concepto: number
          id_regla_concepto_calculo: number
          orden_calculo: number
          usa_tabla_impuesto: boolean
          usa_tope_imponible: boolean
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          base_calculo?: string | null
          calculo_automatico?: boolean
          codigo_regla: string
          formula_sql?: string | null
          id_concepto: number
          id_regla_concepto_calculo?: number
          orden_calculo?: number
          usa_tabla_impuesto?: boolean
          usa_tope_imponible?: boolean
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Update: {
          activo?: boolean
          base_calculo?: string | null
          calculo_automatico?: boolean
          codigo_regla?: string
          formula_sql?: string | null
          id_concepto?: number
          id_regla_concepto_calculo?: number
          orden_calculo?: number
          usa_tabla_impuesto?: boolean
          usa_tope_imponible?: boolean
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "regla_concepto_calculo_id_concepto_fkey"
            columns: ["id_concepto"]
            isOneToOne: false
            referencedRelation: "concepto"
            referencedColumns: ["id_concepto"]
          },
        ]
      }
      remuneracion: {
        Row: {
          dias_semanales: number
          distribucion_jornada: string | null
          gratificacion_proporcional: boolean
          horas_semanales: number
          id_contrato: number
          id_moneda: number | null
          id_remuneracion: number
          semana_corrida_activa: boolean
          sueldo_base: number
          sueldo_variable: boolean
          tiempo_colacion_minutos: number | null
          tipo_gratificacion: Database["public"]["Enums"]["tipo_gratificacion_enum"]
          vigencia_fin: string | null
          vigencia_inicio: string
          zona_extrema_activa: boolean
        }
        ComputedFields: never
        Insert: {
          dias_semanales?: number
          distribucion_jornada?: string | null
          gratificacion_proporcional?: boolean
          horas_semanales?: number
          id_contrato: number
          id_moneda?: number | null
          id_remuneracion?: number
          semana_corrida_activa?: boolean
          sueldo_base: number
          sueldo_variable?: boolean
          tiempo_colacion_minutos?: number | null
          tipo_gratificacion?: Database["public"]["Enums"]["tipo_gratificacion_enum"]
          vigencia_fin?: string | null
          vigencia_inicio: string
          zona_extrema_activa?: boolean
        }
        Update: {
          dias_semanales?: number
          distribucion_jornada?: string | null
          gratificacion_proporcional?: boolean
          horas_semanales?: number
          id_contrato?: number
          id_moneda?: number | null
          id_remuneracion?: number
          semana_corrida_activa?: boolean
          sueldo_base?: number
          sueldo_variable?: boolean
          tiempo_colacion_minutos?: number | null
          tipo_gratificacion?: Database["public"]["Enums"]["tipo_gratificacion_enum"]
          vigencia_fin?: string | null
          vigencia_inicio?: string
          zona_extrema_activa?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "remuneracion_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "remuneracion_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "remuneracion_id_moneda_fkey"
            columns: ["id_moneda"]
            isOneToOne: false
            referencedRelation: "moneda"
            referencedColumns: ["id_moneda"]
          },
        ]
      }
      salud: {
        Row: {
          codigo: string | null
          id_salud: number
          nombre: string
          periodo: string | null
          porcentaje_cotizacion: number | null
          tipo: Database["public"]["Enums"]["tipo_salud_enum"] | null
          vigencia_fin: string | null
          vigencia_inicio: string | null
          vigente: boolean | null
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          id_salud?: number
          nombre: string
          periodo?: string | null
          porcentaje_cotizacion?: number | null
          tipo?: Database["public"]["Enums"]["tipo_salud_enum"] | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
          vigente?: boolean | null
        }
        Update: {
          codigo?: string | null
          id_salud?: number
          nombre?: string
          periodo?: string | null
          porcentaje_cotizacion?: number | null
          tipo?: Database["public"]["Enums"]["tipo_salud_enum"] | null
          vigencia_fin?: string | null
          vigencia_inicio?: string | null
          vigente?: boolean | null
        }
        Relationships: []
      }
      salud_plan: {
        Row: {
          adicional_ges_referencia: number
          codigo: string | null
          id_moneda: number | null
          id_salud: number
          id_salud_plan: number
          nombre: string
          porcentaje_legal: number | null
          valor_referencia: number
          vigencia_fin: string | null
          vigencia_inicio: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          adicional_ges_referencia?: number
          codigo?: string | null
          id_moneda?: number | null
          id_salud: number
          id_salud_plan?: number
          nombre: string
          porcentaje_legal?: number | null
          valor_referencia?: number
          vigencia_fin?: string | null
          vigencia_inicio: string
          vigente?: boolean
        }
        Update: {
          adicional_ges_referencia?: number
          codigo?: string | null
          id_moneda?: number | null
          id_salud?: number
          id_salud_plan?: number
          nombre?: string
          porcentaje_legal?: number | null
          valor_referencia?: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "salud_plan_id_salud_fkey"
            columns: ["id_salud"]
            isOneToOne: false
            referencedRelation: "salud"
            referencedColumns: ["id_salud"]
          },
        ]
      }
      salud_trabajador: {
        Row: {
          adicional_auge_ges: number
          codigo_plan_externo: string | null
          id_contrato: number
          id_moneda_plan: number | null
          id_salud: number
          id_salud_plan: number | null
          id_salud_trabajador: number
          observaciones_salud: string | null
          plan_salud: string | null
          usar_plan_parametrizado: boolean
          valor_plan: number
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          adicional_auge_ges?: number
          codigo_plan_externo?: string | null
          id_contrato: number
          id_moneda_plan?: number | null
          id_salud: number
          id_salud_plan?: number | null
          id_salud_trabajador?: number
          observaciones_salud?: string | null
          plan_salud?: string | null
          usar_plan_parametrizado?: boolean
          valor_plan?: number
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          adicional_auge_ges?: number
          codigo_plan_externo?: string | null
          id_contrato?: number
          id_moneda_plan?: number | null
          id_salud?: number
          id_salud_plan?: number | null
          id_salud_trabajador?: number
          observaciones_salud?: string | null
          plan_salud?: string | null
          usar_plan_parametrizado?: boolean
          valor_plan?: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "salud_trabajador_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "salud_trabajador_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "salud_trabajador_id_moneda_plan_fkey"
            columns: ["id_moneda_plan"]
            isOneToOne: false
            referencedRelation: "moneda"
            referencedColumns: ["id_moneda"]
          },
          {
            foreignKeyName: "salud_trabajador_id_salud_fkey"
            columns: ["id_salud"]
            isOneToOne: false
            referencedRelation: "salud"
            referencedColumns: ["id_salud"]
          },
          {
            foreignKeyName: "salud_trabajador_id_salud_plan_fkey"
            columns: ["id_salud_plan"]
            isOneToOne: false
            referencedRelation: "salud_plan"
            referencedColumns: ["id_salud_plan"]
          },
        ]
      }
      segmento_nomina: {
        Row: {
          created_at: string
          estado: string
          id: string
          id_empresa: number
          id_nomina_periodo: string
          nombre: string
          ordinal: number
          tipo: string | null
          total_advertencias: number
          total_incidencias_criticas: number
          total_trabajadores: number
          trabajador_ids: number[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado?: string
          id?: string
          id_empresa: number
          id_nomina_periodo: string
          nombre: string
          ordinal?: number
          tipo?: string | null
          total_advertencias?: number
          total_incidencias_criticas?: number
          total_trabajadores?: number
          trabajador_ids?: number[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          estado?: string
          id?: string
          id_empresa?: number
          id_nomina_periodo?: string
          nombre?: string
          ordinal?: number
          tipo?: string | null
          total_advertencias?: number
          total_incidencias_criticas?: number
          total_trabajadores?: number
          trabajador_ids?: number[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "segmento_nomina_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "segmento_nomina_id_nomina_periodo_fkey"
            columns: ["id_nomina_periodo"]
            isOneToOne: false
            referencedRelation: "nomina_periodo"
            referencedColumns: ["id"]
          },
        ]
      }
      semana_corrida: {
        Row: {
          activa: boolean
          dias_laborables: number[]
          id_contrato: number
          id_semana_corrida: number
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          dias_laborables: number[]
          id_contrato: number
          id_semana_corrida?: number
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          activa?: boolean
          dias_laborables?: number[]
          id_contrato?: number
          id_semana_corrida?: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "semana_corrida_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "semana_corrida_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      sucursal: {
        Row: {
          codigo: string
          direccion: string | null
          id_empresa: number
          id_sucursal: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          direccion?: string | null
          id_empresa: number
          id_sucursal?: number
          nombre: string
        }
        Update: {
          codigo?: string
          direccion?: string | null
          id_empresa?: number
          id_sucursal?: number
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "sucursal_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
        ]
      }
      tabla_impuesto_unico: {
        Row: {
          desde: number
          factor: number
          hasta: number | null
          id: number
          periodo: string | null
          rebaja: number
          tramo: number
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          desde: number
          factor: number
          hasta?: number | null
          id?: number
          periodo?: never
          rebaja: number
          tramo: number
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          desde?: number
          factor?: number
          hasta?: number | null
          id?: number
          periodo?: never
          rebaja?: number
          tramo?: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: []
      }
      tipo_condicion_trabajador: {
        Row: {
          afecta_afc: boolean
          afecta_prevision: boolean
          afecta_salud: boolean
          codigo: string
          created_at: string
          descripcion: string | null
          grupo: string
          id_tipo_condicion_trabajador: number
          nombre: string
          orden: number
          requiere_respaldo: boolean
          updated_at: string | null
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          afecta_afc?: boolean
          afecta_prevision?: boolean
          afecta_salud?: boolean
          codigo: string
          created_at?: string
          descripcion?: string | null
          grupo?: string
          id_tipo_condicion_trabajador?: number
          nombre: string
          orden?: number
          requiere_respaldo?: boolean
          updated_at?: string | null
          vigente?: boolean
        }
        Update: {
          afecta_afc?: boolean
          afecta_prevision?: boolean
          afecta_salud?: boolean
          codigo?: string
          created_at?: string
          descripcion?: string | null
          grupo?: string
          id_tipo_condicion_trabajador?: number
          nombre?: string
          orden?: number
          requiere_respaldo?: boolean
          updated_at?: string | null
          vigente?: boolean
        }
        Relationships: []
      }
      tipo_cuenta_bancaria: {
        Row: {
          activo: boolean
          codigo: string
          created_at: string
          id_tipo_cuenta_bancaria: number
          nombre: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo: string
          created_at?: string
          id_tipo_cuenta_bancaria?: number
          nombre: string
          updated_at?: string | null
        }
        Update: {
          activo?: boolean
          codigo?: string
          created_at?: string
          id_tipo_cuenta_bancaria?: number
          nombre?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      tipo_jornada: {
        Row: {
          id_tipo_jornada: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          id_tipo_jornada?: number
          nombre: string
        }
        Update: {
          id_tipo_jornada?: number
          nombre?: string
        }
        Relationships: []
      }
      tipo_movimiento: {
        Row: {
          activo: boolean
          afecta_dias_trabajados: boolean
          afecta_horas: boolean
          codigo: string
          id_tipo_movimiento: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          afecta_dias_trabajados?: boolean
          afecta_horas?: boolean
          codigo: string
          id_tipo_movimiento: number
          nombre: string
        }
        Update: {
          activo?: boolean
          afecta_dias_trabajados?: boolean
          afecta_horas?: boolean
          codigo?: string
          id_tipo_movimiento?: number
          nombre?: string
        }
        Relationships: []
      }
      tipo_trabajador: {
        Row: {
          id_tipo_trabajador: number
          nombre: string
        }
        ComputedFields: never
        Insert: {
          id_tipo_trabajador?: number
          nombre: string
        }
        Update: {
          id_tipo_trabajador?: number
          nombre?: string
        }
        Relationships: []
      }
      trabajo_pesado_parametro: {
        Row: {
          codigo: string
          fuente: string | null
          id_trabajo_pesado_parametro: number
          nombre: string
          periodo: string
          requiere_dictamen_cen: boolean
          tasa_empleador: number
          tasa_total: number
          tasa_trabajador: number
          vigencia_fin: string | null
          vigencia_inicio: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo: string
          fuente?: string | null
          id_trabajo_pesado_parametro?: number
          nombre: string
          periodo: string
          requiere_dictamen_cen?: boolean
          tasa_empleador: number
          tasa_total: number
          tasa_trabajador: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Update: {
          codigo?: string
          fuente?: string | null
          id_trabajo_pesado_parametro?: number
          nombre?: string
          periodo?: string
          requiere_dictamen_cen?: boolean
          tasa_empleador?: number
          tasa_total?: number
          tasa_trabajador?: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Relationships: []
      }
      tramo_carga: {
        Row: {
          desde: number | null
          hasta: number | null
          id_tramo: number
          periodo: string
          tramo: string | null
          valor: number | null
        }
        ComputedFields: never
        Insert: {
          desde?: number | null
          hasta?: number | null
          id_tramo?: number
          periodo: string
          tramo?: string | null
          valor?: number | null
        }
        Update: {
          desde?: number | null
          hasta?: number | null
          id_tramo?: number
          periodo?: string
          tramo?: string | null
          valor?: number | null
        }
        Relationships: []
      }
      tramo_impuesto: {
        Row: {
          desde: number | null
          factor: number | null
          hasta: number | null
          id_tramo: number
          periodo: string
          rebaja: number | null
        }
        ComputedFields: never
        Insert: {
          desde?: number | null
          factor?: number | null
          hasta?: number | null
          id_tramo?: number
          periodo: string
          rebaja?: number | null
        }
        Update: {
          desde?: number | null
          factor?: number | null
          hasta?: number | null
          id_tramo?: number
          periodo?: string
          rebaja?: number | null
        }
        Relationships: []
      }
      usuario_preferencia_ui: {
        Row: {
          actualizado_en: string
          clave: string
          id_usuario: string
          valor: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          clave: string
          id_usuario: string
          valor?: NonNullable<Json>
        }
        Update: {
          actualizado_en?: string
          clave?: string
          id_usuario?: string
          valor?: NonNullable<Json>
        }
        Relationships: []
      }
      vacacion_contrato: {
        Row: {
          acreditado_el: string | null
          actualizado_en: string
          actualizado_por: string | null
          actualizado_por_nombre: string | null
          cuenta_desde: string | null
          dias_anuales: number
          id_contrato: number
          id_empresa: number
          meses_misma_empresa: number
          meses_otros_empleadores: number
          saldo_inicial_dias: number | null
          saldo_inicial_fecha: string | null
        }
        ComputedFields: never
        Insert: {
          acreditado_el?: string | null
          actualizado_en?: string
          actualizado_por?: string | null
          actualizado_por_nombre?: string | null
          cuenta_desde?: string | null
          dias_anuales?: number
          id_contrato: number
          id_empresa: number
          meses_misma_empresa?: number
          meses_otros_empleadores?: number
          saldo_inicial_dias?: number | null
          saldo_inicial_fecha?: string | null
        }
        Update: {
          acreditado_el?: string | null
          actualizado_en?: string
          actualizado_por?: string | null
          actualizado_por_nombre?: string | null
          cuenta_desde?: string | null
          dias_anuales?: number
          id_contrato?: number
          id_empresa?: number
          meses_misma_empresa?: number
          meses_otros_empleadores?: number
          saldo_inicial_dias?: number | null
          saldo_inicial_fecha?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vacacion_contrato_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: true
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      vacacion_feriado: {
        Row: {
          fecha: string
          id_empresa: number
          id_feriado: number
          id_sucursal: number | null
          nombre: string
        }
        ComputedFields: never
        Insert: {
          fecha: string
          id_empresa: number
          id_feriado?: number
          id_sucursal?: number | null
          nombre: string
        }
        Update: {
          fecha?: string
          id_empresa?: number
          id_feriado?: number
          id_sucursal?: number | null
          nombre?: string
        }
        Relationships: []
      }
      vacacion_historial: {
        Row: {
          accion: string
          creado_en: string
          detalle: Json | null
          id_contrato: number | null
          id_empresa: number
          id_historial: number
          id_solicitud: number | null
          usuario_id: string | null
          usuario_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          accion: string
          creado_en?: string
          detalle?: Json | null
          id_contrato?: number | null
          id_empresa: number
          id_historial?: number
          id_solicitud?: number | null
          usuario_id?: string | null
          usuario_nombre?: string | null
        }
        Update: {
          accion?: string
          creado_en?: string
          detalle?: Json | null
          id_contrato?: number | null
          id_empresa?: number
          id_historial?: number
          id_solicitud?: number | null
          usuario_id?: string | null
          usuario_nombre?: string | null
        }
        Relationships: []
      }
      vacacion_movimiento: {
        Row: {
          dias: number
          fecha: string
          id_contrato: number
          id_vacacion_movimiento: number
          observacion: string | null
          tipo: Database["public"]["Enums"]["tipo_mov_vacaciones_enum"]
        }
        ComputedFields: never
        Insert: {
          dias: number
          fecha: string
          id_contrato: number
          id_vacacion_movimiento?: number
          observacion?: string | null
          tipo: Database["public"]["Enums"]["tipo_mov_vacaciones_enum"]
        }
        Update: {
          dias?: number
          fecha?: string
          id_contrato?: number
          id_vacacion_movimiento?: number
          observacion?: string | null
          tipo?: Database["public"]["Enums"]["tipo_mov_vacaciones_enum"]
        }
        Relationships: [
          {
            foreignKeyName: "vacacion_movimiento_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "vacacion_movimiento_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      vacacion_saldo: {
        Row: {
          fecha_actualizacion: string
          id_contrato: number
          id_vacacion_saldo: number
          saldo_dias: number
        }
        ComputedFields: never
        Insert: {
          fecha_actualizacion?: string
          id_contrato: number
          id_vacacion_saldo?: number
          saldo_dias?: number
        }
        Update: {
          fecha_actualizacion?: string
          id_contrato?: number
          id_vacacion_saldo?: number
          saldo_dias?: number
        }
        Relationships: [
          {
            foreignKeyName: "vacacion_saldo_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: true
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "vacacion_saldo_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: true
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      vacacion_solicitud: {
        Row: {
          acuerdo_anticipo: boolean
          cierre_colectivo: boolean
          comentario: string | null
          comprobante_firmado_el: string | null
          creado_en: string
          desde: string
          dias_anticipo: number
          dias_habiles: number | null
          estado: string
          fechas_habiles: string[]
          hasta: string
          id_contrato: number
          id_empresa: number
          id_solicitud: number
          motivo: string | null
          registrada_por: string | null
          registrada_por_nombre: string | null
          respondida_en: string | null
          respondida_por: string | null
          respondida_por_nombre: string | null
          solicitada_el: string
        }
        ComputedFields: never
        Insert: {
          acuerdo_anticipo?: boolean
          cierre_colectivo?: boolean
          comentario?: string | null
          comprobante_firmado_el?: string | null
          creado_en?: string
          desde: string
          dias_anticipo?: number
          dias_habiles?: never
          estado: string
          fechas_habiles: string[]
          hasta: string
          id_contrato: number
          id_empresa: number
          id_solicitud?: number
          motivo?: string | null
          registrada_por?: string | null
          registrada_por_nombre?: string | null
          respondida_en?: string | null
          respondida_por?: string | null
          respondida_por_nombre?: string | null
          solicitada_el: string
        }
        Update: {
          acuerdo_anticipo?: boolean
          cierre_colectivo?: boolean
          comentario?: string | null
          comprobante_firmado_el?: string | null
          creado_en?: string
          desde?: string
          dias_anticipo?: number
          dias_habiles?: never
          estado?: string
          fechas_habiles?: string[]
          hasta?: string
          id_contrato?: number
          id_empresa?: number
          id_solicitud?: number
          motivo?: string | null
          registrada_por?: string | null
          registrada_por_nombre?: string | null
          respondida_en?: string | null
          respondida_por?: string | null
          respondida_por_nombre?: string | null
          solicitada_el?: string
        }
        Relationships: [
          {
            foreignKeyName: "vacacion_solicitud_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
        ]
      }
      valores_flexibles: {
        Row: {
          activo: boolean | null
          codigo: string
          descripcion: string
          id: number
          orden: number | null
          tipo: string | null
          valor: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean | null
          codigo: string
          descripcion: string
          id?: number
          orden?: number | null
          tipo?: string | null
          valor?: string | null
        }
        Update: {
          activo?: boolean | null
          codigo?: string
          descripcion?: string
          id?: number
          orden?: number | null
          tipo?: string | null
          valor?: string | null
        }
        Relationships: []
      }
      zona_extrema: {
        Row: {
          id_contrato: number
          id_zona_extrema: number
          id_zona_extrema_catalogo: number | null
          porcentaje: number
          territorio: string | null
          vigencia_fin: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          id_contrato: number
          id_zona_extrema?: number
          id_zona_extrema_catalogo?: number | null
          porcentaje: number
          territorio?: string | null
          vigencia_fin?: string | null
          vigencia_inicio: string
        }
        Update: {
          id_contrato?: number
          id_zona_extrema?: number
          id_zona_extrema_catalogo?: number | null
          porcentaje?: number
          territorio?: string | null
          vigencia_fin?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "zona_extrema_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "contrato"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "zona_extrema_id_contrato_fkey"
            columns: ["id_contrato"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_contrato"]
          },
          {
            foreignKeyName: "zona_extrema_id_zona_extrema_catalogo_fkey"
            columns: ["id_zona_extrema_catalogo"]
            isOneToOne: false
            referencedRelation: "zona_extrema_catalogo"
            referencedColumns: ["id_zona_extrema_catalogo"]
          },
        ]
      }
      zona_extrema_catalogo: {
        Row: {
          codigo: string | null
          id_comuna: number | null
          id_provincia: number | null
          id_region: number | null
          id_zona_extrema_catalogo: number
          nombre: string
          porcentaje: number
          vigencia_fin: string | null
          vigencia_inicio: string
          vigente: boolean
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          id_comuna?: number | null
          id_provincia?: number | null
          id_region?: number | null
          id_zona_extrema_catalogo?: number
          nombre: string
          porcentaje: number
          vigencia_fin?: string | null
          vigencia_inicio: string
          vigente?: boolean
        }
        Update: {
          codigo?: string | null
          id_comuna?: number | null
          id_provincia?: number | null
          id_region?: number | null
          id_zona_extrema_catalogo?: number
          nombre?: string
          porcentaje?: number
          vigencia_fin?: string | null
          vigencia_inicio?: string
          vigente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "zona_extrema_catalogo_id_comuna_fkey"
            columns: ["id_comuna"]
            isOneToOne: false
            referencedRelation: "comuna"
            referencedColumns: ["id_comuna"]
          },
          {
            foreignKeyName: "zona_extrema_catalogo_id_provincia_fkey"
            columns: ["id_provincia"]
            isOneToOne: false
            referencedRelation: "provincia"
            referencedColumns: ["id_provincia"]
          },
          {
            foreignKeyName: "zona_extrema_catalogo_id_provincia_fkey"
            columns: ["id_provincia"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_provincia"]
          },
          {
            foreignKeyName: "zona_extrema_catalogo_id_region_fkey"
            columns: ["id_region"]
            isOneToOne: false
            referencedRelation: "region"
            referencedColumns: ["id_region"]
          },
          {
            foreignKeyName: "zona_extrema_catalogo_id_region_fkey"
            columns: ["id_region"]
            isOneToOne: false
            referencedRelation: "vw_persona_factores"
            referencedColumns: ["id_region"]
          },
        ]
      }
    }
    Views: {
      v_nomina_estado_periodo: {
        Row: {
          activo: boolean | null
          aprobacion_operativa_estado: string | null
          aprobacion_operativa_fecha: string | null
          cierre_operativo_estado: string | null
          cierre_operativo_fecha: string | null
          estado_flujo: string | null
          estado_snapshot: string | null
          hash_entradas: string | null
          hash_parametros: string | null
          hash_snapshot: string | null
          id_calculo_periodo: number | null
          id_empresa: number | null
          periodo: string | null
          reapertura_operativa_fecha: string | null
          reemplazado_por: number | null
          total_liquidaciones: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "nomina_calculo_periodo_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "nomina_calculo_periodo_reemplazado_por_fkey"
            columns: ["reemplazado_por"]
            isOneToOne: false
            referencedRelation: "nomina_calculo_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
          {
            foreignKeyName: "nomina_calculo_periodo_reemplazado_por_fkey"
            columns: ["reemplazado_por"]
            isOneToOne: false
            referencedRelation: "v_nomina_estado_periodo"
            referencedColumns: ["id_calculo_periodo"]
          },
        ]
      }
      vw_persona_factores: {
        Row: {
          afp_nombre: string | null
          apellido_materno: string | null
          apellido_paterno: string | null
          apto_para_remuneraciones: boolean | null
          base: number | null
          cargas: number | null
          cargo: string | null
          codigo_tipo_contrato:
            | Database["public"]["Enums"]["tipo_contrato_enum"]
            | null
          comision: number | null
          comuna: string | null
          dias_semanales: number | null
          direccion: string | null
          dv: string | null
          email: string | null
          estado: Database["public"]["Enums"]["tipo_estado_persona_enum"] | null
          estado_contrato: string | null
          estado_ficha:
            | Database["public"]["Enums"]["tipo_estado_ficha_enum"]
            | null
          fecha_nacimiento: string | null
          fingreso: string | null
          fretiro: string | null
          gratificacion_tipo:
            | Database["public"]["Enums"]["tipo_gratificacion_enum"]
            | null
          horas_semanales: number | null
          id_afp: number | null
          id_comuna: number | null
          id_contrato: number | null
          id_empresa: number | null
          id_pais: number | null
          id_persona: number | null
          id_provincia: number | null
          id_regimen_previsional: number | null
          id_region: number | null
          id_salud: number | null
          monto_dia: number | null
          nombres: string | null
          pais: string | null
          porcentaje_cotizacion: number | null
          provincia: string | null
          regimen_previsional_nombre: string | null
          region: string | null
          rut: string | null
          salud_nombre_full: string | null
          salud_tipo: Database["public"]["Enums"]["tipo_salud_enum"] | null
          seguro_cesantia: boolean | null
          semana_corrida_activa: boolean | null
          sexo: string | null
          sis: number | null
          tasa_empleador: number | null
          tasa_obligatoria: number | null
          telefono: string | null
          tipo_jornada_nombre: string | null
          tipo_prevision:
            | Database["public"]["Enums"]["tipo_prevision_enum"]
            | null
          tipo_trabajador_nombre: string | null
          valor_plan: number | null
          zona_extrema_activa: boolean | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "contrato_id_empresa_fkey"
            columns: ["id_empresa"]
            isOneToOne: false
            referencedRelation: "empresa"
            referencedColumns: ["id_empresa"]
          },
          {
            foreignKeyName: "persona_id_comuna_fkey"
            columns: ["id_comuna"]
            isOneToOne: false
            referencedRelation: "comuna"
            referencedColumns: ["id_comuna"]
          },
          {
            foreignKeyName: "persona_id_pais_fkey"
            columns: ["id_pais"]
            isOneToOne: false
            referencedRelation: "pais"
            referencedColumns: ["id_pais"]
          },
          {
            foreignKeyName: "prevision_id_afp_fkey"
            columns: ["id_afp"]
            isOneToOne: false
            referencedRelation: "afp"
            referencedColumns: ["id_afp"]
          },
          {
            foreignKeyName: "prevision_id_regimen_previsional_fkey"
            columns: ["id_regimen_previsional"]
            isOneToOne: false
            referencedRelation: "regimen_previsional"
            referencedColumns: ["id_regimen"]
          },
          {
            foreignKeyName: "salud_trabajador_id_salud_fkey"
            columns: ["id_salud"]
            isOneToOne: false
            referencedRelation: "salud"
            referencedColumns: ["id_salud"]
          },
        ]
      }
    }
    Functions: {
      _validar_clave_preferencia_ui: {
        Args: { p_clave: string }
        Returns: string
      }
      actualizar_estado_revision_liquidacion_trabajador: {
        Args: {
          p_accion?: string
          p_estado_revision: string
          p_fecha_pago?: string
          p_forma_pago?: string
          p_id_liquidacion_trabajador: number
        }
        Returns: {
          base_imponible: number
          base_tributable: number
          cargo: string | null
          centro_costo: string | null
          created_at: string
          dias_trabajados: number | null
          estado: string
          estado_revision: string | null
          fecha_ingreso: string | null
          fecha_pago: string | null
          forma_pago: string | null
          id_calculo_periodo: number
          id_contrato: number | null
          id_liquidacion_periodo: number
          id_liquidacion_trabajador: number
          id_persona: number | null
          liquido_pagar: number
          metadata: NonNullable<Json>
          nombre_trabajador: string
          observaciones: NonNullable<Json>
          rut: string | null
          total_aportes_empleador_referencia: number
          total_descuentos: number
          total_haberes: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_liquidacion_trabajador"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      actualizar_estado_revision_liquidaciones_lote: {
        Args: {
          p_accion: string
          p_estado_revision: string
          p_fecha_pago?: string
          p_forma_pago?: string
          p_ids: number[]
        }
        Returns: Json
      }
      actualizar_maximo_paso_completado_nomina: {
        Args: { p_nomina_id: string; p_paso: string }
        Returns: {
          aprobado_at: string | null
          calculado_at: string | null
          calculo_vigente: boolean
          closed_at: string | null
          codigo_ciclo: string
          created_at: string
          empresa_nombre: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          id: string
          id_calculo_periodo_vigente: number | null
          id_empresa: number
          maximo_paso_completado: string | null
          maximo_paso_completado_at: string | null
          motivo_cierre: string | null
          naturaleza: string
          nomina_origen_id: string | null
          paso_visitado_at: string | null
          periodo: string
          plantilla_ciclo_id: string | null
          tipo: string
          total_advertencias: number
          total_descuentos: number
          total_haberes: number
          total_incidencias_criticas: number
          total_liquido: number
          total_segmentos: number
          total_trabajadores: number
          ultimo_paso_visitado: string | null
          updated_at: string
          validado_at: string | null
          version_calculo: number
          version_estado: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      actualizar_paso_visitado_nomina: {
        Args: { p_nomina_id: string; p_paso: string }
        Returns: {
          aprobado_at: string | null
          calculado_at: string | null
          calculo_vigente: boolean
          closed_at: string | null
          codigo_ciclo: string
          created_at: string
          empresa_nombre: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          id: string
          id_calculo_periodo_vigente: number | null
          id_empresa: number
          maximo_paso_completado: string | null
          maximo_paso_completado_at: string | null
          motivo_cierre: string | null
          naturaleza: string
          nomina_origen_id: string | null
          paso_visitado_at: string | null
          periodo: string
          plantilla_ciclo_id: string | null
          tipo: string
          total_advertencias: number
          total_descuentos: number
          total_haberes: number
          total_incidencias_criticas: number
          total_liquido: number
          total_segmentos: number
          total_trabajadores: number
          ultimo_paso_visitado: string | null
          updated_at: string
          validado_at: string | null
          version_calculo: number
          version_estado: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      administracion_consumir_operacion: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      anular_nomina_preparacion: {
        Args: {
          p_id_preparacion_nomina: number
          p_metadata?: Json
          p_motivo: string
        }
        Returns: {
          activo: boolean
          anulada_at: string | null
          anulada_by: string | null
          cerrada_at: string | null
          cerrada_by: string | null
          confirmada_at: string | null
          confirmada_by: string | null
          created_at: string
          created_by: string | null
          created_by_label: string | null
          estado: string
          id_calculo_origen: number | null
          id_empresa: number
          id_liquidacion_origen: number | null
          id_preparacion_nomina: number
          id_preparacion_origen: number | null
          metadata: NonNullable<Json>
          metodo_alcance: string
          modo_reproceso: string | null
          motivo: string | null
          motivo_anulacion: string | null
          periodo_origen: string | null
          periodo_pago: string
          tipo_preparacion: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_preparacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      aplicar_consolidaciones_nomina: {
        Args: { p_id_nomina_destino: string }
        Returns: Json
      }
      aprobar_nomina: {
        Args: { p_nomina_id: string }
        Returns: {
          aprobado_at: string | null
          calculado_at: string | null
          calculo_vigente: boolean
          closed_at: string | null
          codigo_ciclo: string
          created_at: string
          empresa_nombre: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          id: string
          id_calculo_periodo_vigente: number | null
          id_empresa: number
          maximo_paso_completado: string | null
          maximo_paso_completado_at: string | null
          motivo_cierre: string | null
          naturaleza: string
          nomina_origen_id: string | null
          paso_visitado_at: string | null
          periodo: string
          plantilla_ciclo_id: string | null
          tipo: string
          total_advertencias: number
          total_descuentos: number
          total_haberes: number
          total_incidencias_criticas: number
          total_liquido: number
          total_segmentos: number
          total_trabajadores: number
          ultimo_paso_visitado: string | null
          updated_at: string
          validado_at: string | null
          version_calculo: number
          version_estado: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      asistente_consumir_consulta: {
        Args: Record<PropertyKey, never>
        Returns: {
          estado: string
          reintentar_en_segundos: number
        }[]
      }
      cerrar_nomina: {
        Args: { p_motivo?: string; p_nomina_id: string }
        Returns: {
          aprobado_at: string | null
          calculado_at: string | null
          calculo_vigente: boolean
          closed_at: string | null
          codigo_ciclo: string
          created_at: string
          empresa_nombre: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          id: string
          id_calculo_periodo_vigente: number | null
          id_empresa: number
          maximo_paso_completado: string | null
          maximo_paso_completado_at: string | null
          motivo_cierre: string | null
          naturaleza: string
          nomina_origen_id: string | null
          paso_visitado_at: string | null
          periodo: string
          plantilla_ciclo_id: string | null
          tipo: string
          total_advertencias: number
          total_descuentos: number
          total_haberes: number
          total_incidencias_criticas: number
          total_liquido: number
          total_segmentos: number
          total_trabajadores: number
          ultimo_paso_visitado: string | null
          updated_at: string
          validado_at: string | null
          version_calculo: number
          version_estado: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cerrar_nomina_operativa: {
        Args: {
          p_id_calculo_periodo: number
          p_metadata?: Json
          p_observacion?: string
          p_periodo: string
        }
        Returns: {
          activo: boolean
          aprobacion_operativa_advertencias: NonNullable<Json>
          aprobacion_operativa_estado: string | null
          aprobacion_operativa_fecha: string | null
          aprobacion_operativa_metadata: NonNullable<Json>
          aprobacion_operativa_usuario_id: string | null
          aprobacion_operativa_usuario_label: string | null
          cierre_operativo_estado: string | null
          cierre_operativo_fecha: string | null
          cierre_operativo_metadata: NonNullable<Json>
          cierre_operativo_observacion: string | null
          cierre_operativo_usuario_id: string | null
          cierre_operativo_usuario_label: string | null
          created_at: string
          estado: string
          fecha_generacion: string
          hash_entradas: string | null
          hash_parametros: string | null
          hash_snapshot: string | null
          id_calculo_periodo: number
          id_empresa: number | null
          id_nomina_periodo: string | null
          id_preparacion_nomina: number | null
          observacion_anulacion: string | null
          origen: string
          periodo: string
          reapertura_operativa_fecha: string | null
          reapertura_operativa_metadata: NonNullable<Json>
          reapertura_operativa_usuario_id: string | null
          reapertura_operativa_usuario_label: string | null
          reemplazado_por: number | null
          tipo_preparacion: string | null
          total_advertencias: number
          total_bloqueados: number
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          total_trabajadores: number
          updated_at: string
          usuario_generador: string | null
          version_motor: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_calculo_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cerrar_nomina_periodo_diagnostico: {
        Args: { p_motivo?: string; p_periodo: string }
        Returns: {
          activo: boolean
          cerrado_en: string | null
          cerrado_motivo: string | null
          created_at: string
          estado: string
          fingerprint: string | null
          id_diagnostico: number
          id_empresa: number
          payload: NonNullable<Json>
          periodo: string
          updated_at: string
          verificado_en: string
          verificado_por: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo_diagnostico"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      certificado_emitir: {
        Args: {
          p_destino: string | null
          p_dias_vacaciones: number | null
          p_id_contrato: number
          p_tipo: string
        }
        Returns: number
      }
      contrato_anexo_anular: { Args: { p_id: number; p_motivo?: string }; Returns: undefined }
      contrato_anexo_emitir: {
        Args: { p_datos: Json; p_id_contrato: number }
        Returns: number
      }
      contrato_anexo_firmar: {
        Args: { p_id: number; p_id_documento: number }
        Returns: undefined
      }
      contrato_anexo_registrar: {
        Args: { p_id: number; p_registrado: boolean }
        Returns: undefined
      }
      contrato_anexo_vista: {
        Args: { p_datos: Json | null; p_id_contrato: number }
        Returns: Json
      }
      contrato_documento_anular: { Args: { p_id: number; p_motivo?: string }; Returns: undefined }
      contrato_documento_emitir: {
        Args: { p_datos: Json; p_id_contrato: number }
        Returns: number
      }
      contrato_documento_firmar: {
        Args: { p_id: number; p_id_documento: number }
        Returns: undefined
      }
      contrato_documento_registrar: {
        Args: { p_id: number; p_registrado: boolean }
        Returns: undefined
      }
      contrato_documento_vista: {
        Args: { p_datos: Json | null; p_id_contrato: number }
        Returns: Json
      }
      contrato_plantilla_exigir: { Args: { p_exigir: boolean }; Returns: undefined }
      contrato_plantilla_guardar: {
        Args: { p_clausulas: Json; p_tipo: string; p_version: number }
        Returns: undefined
      }
      contrato_plantilla_listar: { Args: never; Returns: Json }
      contrato_plantilla_revisar: {
        Args: { p_revisor: string; p_tipo: string; p_version: number }
        Returns: undefined
      }
      documento_trabajador_eliminar: { Args: { p_id: number }; Returns: undefined }
      documento_trabajador_registrar: {
        Args: {
          p_detalle: string | null
          p_ruta: string
          p_tipo: string
          p_vence_el: string | null
        }
        Returns: number
      }
      confirmar_creacion_nomina: {
        Args: {
          p_codigo_ciclo?: string
          p_fingerprint: string
          p_periodo: string
          p_tipo: string
        }
        Returns: Json
      }
      confirmar_licencia_medica: {
        Args: { p_id_licencia: number }
        Returns: {
          creado_por: string | null
          dias: number | null
          estado: string
          fecha_creacion: string
          fecha_inicio: string | null
          fecha_termino: string | null
          folio: string | null
          id_contrato: number | null
          id_empresa: number | null
          id_ingreso: number | null
          id_licencia: number
          id_persona: number | null
          monto_subsidio: number | null
          observacion: string | null
          origen: string
          tipo: string | null
        }
        SetofOptions: {
          from: "*"
          to: "licencia_medica"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirmar_nomina_preparacion: {
        Args: { p_id_preparacion_nomina: number; p_metadata?: Json }
        Returns: {
          activo: boolean
          anulada_at: string | null
          anulada_by: string | null
          cerrada_at: string | null
          cerrada_by: string | null
          confirmada_at: string | null
          confirmada_by: string | null
          created_at: string
          created_by: string | null
          created_by_label: string | null
          estado: string
          id_calculo_origen: number | null
          id_empresa: number
          id_liquidacion_origen: number | null
          id_preparacion_nomina: number
          id_preparacion_origen: number | null
          metadata: NonNullable<Json>
          metodo_alcance: string
          modo_reproceso: string | null
          motivo: string | null
          motivo_anulacion: string | null
          periodo_origen: string | null
          periodo_pago: string
          tipo_preparacion: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_preparacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirmar_rectificacion_nomina: {
        Args: {
          p_fingerprint: string
          p_motivo: string
          p_nomina_origen_id: string
          p_trabajador_ids?: number[]
        }
        Returns: Json
      }
      congelar_insumos_nomina: {
        Args: { p_nomina_periodo_id: string }
        Returns: {
          datos: Json
          id_persona: number
        }[]
      }
      crear_nomina_preparacion: {
        Args: {
          p_id_calculo_origen?: number
          p_id_empresa: number
          p_id_liquidacion_origen?: number
          p_id_preparacion_origen?: number
          p_metadata?: Json
          p_metodo_alcance?: string
          p_modo_reproceso?: string
          p_motivo?: string
          p_periodo_origen?: string
          p_periodo_pago: string
          p_tipo_preparacion?: string
        }
        Returns: {
          activo: boolean
          anulada_at: string | null
          anulada_by: string | null
          cerrada_at: string | null
          cerrada_by: string | null
          confirmada_at: string | null
          confirmada_by: string | null
          created_at: string
          created_by: string | null
          created_by_label: string | null
          estado: string
          id_calculo_origen: number | null
          id_empresa: number
          id_liquidacion_origen: number | null
          id_preparacion_nomina: number
          id_preparacion_origen: number | null
          metadata: NonNullable<Json>
          metodo_alcance: string
          modo_reproceso: string | null
          motivo: string | null
          motivo_anulacion: string | null
          periodo_origen: string | null
          periodo_pago: string
          tipo_preparacion: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_preparacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      crear_version_plantilla: {
        Args: {
          p_activar?: boolean
          p_descripcion?: string
          p_nombre?: string
          p_plantilla_id: string
          p_politica_fin_semana?: string
          p_regla_anticipo?: Json
          p_regla_fecha_pago?: Json
        }
        Returns: string
      }
      current_user_empresa_id: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      current_user_id: { Args: Record<PropertyKey, never>; Returns: string }
      dblink_dteconfiguracion: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      definir_alcance_nomina_preparacion: {
        Args: {
          p_id_preparacion_nomina: number
          p_metadata?: Json
          p_trabajadores: Json
        }
        Returns: {
          activo: boolean
          anulada_at: string | null
          anulada_by: string | null
          cerrada_at: string | null
          cerrada_by: string | null
          confirmada_at: string | null
          confirmada_by: string | null
          created_at: string
          created_by: string | null
          created_by_label: string | null
          estado: string
          id_calculo_origen: number | null
          id_empresa: number
          id_liquidacion_origen: number | null
          id_preparacion_nomina: number
          id_preparacion_origen: number | null
          metadata: NonNullable<Json>
          metodo_alcance: string
          modo_reproceso: string | null
          motivo: string | null
          motivo_anulacion: string | null
          periodo_origen: string | null
          periodo_pago: string
          tipo_preparacion: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_preparacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      desvincular_consolidacion_nomina: {
        Args: { p_id_consolidacion: string }
        Returns: {
          created_at: string
          estado: string
          id: string
          id_empresa: number
          id_nomina_destino: string
          id_nomina_origen: string
          metadata: NonNullable<Json>
          monto_pagado: number
          tipo: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_consolidacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      eliminar_nomina_completa: { Args: { p_nomina_id: string }; Returns: Json }
      emitir_liquidacion_trabajador: {
        Args: {
          p_canal?: string
          p_id_liquidacion_trabajador: number
          p_metadata?: Json
        }
        Returns: {
          canal: string
          emitido_en: string
          id_liquidacion_emision: number
          id_liquidacion_periodo: number
          id_liquidacion_trabajador: number
          metadata: NonNullable<Json>
          usuario_id: string | null
          usuario_label: string
          version_liquidacion: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_liquidacion_emision"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      empleado_historial_changed_fields: {
        Args: { p_new: Json; p_old: Json }
        Returns: string[]
      }
      empleado_historial_tabla_pk: {
        Args: { p_row: Json; p_tabla: string }
        Returns: number
      }
      empleado_historial_tabla_seccion: {
        Args: { p_tabla: string }
        Returns: string
      }
      erp_admins_activos: {
        Args: { p_excluir?: string; p_id_empresa: number }
        Returns: number
      }
      erp_cerrar_sesiones_usuario: {
        Args: { p_id_empresa: number; p_id_usuario: string }
        Returns: number
      }
      erp_es_admin_sistema: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      erp_es_calculo_servidor: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      erp_etiqueta_usuario: { Args: { p_id: string }; Returns: string }
      erp_iniciar_calculo_servidor: {
        Args: { p_claims: Json }
        Returns: undefined
      }
      erp_nomina_feature_habilitado: {
        Args: { p_gate: string }
        Returns: boolean
      }
      erp_nomina_permiso_efectivo: {
        Args: { p_permiso: string }
        Returns: boolean
      }
      erp_usuario_sesion_label: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      erp_usuarios_empresa: { Args: { p_id_empresa: number }; Returns: Json }
      estado_cuentas_bancarias: {
        Args: { p_ids_persona: number[] }
        Returns: {
          estado_numero: string
          id_persona: number
          tiene_banco: boolean
          tiene_tipo_cuenta: boolean
        }[]
      }
      finiquito_anular: {
        Args: {
          p_id: number
          p_motivo: string
        }
        Returns: Database["public"]["Tables"]["finiquito_contrato"]["Row"]
      }
      finiquito_aprobar: {
        Args: {
          p_id: number
          p_total_esperado: number
        }
        Returns: Database["public"]["Tables"]["finiquito_contrato"]["Row"]
      }
      finiquito_comprobar: {
        Args: {
          p_alimentos_revisado: boolean
          p_aviso_enviado: boolean
          p_cotizaciones_pagadas: boolean
          p_id: number
        }
        Returns: Database["public"]["Tables"]["finiquito_contrato"]["Row"]
      }
      finiquito_devolver: {
        Args: {
          p_id: number
        }
        Returns: Database["public"]["Tables"]["finiquito_contrato"]["Row"]
      }
      finiquito_eliminar: {
        Args: {
          p_id: number
        }
        Returns: Database["public"]["Tables"]["finiquito_contrato"]["Row"]
      }
      finiquito_firmar: {
        Args: {
          p_ante: string
          p_fecha: string
          p_id: number
          p_recibe?: string | null
          p_reserva?: string
        }
        Returns: Database["public"]["Tables"]["finiquito_contrato"]["Row"]
      }
      finiquito_guardar: {
        Args: {
          p_datos: Json
          p_id_contrato: number
          p_id_finiquito: number | null
          p_total_esperado: number
        }
        Returns: Database["public"]["Tables"]["finiquito_contrato"]["Row"]
      }
      finiquito_pagar: {
        Args: {
          p_fecha: string
          p_forma: string
          p_id: number
        }
        Returns: Database["public"]["Tables"]["finiquito_contrato"]["Row"]
      }
      fn_aplicar_politica_fds: {
        Args: { p_fecha: string; p_politica: string }
        Returns: string
      }
      fn_aprobar_prenomina_periodo: {
        Args: {
          p_advertencias?: Json
          p_hash_entradas: string
          p_hash_parametros: string
          p_hash_snapshot: string
          p_id_calculo_periodo: number
          p_metadata?: Json
          p_periodo: string
        }
        Returns: {
          activo: boolean
          aprobacion_operativa_advertencias: NonNullable<Json>
          aprobacion_operativa_estado: string | null
          aprobacion_operativa_fecha: string | null
          aprobacion_operativa_metadata: NonNullable<Json>
          aprobacion_operativa_usuario_id: string | null
          aprobacion_operativa_usuario_label: string | null
          cierre_operativo_estado: string | null
          cierre_operativo_fecha: string | null
          cierre_operativo_metadata: NonNullable<Json>
          cierre_operativo_observacion: string | null
          cierre_operativo_usuario_id: string | null
          cierre_operativo_usuario_label: string | null
          created_at: string
          estado: string
          fecha_generacion: string
          hash_entradas: string | null
          hash_parametros: string | null
          hash_snapshot: string | null
          id_calculo_periodo: number
          id_empresa: number | null
          id_nomina_periodo: string | null
          id_preparacion_nomina: number | null
          observacion_anulacion: string | null
          origen: string
          periodo: string
          reapertura_operativa_fecha: string | null
          reapertura_operativa_metadata: NonNullable<Json>
          reapertura_operativa_usuario_id: string | null
          reapertura_operativa_usuario_label: string | null
          reemplazado_por: number | null
          tipo_preparacion: string | null
          total_advertencias: number
          total_bloqueados: number
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          total_trabajadores: number
          updated_at: string
          usuario_generador: string | null
          version_motor: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_calculo_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_calcular_dias_trabajados: {
        Args: {
          p_fecha_ingreso: string
          p_fecha_retiro: string
          p_id_contrato: number
          p_periodo: string
        }
        Returns: number
      }
      fn_calcular_fecha_pago: {
        Args: {
          p_fecha_inicio_corte: string
          p_politica_fds: string
          p_regla: Json
        }
        Returns: string
      }
      fn_calcular_impuesto_unico: {
        Args: { p_base: number; p_fecha: string }
        Returns: number
      }
      fn_dia_habil_n: {
        Args: { p_fecha_ref: string; p_n: number }
        Returns: string
      }
      fn_formato_decimales: {
        Args: { p_decimales?: number; p_valor: number }
        Returns: string
      }
      fn_generar_liquidacion: {
        Args: {
          p_id_contrato: number
          p_id_usuario: number
          p_periodo: string
          p_preview?: boolean
        }
        Returns: {
          estado: string
          id_liquidacion: number
          mensaje: string
          total_liquido: number
        }[]
      }
      fn_obtener_afc_parametro: {
        Args: {
          p_codigo_tipo_contrato: Database["public"]["Enums"]["tipo_contrato_enum"]
          p_fecha: string
        }
        Returns: {
          aplica_seguro: boolean
          aplica_trabajador: boolean
          tasa_empleador: number
          tasa_trabajador: number
        }[]
      }
      fn_obtener_afp: {
        Args: { p_fecha: string; p_id_contrato: number }
        Returns: {
          comision: number
          id_afp: number
          nombre: string
          sis: number
          tasa_empleador: number
          tasa_trabajador: number
        }[]
      }
      fn_obtener_parametro: {
        Args: { p_fecha: string; p_nombre: string }
        Returns: number
      }
      fn_obtener_perfil_laboral_persona: {
        Args: { p_id_persona: number; p_periodo: string }
        Returns: {
          aplica_imm_general: boolean
          aplica_imm_menor18_mayor65: boolean
          autorizacion_menor_registrada: boolean
          edad_periodo: number
          es_adulto_18_65: boolean
          es_mayor_65: boolean
          es_menor_18: boolean
          es_pensionado: boolean
          es_pensionado_invalidez_parcial: boolean
          es_pensionado_invalidez_total: boolean
          exento_cotizacion_pension: boolean
          id_persona: number
          periodo: string
          requiere_revision_rrhh: boolean
          trabajador_adolescente_protegido: boolean
          tramo_edad_laboral: string
        }[]
      }
      fn_obtener_remuneracion: {
        Args: { p_fecha: string; p_id_contrato: number }
        Returns: {
          dias_semanales: number
          gratificacion_proporcional: boolean
          horas_semanales: number
          semana_corrida_activa: boolean
          sueldo_base: number
          tipo_gratificacion: Database["public"]["Enums"]["tipo_gratificacion_enum"]
          zona_extrema_activa: boolean
        }[]
      }
      fn_obtener_salud: {
        Args: { p_fecha: string; p_id_contrato: number }
        Returns: {
          id_salud: number
          nombre: string
          porcentaje_cotizacion: number
          tipo: string
          valor_plan: number
        }[]
      }
      fn_ultimo_dia_corrido: { Args: { p_fecha_ref: string }; Returns: string }
      fn_ultimo_dia_habil: { Args: { p_fecha_ref: string }; Returns: string }
      fn_validar_liquidacion: {
        Args: { p_id_liquidacion: number }
        Returns: {
          actual: string
          detalle: string
          esperado: string
          ok: boolean
          validacion: string
        }[]
      }
      fn_validar_prenomina_periodo: {
        Args: {
          p_hash_entradas?: string
          p_hash_parametros?: string
          p_hash_snapshot?: string
          p_id_calculo_periodo: number
          p_periodo: string
        }
        Returns: Json
      }
      generar_liquidaciones_nomina: {
        Args: { p_id_nomina_periodo: string }
        Returns: {
          activo: boolean
          created_at: string
          estado: string
          fecha_generacion: string
          id_calculo_periodo: number
          id_empresa: number | null
          id_liquidacion_origen: number | null
          id_liquidacion_periodo: number
          id_liquidacion_reemplazada: number | null
          id_nomina_periodo: string | null
          id_preparacion_nomina: number | null
          metadata: NonNullable<Json>
          periodo: string
          tipo_liquidacion: string
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          total_trabajadores: number
          updated_at: string
          usuario_generacion_id: string | null
          usuario_generacion_label: string | null
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_liquidacion_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      generar_liquidaciones_oficiales: {
        Args: {
          p_id_calculo_periodo: number
          p_metadata?: Json
          p_periodo: string
        }
        Returns: {
          activo: boolean
          created_at: string
          estado: string
          fecha_generacion: string
          id_calculo_periodo: number
          id_empresa: number | null
          id_liquidacion_origen: number | null
          id_liquidacion_periodo: number
          id_liquidacion_reemplazada: number | null
          id_nomina_periodo: string | null
          id_preparacion_nomina: number | null
          metadata: NonNullable<Json>
          periodo: string
          tipo_liquidacion: string
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          total_trabajadores: number
          updated_at: string
          usuario_generacion_id: string | null
          usuario_generacion_label: string | null
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_liquidacion_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      guardar_config_documento_liquidacion: {
        Args: {
          p_logo_url?: string
          p_mostrar_direccion?: boolean
          p_mostrar_representante?: boolean
          p_mostrar_rut?: boolean
          p_nombre_firma_empleador?: string
          p_texto_pie?: string
        }
        Returns: {
          id_empresa: number
          logo_url: string | null
          mostrar_direccion: boolean
          mostrar_representante: boolean
          mostrar_rut: boolean
          nombre_firma_empleador: string | null
          texto_pie: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "empresa_config_documento"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      guardar_licencia_medica: {
        Args: {
          p_dias?: number
          p_estado?: string
          p_fecha_inicio?: string
          p_fecha_termino?: string
          p_folio?: string
          p_id_contrato?: number
          p_id_ingreso?: number
          p_id_licencia?: number
          p_id_persona?: number
          p_monto_subsidio?: number
          p_observacion?: string
          p_origen?: string
          p_tipo?: string
        }
        Returns: {
          creado_por: string | null
          dias: number | null
          estado: string
          fecha_creacion: string
          fecha_inicio: string | null
          fecha_termino: string | null
          folio: string | null
          id_contrato: number | null
          id_empresa: number | null
          id_ingreso: number | null
          id_licencia: number
          id_persona: number | null
          monto_subsidio: number | null
          observacion: string | null
          origen: string
          tipo: string | null
        }
        SetofOptions: {
          from: "*"
          to: "licencia_medica"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      guardar_nomina_calculo_snapshot: {
        Args: {
          p_cabecera: Json
          p_conceptos?: Json
          p_id_empresa: number
          p_id_nomina_periodo?: string
          p_id_preparacion_nomina?: number
          p_observaciones?: Json
          p_parametros?: Json
          p_periodo: string
          p_trabajadores: Json
          p_trazabilidad?: Json
        }
        Returns: number
      }
      guardar_nomina_calculo_snapshot_impl: {
        Args: {
          p_cabecera: Json
          p_conceptos?: Json
          p_id_empresa: number
          p_id_nomina_periodo?: string
          p_id_preparacion_nomina?: number
          p_observaciones?: Json
          p_parametros?: Json
          p_periodo: string
          p_trabajadores: Json
          p_trazabilidad?: Json
        }
        Returns: number
      }
      guardar_nomina_calculo_snapshot_servidor: {
        Args: {
          p_cabecera: Json
          p_claims: Json
          p_conceptos?: Json
          p_id_empresa: number
          p_id_nomina_periodo?: string
          p_id_preparacion_nomina?: number
          p_observaciones?: Json
          p_parametros?: Json
          p_periodo: string
          p_trabajadores: Json
          p_trazabilidad?: Json
        }
        Returns: number
      }
      guardar_nomina_periodo_diagnostico: {
        Args: { p_fingerprint?: string; p_payload: Json; p_periodo: string }
        Returns: {
          activo: boolean
          cerrado_en: string | null
          cerrado_motivo: string | null
          created_at: string
          estado: string
          fingerprint: string | null
          id_diagnostico: number
          id_empresa: number
          payload: NonNullable<Json>
          periodo: string
          updated_at: string
          verificado_en: string
          verificado_por: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo_diagnostico"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      guardar_perfil_acceso: {
        Args: {
          p_activo?: boolean
          p_descripcion?: string
          p_id_perfil?: number
          p_nombre?: string
          p_permisos?: Json
          p_rol_base?: string
        }
        Returns: {
          activo: boolean
          descripcion: string | null
          fecha_creacion: string
          id_empresa: number
          id_perfil: number
          nombre: string
          permisos: NonNullable<Json>
          rol_base: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "perfil_acceso"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      guardar_preferencia_ui: {
        Args: { p_clave: string; p_valor?: Json }
        Returns: undefined
      }
      invalidar_decisiones_incidencias_nomina: {
        Args: { p_nomina_id: string }
        Returns: number
      }
      invalidar_liquidaciones_por_reapertura: {
        Args: { p_id_nomina_periodo: string; p_motivo?: string }
        Returns: number
      }
      listar_calculo_trabajadores_nomina: {
        Args: {
          p_busqueda?: string
          p_estado?: string
          p_nomina_id: string
          p_page?: number
          p_page_size?: number
        }
        Returns: {
          base_imponible_previsional: number
          base_tributable: number
          cotizacion_ley_16744_empleador: number
          cotizacion_sanna: number
          cotizacion_sis: number
          cuenta_issues: number
          estado: string
          id_calculo_trabajador: number
          id_persona: number
          liquido_preliminar: number
          nombre: string
          rut: string
          sueldo_base: number
          total_count: number
          total_descuentos: number
          total_haberes: number
        }[]
      }
      listar_anticipos_nomina: {
        Args: { p_id_nomina: string }
        Returns: {
          id_persona: number
          monto: number
          por_cerrar: number
          sin_pago: number
        }[]
      }
      listar_consolidaciones_pendientes: {
        Args: { p_id_nomina_destino: string }
        Returns: {
          created_at: string
          estado: string
          id: string
          id_empresa: number
          id_nomina_destino: string
          id_nomina_origen: string
          metadata: NonNullable<Json>
          monto_pagado: number
          tipo: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "nomina_consolidacion"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      listar_dotacion_nomina: {
        Args: {
          p_busqueda?: string
          p_con_incidencias?: boolean
          p_con_movimientos?: boolean
          p_estado?: string
          p_nomina_id: string
          p_page?: number
          p_page_size?: number
          p_segmento_id?: string
        }
        Returns: {
          estado: string
          nombre: string
          rut: string
          segmento_id: string
          total_advertencias: number
          total_count: number
          total_incidencias_criticas: number
          total_movimientos: number
          trabajador_id: number
        }[]
      }
      listar_empleados: {
        Args: {
          p_descendente?: boolean
          p_desde?: number
          p_filtros?: Json
          p_limite?: number | null
          p_orden?: string
          p_periodo: string
          p_rangos?: Json
          p_vista?: string
        }
        Returns: Json
      }
      listar_eventos_auditoria_nomina: {
        Args: { p_nomina_id: string }
        Returns: {
          accion: string
          created_at: string
          estado_nuevo: string
          estado_previo: string
          id: string
          id_nomina_periodo: string
          id_usuario: string
          motivo: string
          payload: Json
          usuario_nombre: string
          version_estado_esperada: number
          version_estado_resultante: number
        }[]
      }
      listar_ids_dotacion_nomina: {
        Args: {
          p_busqueda?: string
          p_con_incidencias?: boolean
          p_con_movimientos?: boolean
          p_estado?: string
          p_nomina_id: string
          p_segmento_id?: string
        }
        Returns: {
          trabajador_id: number
        }[]
      }
      listar_licencias_medicas: {
        Args: { p_desde?: string; p_estado?: string; p_hasta?: string }
        Returns: {
          creado_por: string | null
          dias: number | null
          estado: string
          fecha_creacion: string
          fecha_inicio: string | null
          fecha_termino: string | null
          folio: string | null
          id_contrato: number | null
          id_empresa: number | null
          id_ingreso: number | null
          id_licencia: number
          id_persona: number | null
          monto_subsidio: number | null
          observacion: string | null
          origen: string
          tipo: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "licencia_medica"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      listar_liquidaciones_nomina: {
        Args: { p_id_nomina_periodo: string }
        Returns: {
          activo: boolean
          created_at: string
          estado: string
          fecha_generacion: string
          id_calculo_periodo: number
          id_empresa: number | null
          id_liquidacion_origen: number | null
          id_liquidacion_periodo: number
          id_liquidacion_reemplazada: number | null
          id_nomina_periodo: string | null
          id_preparacion_nomina: number | null
          metadata: NonNullable<Json>
          periodo: string
          tipo_liquidacion: string
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          total_trabajadores: number
          updated_at: string
          usuario_generacion_id: string | null
          usuario_generacion_label: string | null
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "nomina_liquidacion_periodo"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      listar_movimientos_trabajadores_nomina: {
        Args: {
          p_busqueda?: string
          p_categoria?: string
          p_estado?: string
          p_nomina_id: string
          p_page?: number
          p_page_size?: number
        }
        Returns: {
          cargo: string
          cuenta_aplicados: number
          cuenta_ausencias: number
          cuenta_informativos: number
          cuenta_items: number
          cuenta_manuales_aplicados: number
          cuenta_omitidos: number
          cuenta_pendientes: number
          departamento: string
          nombre: string
          rut: string
          total_count: number
          total_descuentos: number
          total_haberes: number
          trabajador_id: number
        }[]
      }
      listar_perfiles_acceso: {
        Args: { p_incluir_inactivos?: boolean }
        Returns: {
          activo: boolean
          descripcion: string | null
          fecha_creacion: string
          id_empresa: number
          id_perfil: number
          nombre: string
          permisos: NonNullable<Json>
          rol_base: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "perfil_acceso"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      listar_preview_creacion_trabajadores: {
        Args: {
          p_busqueda?: string
          p_clasificacion?: string
          p_codigo_ciclo?: string
          p_page?: number
          p_page_size?: number
          p_periodo: string
          p_tipo?: string
        }
        Returns: {
          cargo: string
          id_persona: number
          motivo: string
          motivo_humano: string
          nombre: string
          rut: string
          total_count: number
        }[]
      }
      listar_trabajadores_elegibles_nomina: {
        Args: {
          p_busqueda?: string
          p_nomina_id: string
          p_page?: number
          p_page_size?: number
          p_solo_disponibles?: boolean
          p_solo_en_nomina?: boolean
        }
        Returns: {
          cargo: string
          departamento: string
          nombre: string
          rut: string
          total_count: number
          trabajador_id: number
          ya_en_nomina: boolean
        }[]
      }
      marcar_licencia_medica_vinculada_nomina: {
        Args: { p_id_licencia: number }
        Returns: {
          creado_por: string | null
          dias: number | null
          estado: string
          fecha_creacion: string
          fecha_inicio: string | null
          fecha_termino: string | null
          folio: string | null
          id_contrato: number | null
          id_empresa: number | null
          id_ingreso: number | null
          id_licencia: number
          id_persona: number | null
          monto_subsidio: number | null
          observacion: string | null
          origen: string
          tipo: string | null
        }
        SetofOptions: {
          from: "*"
          to: "licencia_medica"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      nominas_abiertas_de_personas: {
        Args: { p_ids: number[] }
        Returns: {
          estado: string
          id_persona: number
          periodo: string
        }[]
      }
      nomina_calculo_empresa: {
        Args: { p_id_calculo_periodo: number }
        Returns: number
      }
      nomina_calculo_periodo_tenant_ok: {
        Args: { p_id_calculo_periodo: number }
        Returns: boolean
      }
      nomina_calculo_solo_servidor: {
        Args: { p_id_empresa: number }
        Returns: boolean
      }
      nomina_calculo_tiene_verificacion: {
        Args: { p_id_calculo_periodo: number }
        Returns: boolean
      }
      nomina_calculo_trabajador_tenant_ok: {
        Args: { p_id_calculo_trabajador: number }
        Returns: boolean
      }
      nomina_calculo_verificacion_coincide: {
        Args: { p_id_calculo_periodo: number; p_id_nomina_periodo: string }
        Returns: boolean
      }
      nomina_dotacion_ids_origen: {
        Args: { p_nomina_origen_id: string }
        Returns: number[]
      }
      nomina_resolver_origen_rectificacion: {
        Args: { p_nomina_id: string }
        Returns: string
      }
      nomina_verificacion_servidor_obligatoria: {
        Args: { p_id_empresa: number }
        Returns: boolean
      }
      obtener_config_documento_liquidacion: {
        Args: Record<PropertyKey, never>
        Returns: {
          id_empresa: number
          logo_url: string | null
          mostrar_direccion: boolean
          mostrar_representante: boolean
          mostrar_rut: boolean
          nombre_firma_empleador: string | null
          texto_pie: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "empresa_config_documento"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      plan_actual: { Args: never; Returns: string | null }
      obtener_feature_gates_nomina: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      obtener_licencia_medica: {
        Args: { p_id_licencia: number }
        Returns: {
          creado_por: string | null
          dias: number | null
          estado: string
          fecha_creacion: string
          fecha_inicio: string | null
          fecha_termino: string | null
          folio: string | null
          id_contrato: number | null
          id_empresa: number | null
          id_ingreso: number | null
          id_licencia: number
          id_persona: number | null
          monto_subsidio: number | null
          observacion: string | null
          origen: string
          tipo: string | null
        }
        SetofOptions: {
          from: "*"
          to: "licencia_medica"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      obtener_nomina_mensual_consolidadora: {
        Args: { p_id_empresa: number; p_periodo: string }
        Returns: string
      }
      obtener_nomina_periodo_diagnostico_activo: {
        Args: { p_periodo: string }
        Returns: {
          activo: boolean
          cerrado_en: string | null
          cerrado_motivo: string | null
          created_at: string
          estado: string
          fingerprint: string | null
          id_diagnostico: number
          id_empresa: number
          payload: NonNullable<Json>
          periodo: string
          updated_at: string
          verificado_en: string
          verificado_por: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo_diagnostico"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      obtener_perfil_acceso_actual: {
        Args: Record<PropertyKey, never>
        Returns: {
          activo: boolean
          descripcion: string | null
          fecha_creacion: string
          id_empresa: number
          id_perfil: number
          nombre: string
          permisos: NonNullable<Json>
          rol_base: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "perfil_acceso"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      obtener_preferencia_ui: { Args: { p_clave: string }; Returns: Json }
      pago_archivo_anular: {
        Args: {
          p_id: number
        }
        Returns: undefined
      }
      historial_cambios: {
        Args: {
          p_limite?: number
        }
        Returns: {
          id: string
          fecha: string
          id_actor: string | null
          pantalla: string
          tabla: string
          accion: string
          sobre: string | null
          antes: NonNullable<Json>
          despues: NonNullable<Json>
        }[]
      }
      liquidaciones_con_pago_previo: {
        Args: {
          p_ids: number[]
        }
        Returns: number[]
      }
      pago_archivo_origen: {
        Args: {
          p_id: number
        }
        Returns: {
          banco_codigo: string
          numero_cuenta: string
        }[]
      }
      pago_archivo_contenido: {
        Args: {
          p_id: number
        }
        Returns: {
          rut: string
          dv: string
          nombre: string
          banco_codigo: string
          banco_nombre: string
          tipo_cuenta: string
          numero_cuenta: string
          monto: number
          glosa: string
          email: string
        }[]
      }
      pago_archivo_crear: {
        Args: {
          p_fecha: string
          p_glosa: string
          p_id_cuenta: number
          p_origenes: Json
          p_total_esperado: number
        }
        Returns: number
      }
      pago_archivo_resultado: {
        Args: {
          p_id: number
          p_rechazados: Json
        }
        Returns: undefined
      }
      pago_cuenta_guardar: {
        Args: {
          p_id_banco: number
          p_id_tipo: number
          p_numero: string
        }
        Returns: number
      }
      pago_cuenta_quitar: {
        Args: {
          p_id: number
        }
        Returns: undefined
      }
      pago_pendientes: {
        Args: never
        Returns: {
          origen: string
          id_origen: number
          id_contrato: number
          id_persona: number
          nombre: string
          rut: string
          dv: string
          concepto: string
          periodo: string
          banco: string
          tipo_cuenta: string
          cuenta_final: string
          monto: number
          estado: string
          motivo_rechazo: string
          anticipo: number
        }[]
      }
      perfil_permisos_validos: { Args: { p_permisos: Json }; Returns: boolean }
      portafolio_parametros_publicos: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      preferencia_ui_establecida: {
        Args: { p_clave: string }
        Returns: boolean
      }
      previsualizar_cortes_plantilla: {
        Args: { p_anio: number; p_cantidad?: number; p_plantilla_id: string }
        Returns: {
          ajuste_fds: string
          codigo_ciclo: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago_calendario: string
          fecha_pago_propuesta: string
          notas: string
          numero_corte: number
        }[]
      }
      previsualizar_creacion_nomina: {
        Args: { p_codigo_ciclo?: string; p_periodo: string; p_tipo?: string }
        Returns: Json
      }
      previsualizar_rectificacion_nomina: {
        Args: {
          p_motivo?: string
          p_nomina_origen_id: string
          p_trabajador_ids?: number[]
        }
        Returns: Json
      }
      reabrir_nomina_operativa: {
        Args: {
          p_forzar?: boolean
          p_id_calculo_periodo: number
          p_metadata?: Json
          p_observacion?: string
          p_periodo: string
        }
        Returns: {
          activo: boolean
          aprobacion_operativa_advertencias: NonNullable<Json>
          aprobacion_operativa_estado: string | null
          aprobacion_operativa_fecha: string | null
          aprobacion_operativa_metadata: NonNullable<Json>
          aprobacion_operativa_usuario_id: string | null
          aprobacion_operativa_usuario_label: string | null
          cierre_operativo_estado: string | null
          cierre_operativo_fecha: string | null
          cierre_operativo_metadata: NonNullable<Json>
          cierre_operativo_observacion: string | null
          cierre_operativo_usuario_id: string | null
          cierre_operativo_usuario_label: string | null
          created_at: string
          estado: string
          fecha_generacion: string
          hash_entradas: string | null
          hash_parametros: string | null
          hash_snapshot: string | null
          id_calculo_periodo: number
          id_empresa: number | null
          id_nomina_periodo: string | null
          id_preparacion_nomina: number | null
          observacion_anulacion: string | null
          origen: string
          periodo: string
          reapertura_operativa_fecha: string | null
          reapertura_operativa_metadata: NonNullable<Json>
          reapertura_operativa_usuario_id: string | null
          reapertura_operativa_usuario_label: string | null
          reemplazado_por: number | null
          tipo_preparacion: string | null
          total_advertencias: number
          total_bloqueados: number
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          total_trabajadores: number
          updated_at: string
          usuario_generador: string | null
          version_motor: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_calculo_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      empresa_uso_guardar: {
        Args: { p_respuestas: Json }
        Returns: undefined
      }
      recordatorio_crear: {
        Args: {
          p_detalle: string | null
          p_fecha: string
          p_titulo: string
        }
        Returns: number
      }
      recordatorio_eliminar: {
        Args: {
          p_id: number
        }
        Returns: undefined
      }
      recordatorio_marcar: {
        Args: {
          p_id: number
          p_listo: boolean
        }
        Returns: undefined
      }
      registrar_consolidacion_calculo: {
        Args: { p_id_nomina_origen: string }
        Returns: {
          created_at: string
          estado: string
          id: string
          id_empresa: number
          id_nomina_destino: string
          id_nomina_origen: string
          metadata: NonNullable<Json>
          monto_pagado: number
          tipo: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_consolidacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      registrar_decision_incidencia: {
        Args: {
          p_accion: string
          p_id_incidencia: string
          p_justificacion?: string
        }
        Returns: {
          bloqueante: boolean
          created_at: string
          decidida_at: string | null
          estado_decision: string
          id: string
          id_nomina_periodo: string
          id_persona: number | null
          id_segmento_nomina: string | null
          justificacion: string | null
          mensaje: string
          resuelta_at: string | null
          severidad: string
          tipo: string
          version_calculo_snapshot: number | null
        }
        SetofOptions: {
          from: "*"
          to: "incidencia_nomina"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      registrar_evento_auditoria_nomina: {
        Args: {
          p_accion: string
          p_estado_nuevo?: string
          p_estado_previo?: string
          p_id_nomina_periodo: string
          p_motivo?: string
          p_payload?: Json
          p_version_estado_esperada?: number
          p_version_estado_resultante?: number
        }
        Returns: string
      }
      registrar_exportacion_lre: {
        Args: {
          p_canal?: string
          p_conceptos_sin_codigo?: number
          p_id_liquidacion_periodo: number
          p_id_nomina_periodo?: string
          p_metadata?: Json
          p_total_lineas?: number
          p_total_trabajadores?: number
        }
        Returns: {
          canal: string
          conceptos_sin_codigo: number
          exportado_en: string
          id_liquidacion_periodo: number
          id_lre_exportacion: number
          id_nomina_periodo: string | null
          metadata: NonNullable<Json>
          periodo: string
          total_lineas: number
          total_trabajadores: number
          usuario_id: string | null
          usuario_label: string
          version_liquidacion: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_lre_exportacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      registrar_exportacion_previred: {
        Args: {
          p_canal?: string
          p_conceptos_sin_codigo?: number
          p_conceptos_sin_mapeo?: number
          p_id_liquidacion_periodo: number
          p_id_nomina_periodo?: string
          p_metadata?: Json
          p_total_lineas?: number
          p_total_trabajadores?: number
        }
        Returns: {
          canal: string
          conceptos_sin_codigo: number
          conceptos_sin_mapeo: number
          exportado_en: string
          id_liquidacion_periodo: number
          id_nomina_periodo: string | null
          id_previred_exportacion: number
          metadata: NonNullable<Json>
          periodo: string
          total_lineas: number
          total_trabajadores: number
          usuario_id: string | null
          usuario_label: string
          version_liquidacion: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_previred_exportacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resumen_calculo_nomina: {
        Args: { p_nomina_id: string }
        Returns: {
          con_advertencias: number
          con_bloqueos: number
          id_calculo_periodo: number
          total_descuentos: number
          total_haberes: number
          total_liquido: number
          trabajadores_calculados: number
        }[]
      }
      resumen_dotacion_nomina: {
        Args: { p_nomina_id: string }
        Returns: {
          bloqueados: number
          con_advertencias: number
          con_criticos: number
          listos: number
          total: number
        }[]
      }
      resumen_movimientos_nomina: {
        Args: { p_nomina_id: string }
        Returns: {
          total_aplicados: number
          total_descuentos: number
          total_haberes: number
          total_pendientes: number
          trabajadores_con_movimientos: number
          trabajadores_con_pendientes: number
        }[]
      }
      resumen_trabajadores_elegibles_nomina: {
        Args: { p_nomina_id: string }
        Returns: {
          elegibles: number
          total_activos: number
          ya_en_nomina: number
        }[]
      }
      sec_acceso_actual: {
        Args: Record<PropertyKey, never>
        Returns: {
          id_perfil: number
          permisos: Json
          rol: string
        }[]
      }
      sec_apply_auth_only_policies: {
        Args: { p_legacy_prefix: string; p_ops?: string[]; p_table: unknown }
        Returns: undefined
      }
      sec_apply_contrato_tenant_policies: {
        Args: { p_table: unknown }
        Returns: undefined
      }
      sec_apply_id_empresa_tenant_policies: {
        Args: { p_table: unknown }
        Returns: undefined
      }
      sec_apply_persona_tenant_policies: {
        Args: { p_table: unknown }
        Returns: undefined
      }
      sec_assert_snapshot_empresa: {
        Args: { p_id_empresa: number; p_id_nomina_periodo: string }
        Returns: undefined
      }
      sec_contrato_tenant_ok: {
        Args: { p_id_contrato: number }
        Returns: boolean
      }
      sec_exigir_escritura_licencias: {
        Args: { p_rpc: string }
        Returns: undefined
      }
      sec_haberdescuento_persona_tenant_ok: {
        Args: { p_id_contrato: number; p_id_persona: number }
        Returns: boolean
      }
      sec_liquidacion_periodo_tenant_ok: {
        Args: { p_id_liquidacion_periodo: number }
        Returns: boolean
      }
      sec_movvar_escritura_ok: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      sec_nomina_periodo_uuid_tenant_ok: {
        Args: { p_id: string }
        Returns: boolean
      }
      sec_permiso_modulo: {
        Args: { p_accion: string; p_modulo: string }
        Returns: boolean
      }
      sec_permiso_modulo_escritura_ok: {
        Args: { p_modulo: string }
        Returns: boolean
      }
      sec_persona_empresa_ok: {
        Args: { p_id_empresa_registro: number; p_id_persona: number }
        Returns: boolean
      }
      sec_persona_nunca_activada: {
        Args: { p_id_persona: number }
        Returns: boolean
      }
      sec_persona_tenant_ok: {
        Args: { p_id_persona: number }
        Returns: boolean
      }
      sec_preparacion_nomina_tenant_ok: {
        Args: { p_id_preparacion_nomina: number }
        Returns: boolean
      }
      sec_puede_ver: { Args: { p_modulos: string[] }; Returns: boolean }
      sec_rol_canonico: { Args: { p_rol: string }; Returns: string }
      sincronizar_incidencias_nomina: {
        Args: { p_nomina_id: string }
        Returns: Json
      }
      transicionar_nomina_periodo: {
        Args: {
          p_estado_destino: string
          p_estado_esperado: string
          p_id_calculo_periodo?: number
          p_motivo?: string
          p_nomina_id: string
          p_total_descuentos?: number
          p_total_haberes?: number
          p_total_liquido?: number
          p_total_trabajadores?: number
          p_version_estado_esperada?: number
        }
        Returns: {
          aprobado_at: string | null
          calculado_at: string | null
          calculo_vigente: boolean
          closed_at: string | null
          codigo_ciclo: string
          created_at: string
          empresa_nombre: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          id: string
          id_calculo_periodo_vigente: number | null
          id_empresa: number
          maximo_paso_completado: string | null
          maximo_paso_completado_at: string | null
          motivo_cierre: string | null
          naturaleza: string
          nomina_origen_id: string | null
          paso_visitado_at: string | null
          periodo: string
          plantilla_ciclo_id: string | null
          tipo: string
          total_advertencias: number
          total_descuentos: number
          total_haberes: number
          total_incidencias_criticas: number
          total_liquido: number
          total_segmentos: number
          total_trabajadores: number
          ultimo_paso_visitado: string | null
          updated_at: string
          validado_at: string | null
          version_calculo: number
          version_estado: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      transicionar_nomina_periodo_servidor: {
        Args: {
          p_claims: Json
          p_estado_destino: string
          p_estado_esperado: string
          p_id_calculo_periodo?: number
          p_motivo?: string
          p_nomina_id: string
          p_total_descuentos?: number
          p_total_haberes?: number
          p_total_liquido?: number
          p_total_trabajadores?: number
          p_version_estado_esperada?: number
        }
        Returns: {
          aprobado_at: string | null
          calculado_at: string | null
          calculo_vigente: boolean
          closed_at: string | null
          codigo_ciclo: string
          created_at: string
          empresa_nombre: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          id: string
          id_calculo_periodo_vigente: number | null
          id_empresa: number
          maximo_paso_completado: string | null
          maximo_paso_completado_at: string | null
          motivo_cierre: string | null
          naturaleza: string
          nomina_origen_id: string | null
          paso_visitado_at: string | null
          periodo: string
          plantilla_ciclo_id: string | null
          tipo: string
          total_advertencias: number
          total_descuentos: number
          total_haberes: number
          total_incidencias_criticas: number
          total_liquido: number
          total_segmentos: number
          total_trabajadores: number
          ultimo_paso_visitado: string | null
          updated_at: string
          validado_at: string | null
          version_calculo: number
          version_estado: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      unaccent: { Args: { "": string }; Returns: string }
      vacacion_anular: {
        Args: {
          p_id_solicitud: number
          p_motivo: string
        }
        Returns: Database["public"]["Tables"]["vacacion_solicitud"]["Row"]
      }
      vacacion_dias_por_mes: {
        Args: {
          p_desde: string
          p_hasta: string
        }
        Returns: {
          dias: number
          id_contrato: number
          id_solicitud: number
          mes: string
          suspendidos: number
        }[]
      }
      vacacion_eliminar_feriado: {
        Args: {
          p_id_feriado: number
        }
        Returns: undefined
      }
      vacacion_firmar_comprobante: {
        Args: {
          p_fecha: string
          p_id_solicitud: number
        }
        Returns: Database["public"]["Tables"]["vacacion_solicitud"]["Row"]
      }
      vacacion_guardar_datos: {
        Args: {
          p_acreditado_el: string
          p_cuenta_desde: string
          p_dias_anuales: number
          p_id_contrato: number
          p_meses_misma_empresa: number
          p_meses_otros_empleadores: number
          p_saldo_inicial_dias: number
          p_saldo_inicial_fecha: string
        }
        Returns: Database["public"]["Tables"]["vacacion_contrato"]["Row"]
      }
      vacacion_guardar_feriado: {
        Args: {
          p_fecha: string
          p_id_sucursal?: number
          p_nombre: string
        }
        Returns: Database["public"]["Tables"]["vacacion_feriado"]["Row"]
      }
      vacacion_registrar: {
        Args: {
          p_acuerdo_anticipo?: boolean
          p_anticipos?: Json
          p_aprobar?: boolean
          p_cierre_colectivo?: boolean
          p_comentario?: string
          p_desde: string
          p_hasta: string
          p_ids_contrato: number[]
        }
        Returns: {
          error: string
          id_contrato: number
          id_solicitud: number
        }[]
      }
      vacacion_responder: {
        Args: {
          p_acuerdo_anticipo?: boolean
          p_aprobar: boolean
          p_dias_anticipo?: number
          p_id_solicitud: number
          p_motivo?: string
        }
        Returns: Database["public"]["Tables"]["vacacion_solicitud"]["Row"]
      }
      vacacion_revisar: {
        Args: {
          p_desde: string
          p_hasta: string
          p_id_solicitud?: number
          p_ids_contrato: number[]
        }
        Returns: {
          dias_habiles: number
          fechas_habiles: string[]
          id_contrato: number
          otra_ausencia: boolean
        }[]
      }
      validar_nomina: {
        Args: { p_nomina_id: string }
        Returns: {
          aprobado_at: string | null
          calculado_at: string | null
          calculo_vigente: boolean
          closed_at: string | null
          codigo_ciclo: string
          created_at: string
          empresa_nombre: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          id: string
          id_calculo_periodo_vigente: number | null
          id_empresa: number
          maximo_paso_completado: string | null
          maximo_paso_completado_at: string | null
          motivo_cierre: string | null
          naturaleza: string
          nomina_origen_id: string | null
          paso_visitado_at: string | null
          periodo: string
          plantilla_ciclo_id: string | null
          tipo: string
          total_advertencias: number
          total_descuentos: number
          total_haberes: number
          total_incidencias_criticas: number
          total_liquido: number
          total_segmentos: number
          total_trabajadores: number
          ultimo_paso_visitado: string | null
          updated_at: string
          validado_at: string | null
          version_calculo: number
          version_estado: number
        }
        SetofOptions: {
          from: "*"
          to: "nomina_periodo"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      vincular_consolidacion_nomina: {
        Args: { p_id_consolidacion: string; p_id_nomina_destino: string }
        Returns: {
          created_at: string
          estado: string
          id: string
          id_empresa: number
          id_nomina_destino: string
          id_nomina_origen: string
          metadata: NonNullable<Json>
          monto_pagado: number
          tipo: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "nomina_consolidacion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      tipo_concepto_enum: "HABER" | "DESCUENTO" | "APORTE_EMPLEADOR"
      tipo_contrato_enum:
        | "INDEFINIDO"
        | "PLAZO_FIJO"
        | "OBRA_SERVICIO"
        | "CASA_PARTICULAR"
      tipo_dominio_ficha_enum:
        | "GENERAL"
        | "LABORAL"
        | "REMUNERACION"
        | "PREVISION"
        | "SALUD"
        | "COMPLEMENTARIOS"
      tipo_estado_civil_enum:
        | "SOLTERO"
        | "CASADO"
        | "CONVIVIENTE_CIVIL"
        | "SEPARADO"
        | "DIVORCIADO"
        | "VIUDO"
      tipo_estado_ficha_enum: "BORRADOR" | "INCOMPLETO" | "VALIDO"
      tipo_estado_liquidacion_enum:
        | "BORRADOR"
        | "PROCESADA"
        | "APROBADA"
        | "PAGADA"
        | "ANULADA"
      tipo_estado_persona_enum:
        | "BORRADOR"
        | "EN_PROCESO"
        | "ACTIVO"
        | "SUSPENDIDO"
        | "INACTIVO"
        | "DESVINCULADO"
        | "BLOQUEADO"
      tipo_gratificacion_enum: "LEGAL_ART_47" | "LEGAL_ART_50" | "VOLUNTARIA"
      tipo_mov_vacaciones_enum:
        | "ACUMULADO"
        | "USADO"
        | "BONIFICADO"
        | "CORREGIDO"
      tipo_prevision_enum: "AFP" | "IPS" | "NINGUNA"
      tipo_salud_enum: "FONASA" | "ISAPRE"
      tipo_severidad_validacion_enum: "BLOQUEANTE" | "ADVERTENCIA" | "CRITICO"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      tipo_concepto_enum: ["HABER", "DESCUENTO", "APORTE_EMPLEADOR"],
      tipo_contrato_enum: [
        "INDEFINIDO",
        "PLAZO_FIJO",
        "OBRA_SERVICIO",
        "CASA_PARTICULAR",
      ],
      tipo_dominio_ficha_enum: [
        "GENERAL",
        "LABORAL",
        "REMUNERACION",
        "PREVISION",
        "SALUD",
        "COMPLEMENTARIOS",
      ],
      tipo_estado_civil_enum: [
        "SOLTERO",
        "CASADO",
        "CONVIVIENTE_CIVIL",
        "SEPARADO",
        "DIVORCIADO",
        "VIUDO",
      ],
      tipo_estado_ficha_enum: ["BORRADOR", "INCOMPLETO", "VALIDO"],
      tipo_estado_liquidacion_enum: [
        "BORRADOR",
        "PROCESADA",
        "APROBADA",
        "PAGADA",
        "ANULADA",
      ],
      tipo_estado_persona_enum: [
        "BORRADOR",
        "EN_PROCESO",
        "ACTIVO",
        "SUSPENDIDO",
        "INACTIVO",
        "DESVINCULADO",
        "BLOQUEADO",
      ],
      tipo_gratificacion_enum: ["LEGAL_ART_47", "LEGAL_ART_50", "VOLUNTARIA"],
      tipo_mov_vacaciones_enum: [
        "ACUMULADO",
        "USADO",
        "BONIFICADO",
        "CORREGIDO",
      ],
      tipo_prevision_enum: ["AFP", "IPS", "NINGUNA"],
      tipo_salud_enum: ["FONASA", "ISAPRE"],
      tipo_severidad_validacion_enum: ["BLOQUEANTE", "ADVERTENCIA", "CRITICO"],
    },
  },
} as const
