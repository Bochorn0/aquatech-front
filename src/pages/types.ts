interface Status {
    code: string;
    value: any;  // Adjust this if you want more specific types for the value
  };

  /** Present on GET /products/:id when Osmosis row has a locked `_…` archive pair (bloqueo / fusión de histórico). */
  export type MergedVolumeBreakdown = {
    switched_at: number | null;
    old_device_id: string;
    live_device_id: string;
    before_merge: { production_liters: number; rejection_liters: number };
    /** Live Tuya counters only (post-fusión); null if Tuya no devolvió status en esta respuesta. */
    since_merge_live: { production_liters: number; rejection_liters: number } | null;
  };
  
  export type Product  = {
    id: string;
    name: string;
    city: string;
    state: string;
    product_type: string;
    cliente: Cliente;
    drive: string;
    online: boolean;
    icon: string;
    status: Status[];
  lat: number;
  lon: number;
  /** Unix timestamp (seconds). Tuya last update time. */
  update_time?: number;
  /** Unix timestamp (seconds). When device was last seen active (if set by API). */
  last_time_active?: number;
  /** Unix timestamp (seconds). Max of update_time and latest ProductLog with non-zero value; used for "Última vez actualizado". */
  last_updated_display?: number;
  /** When true, product is included in the Tuya logs routine (cron). Admin-configurable in Personalización > Productos rutina logs. */
  tuya_logs_routine_enabled?: boolean;
  /** Per-product field/rules config for fetchLogsRoutine. Null/undefined = defaults by product_type. */
  tuya_logs_routine_config?: {
    enabled_fields?: Record<string, { enabled?: boolean; db_column?: string | null; scale?: number }>;
    custom_rules?: unknown[];
  } | null;
  /** Device ids whose archived flow totals were folded into this row (bloqueo de equipos). Puede venir vacío en la fila viva tras sync aunque exista archivo `_…`. */
  merged_from_device_ids?: string[];
  /** Desglose volúmenes si hay fila `_…` enlazada al id vivo de Tuya (no depende de merged_from en la fila viva). */
  merged_volume_breakdown?: MergedVolumeBreakdown | null;
  // Allow dynamic properties (strings) to be added to a product object
  [key: string]: any;  // This allows any string as a key on the product object
}

  export type Sing = {
    _id?: string;
    name: string;
    user: string;
    email: string;
    password: string;
    role: string;
    token: string;
  }
  export type MetricsData = {
    tds_range: number;
    production_volume_range: number;
    rejected_volume_range: number;
    filter_only_online: boolean;
  }

  /** Explicit severity for rule evaluation; avoids label parsing. */
  export type RuleSeverity = 'normal' | 'preventivo' | 'critico';

  export type MetricRule = {
    min: number | null;
    max: number | null;
    color: string;
    label: string;
    /** Explicit severity: normal | preventivo | critico. Use this instead of inferring from label. */
    severity?: RuleSeverity;
    /** Custom alert message shown in dashboard when this rule matches (optional). */
    message?: string;
  };

  export type MetricCondition = {
    depends_on?: string;
    flujo_condition?: string;
    level_ranges?: MetricRule[];
    rules?: any[];
  };

  export type MetricAlert = {
    _id?: string;
    id?: string;
    metricId?: string;
    metric_id?: string;
    usuario: string;
    correo: string;
    celular?: string;
    celularAlert?: boolean;
    celular_alert?: boolean;
    dashboardAlert?: boolean;
    dashboard_alert?: boolean;
    emailAlert?: boolean;
    email_alert?: boolean;
    preventivo?: boolean;
    correctivo?: boolean;
    emailCooldownMinutes?: number;
    emailMaxPerDay?: number;
  };

  export type  Metric = {
    _id?: string;
    id?: string; // For PostgreSQL compatibility
    cliente?: string;
    clientId?: string; // For PostgreSQL compatibility
    client_name?: string;
    product_type?: string; // For v1 (MongoDB) compatibility
    punto_venta_id?: string; // For v2 (PostgreSQL)
    punto_venta_name?: string; // For v2 (PostgreSQL)
    // New configuration fields
    metric_name?: string;
    metric_type?: string;
    sensor_type?: string;
    sensor_unit?: string;
    rules?: MetricRule[];
    conditions?: MetricCondition;
    enabled?: boolean;
    read_only?: boolean;
    display_order?: number;
    // Legacy fields
    tds_range?: number;
    production_volume_range?: number;
    temperature_range?: number; // For v1 (MongoDB) compatibility
    rejected_volume_range?: number;
    flow_rate_speed_range?: number;
    active_time?: number;
    filter_only_online?: boolean; // For v1 (MongoDB) compatibility
    metrics_description?: string;
  }
  export type Cliente = {
    _id?: string;
    id?: string; // For PostgreSQL compatibility
    name: string;
    email: string;
    phone?: string;
    address: {
      street: string;
      city: string;
      state: string;
      zip: string;
      country: string;
      lat: string;
      lon: string;
    };
  }
  
  export type City = {
    _id?: string;
    id?: string; // For PostgreSQL compatibility
    state: string;
    city: string;
    lat: number;
    lon: number;
  }

  export type DisplayFields = {
    product: boolean;
    city: boolean;
    cliente: boolean;
    drive: boolean;
    status: boolean;
    tds: boolean;
    volumeTotal: boolean;
    volumeReject: boolean;
    flowRate: boolean;
    rejectFlow: boolean;
    sedimentFilter: boolean;
    granularCarbonFilter: boolean;
    blockCarbonFilter: boolean;
    oiMembrane: boolean;
    temperature: boolean;
  }
  
  export type MarkerType = {
    name: string;
    state: string;
    state_code: number;
    color: string;
    total: number;
    tdsEnRango: number;
    tdsFueraRango: number;
    enRangoProduccion: number;
    fueraRangoProduccion: number;
    totalOnline: number;
    totalEnRango: number;
    coordinates: [number, number];
  }
  export type StateProperties = {
    state_name: string;
    state_code: number;
    centroid: [number, number];
  }
  
  export type GeoJSONFeature = {
    type: string;
    properties: StateProperties;
    geometry: {
      type: string;
      coordinates: any;
    };
  }
  
  export type VisitData = {
    series: { label: string; value: number }[];
  }
  
  export type MexicoMapProps = {
    originProducts: Product[]; // Accepting the array of products as a prop
    currentMetrics: MetricsData;
  }

  export type DashboardMetrics = {
    title: string;
    series: { label: string; color: string; value: number, products: Product[] }[];
  };
  
  export type MetricCardProps = {
    title: string;
    value: string | number | object;
    unit?: string;
  }

  export type Log = {
  _id: string;
  flujo_produccion: number;
  flujo_rechazo: number;
  production_volume: number;
  rejected_volume: number;
  tds: number;
  createdAt: string;
  source: string;
  tiempo_fin: number;
  tiempo_inicio: number;
  date: string;
  }

  export type User = {
    _id: string;
    nombre: string;
    email: string;
    client_name: string;
    password?: string;
    role_id?: string;
    role_name: string;
    cliente?: string;
    client_id?: string; // Client reference (null/ALL = admin sees all)
    client_ids?: string[]; // Multiple client assignments
    clients?: Cliente[]; // Expanded assigned clients
    postgresClientId?: string;
    role: Role;
    verified: boolean;
    puesto: string;
    status: string;
    mqtt_zip_password?: string; // Contraseña para el ZIP del certificado MQTT
  }
  
  export type DashboardVersion = 'v1' | 'v2' | 'both';

  export type Role = {
    _id?: string;
    name: string;
    permissions?: string[]; // Array de rutas permitidas (ej: ['/', '/equipos', '/usuarios'])
    dashboardVersion?: DashboardVersion; // Landing dashboard: v1 (metrics by product), v2 (general metrics), both (user can switch)
  }

export interface Controller {
  _id: string;
  active_time: number;
  create_time: number;
  product_type: string;
  kfactor_tds: number;
  kfactor_flujo: number;
  id: string;
  device_id?: string;
  ip: string;
  cliente: string;
  product: string;
  online: boolean;
  icon?: string;
  city?: string;
  state?: string;
  drive?: string;
  lat?: string;
  lon?: string;
  model?: string;
  name: string;
  owner_id?: string;
  product_id?: string;
  product_name?: string;
  product_device_id?: string;
  sub?: boolean;
  time_zone?: string;
  restart?: boolean;               // reinicio remoto
  reset_pending?: boolean;         // indica que ESP32 debe reiniciarse
  flush_pending?: boolean; // indica que el esp32 debe forzar flush
  update_controller_time?: number;    // intervalo para actualizar datos
  ultima_actualizacion?: number;   // timestamp de la última actualización
  modo_reinicio?: string;          // "manual" | "programado"
  loop_time?: number;             // frecuencia del loop principal en ms o seg
  flush_time?: number;
  sensor_factor?: number;
  tipo_sensor?: string;
  rules?: ControllerRules | null;
}

export type ControllerFlowRole = 'gate' | 'chlorine' | 'calc' | 'read';

export interface ControllerFlowAlarm {
  enabled: boolean;
  min_lpm: number;
  max_lpm: number;
  margin_lpm: number;
  channel: PressureAlarmChannel;
  email?: string;
}

export interface ControllerFlowRule {
  name: string;
  origin: 'pin' | 'platform';
  role?: ControllerFlowRole;
  pin?: number;
  liters_per_pulse?: number;
  device_code?: string;
  alarm?: ControllerFlowAlarm;
}

export interface ControllerRelayRule {
  id: number;
  enabled: boolean;
  mode: 'manual' | 'and_inputs' | 'timer' | 'flow' | 'pressure' | 'diff' | 'off';
  on?: boolean;
  input_a?: number;
  input_b?: number;
  sensors?: number[];
  sensor_a?: number;
  sensor_b?: number;
  min_psi?: number;
  max_psi?: number;
  diff_psi?: number;
  hyst_psi?: number;
  meter?: number;
  min_lpm?: number;
  hyst_lpm?: number;
  interval_ms?: number;
  duration_ms?: number;
}

export type PressureAlarmChannel = 'portal' | 'email' | 'both';

export interface ControllerPressureSensorAlarm {
  sensor: number;
  enabled: boolean;
  min_psi: number;
  max_psi: number;
  margin_psi: number;
  /** 1 conserva la fórmula del equipo. Por encima sube la lectura en psi. */
  scale: number;
  channel: PressureAlarmChannel;
  email?: string;
}

export interface ControllerPressureAlarms {
  color_ok: string;
  color_warn: string;
  color_alarm: string;
  sensors: ControllerPressureSensorAlarm[];
}

export interface ControllerRules {
  input_active_low: boolean;
  description?: string;
  flows: ControllerFlowRule[];
  relays: ControllerRelayRule[];
  pressure_alarms: ControllerPressureAlarms;
}

export type PuntoVentaSourceType = 'mqtt' | 'tuya' | 'hybrid' | 'external';

export interface PuntosVenta {
    _id?: string;
    id?: string; // For PostgreSQL compatibility
    codigo_tienda?: string; // Required for v2.0 PostgreSQL (maps to code)
    code?: string; // Store code (alias for codigo_tienda)
    cliente: Cliente | string;
    client_name: string;
    city: City | string;
    city_name: String;
    name: String;
    productos: Product[] | string[];
    /** Punto coordinates (puntoventa V2); form may use string while editing */
    lat?: number | string | null;
    long?: number | string | null;
    /** When true, cron generates random sensor data for this punto. Source: puntoventa.dev_mode column only. */
    dev_mode?: boolean;
    /** Form/edit: used for PATCH body (API accepts camelCase) */
    devMode?: boolean;
    /** From API: true if sensor_latest has data within 5 min for this codigo_tienda */
    online?: boolean;
    /** From API: count of rows in puntoventasensors for this punto */
    sensors_count?: number;
    /** From API: last time sensor_latest was updated for this punto (ISO string) */
    last_reading_at?: string | null;
    /** From API: worst metric level — 'critico' | 'preventivo' | 'normal' */
    metric_status?: 'critico' | 'preventivo' | 'normal';
    /** Data origin: mqtt (default), tuya (Tuya products), hybrid */
    source_type?: PuntoVentaSourceType;
    /** Store layout. todo_en_uno shows five pressures, five flows and three relays. */
    product_type?: string | null;
    /** From API: count of linked Tuya products (via V1 shadow) */
    products_count?: number;
    /** From API: when metric_status is critico/preventivo, brief detail for tooltip (from punto or region metrics) */
    metric_status_detail?: {
      metric_name?: string | null;
      sensor_type?: string | null;
      value: number;
      hint?: string | null;
      /** Normal rule min from metric (compare value to expect). */
      normal_min?: number | null;
      /** Normal rule max from metric (compare value to expect). */
      normal_max?: number | null;
    } | null;
}