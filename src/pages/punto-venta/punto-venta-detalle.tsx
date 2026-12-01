import dayjs from 'dayjs';
import { Helmet } from 'react-helmet-async';
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Marker, Geography, Geographies, ComposableMap } from 'react-simple-maps';

import { useTheme } from '@mui/material/styles';
import CardHeader from '@mui/material/CardHeader';
import { Box, Card, Chip, Grid, Paper, Button, Divider, Typography, CircularProgress } from '@mui/material';

import geoData from 'src/utils/states.json';
import { fNumber } from 'src/utils/format-number';
import { getDashboardVersion } from 'src/utils/permissions';
import { isPressureProductType } from 'src/utils/product-types';
import {
  pvDetalleLog,
  logV1MetricsRow,
  logTuyaProductStatus,
} from 'src/utils/punto-venta-detalle-debug';
import {
  toMetricRange,
  toDisplayScalar,
  safeDisplayText,
  normalizeV1ClientMetrics,
  matchV1MetricsRowForCliente,
} from 'src/utils/safe-display-text';

import { get } from 'src/api/axiosHelper';
import { CONFIG } from 'src/config-global';

import { Chart, useChart } from 'src/components/chart';

import { ExportReportButton } from './export-button';
import { PressureGauge } from '../charts/pressure-gauge';
import {
  isHistoricoCustomReady,
  type TuyaHistoricoRange,
  type HistoricoCustomWindow,
  TuyaHistoricoPeriodSelector,
  buildTuyaHistoricoQueryParams,
} from './tuya-detalle-charts';

import type { MetricsData } from '../types';

export { toMetricRange, toDisplayScalar, safeDisplayText };

function getStatusValue(status: unknown, code: string): unknown {
  if (!Array.isArray(status)) return null;
  return status.find((s: any) => s.code === code)?.value ?? null;
}

function statusNumber(status: unknown, code: string): number | null {
  const raw = getStatusValue(status, code);
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function statusFlag(status: unknown, code: string): boolean {
  const raw = getStatusValue(status, code);
  return raw === true || raw === 1 || raw === '1' || raw === 'true';
}

function isPressureChainProduct(product: any): boolean {
  return product?.product_type === 'PressureChain' || getStatusValue(product?.status, 'presion_1') != null;
}

function PressureChainCard({ product }: { product: any }) {
  const status = product?.status;
  const chainOk = statusFlag(status, 'cadena_ok') || statusFlag(status, 'relay_state');
  const lastStage = statusNumber(status, 'cadena_etapa');
  const stages = [1, 2, 3, 4].map((n) => ({
    n,
    psi: statusNumber(status, `presion_${n}`),
    threshold: statusNumber(status, `umbral_${n}`),
    connected: getStatusValue(status, `conectado_${n}`) == null ? true : statusFlag(status, `conectado_${n}`),
    passed: statusFlag(status, `etapa_${n}`),
  }));

  let summary = 'La señal no sale del sensor 1';
  if (chainOk) summary = 'La señal recorrió las 4 etapas';
  else if (lastStage && lastStage > 0) summary = `La señal llega hasta el sensor ${lastStage}`;

  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 'medium' }}>
          {safeDisplayText(product?.name, 'Validador en serie')}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Chip size="small" label={chainOk ? 'Cadena completa' : 'Cadena cortada'} color={chainOk ? 'success' : 'warning'} />
          <Chip size="small" label={product?.online ? 'Online' : 'Offline'} color={product?.online ? 'success' : 'error'} />
        </Box>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {summary}
      </Typography>
      {stages.map((stage, index) => {
        const armed = stage.n === 1 || stages[index - 1].passed;
        let label = 'En espera';
        let color: 'success' | 'error' | 'warning' | 'default' = 'default';
        if (!armed) {
          label = 'En espera';
        } else if (!stage.connected) {
          label = 'Sin sensor';
          color = 'warning';
        } else if (stage.passed) {
          label = 'Pasa';
          color = 'success';
        } else {
          label = 'Corta';
          color = 'error';
        }

        return (
          <Box key={stage.n} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 0.75 }}>
            <Typography sx={{ width: 76 }}>Sensor {stage.n}</Typography>
            <Typography sx={{ width: 88, fontVariantNumeric: 'tabular-nums' }}>
              {stage.psi == null ? 'N/A' : `${Math.round(stage.psi)} PSI`}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ width: 96 }}>
              {stage.threshold == null ? '' : `mín ${Math.round(stage.threshold)}`}
            </Typography>
            <Chip size="small" label={label} color={color} variant={stage.passed ? 'filled' : 'outlined'} />
            {index < stages.length - 1 && (
              <Typography color={stage.passed ? 'success.main' : 'text.disabled'}>→</Typography>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

export function prepareChartDataTuya(puntoData: any, setChartDataNiveles: any) {
  const productos = puntoData?.productos || [];
  const niveles = productos.filter((p: any) => p.product_type === 'Nivel');
  if (niveles.length === 0) {
    setChartDataNiveles(null);
    return;
  }
  // // Categorías (nombres de los tanques)
  // const categories = niveles.map((nivel: any) => nivel.name);
  // const nivelesData = niveles.map((nivel: any) =>
  //   nivel.status.find((s: any) => s.code === 'liquid_level_percent')?.value || 0
  // );
  // const profundidadData = niveles.map((nivel: any) =>
  //   nivel.status.find((s: any) => s.code === 'liquid_depth')?.value || 0
  // );
  // const chartData = {
  //   categories,
  //   series: [
  //     {
  //       name: 'Nivel (%)',
  //       data: nivelesData,
  //     },
  //     {
  //       name: 'Profundidad (cm)',
  //       data: profundidadData,
  //     },
  //   ],
  // };
  // setChartDataNiveles(chartData);


  // Preparar datos históricos: un punto por hora (último valor de cada hora)
  const chartDataArray = niveles
    .filter((nivel: any) => {
      const hasHistorico = nivel.historico &&
                          nivel.historico.hours_with_data &&
                          Array.isArray(nivel.historico.hours_with_data) &&
                          nivel.historico.hours_with_data.length > 0;
      return hasHistorico;
    })
    .map((nivel: any) => {
      const historico = nivel.historico || {};
      const hoursWithData = historico.hours_with_data || [];

      // Un valor por hora: último valor de cada hora (estadisticas.liquid_level_percent_promedio)
      const horasOrdenadas = [...hoursWithData].sort((a: any, b: any) => {
        const horaA = a.hora || '00:00';
        const horaB = b.hora || '00:00';
        return horaA.localeCompare(horaB);
      });
      const categories = horasOrdenadas.map((h: any) => h.hora || '');
      const nivelPercentData = horasOrdenadas.map((h: any) => {
        const value = Number(h.estadisticas?.liquid_level_percent_promedio) ?? 0;
        return Math.max(0, Math.min(100, value));
      });

      const valorActual = nivel.status?.find((s: any) => s.code === 'liquid_level_percent')?.value ?? null;

      return {
        nivelId: nivel._id ?? nivel.id,
        nivelName: safeDisplayText(nivel.name, 'Nivel'),
        categories,
        series: [
          {
            name: 'Nivel (%)',
            data: nivelPercentData,
          },
        ],
        estadisticas: {
          valorActual: valorActual !== null && valorActual !== undefined ? Number(valorActual) : null,
        },
      };
    });

  const result = chartDataArray.length > 0 ? chartDataArray : null;
  setChartDataNiveles(result);
}

async function fetchMetrics(clienteId: string, setMetrics: any) {
  try {
    pvDetalleLog('V1 /metrics fetch start (V1 detalle)', { clienteId });
    const metricsResponse = await get<MetricsData[]>(`/metrics`, { cliente: clienteId });
    const list = Array.isArray(metricsResponse) ? metricsResponse : (metricsResponse as any)?.data ?? [];
    logV1MetricsRow('V1 detalle /metrics response', matchV1MetricsRowForCliente(list, String(clienteId)));
    const normalized = normalizeV1ClientMetrics(matchV1MetricsRowForCliente(list, String(clienteId))) ?? null;
    pvDetalleLog('V1 /metrics normalized (V1 detalle)', { normalized });
    setMetrics(normalized);
  } catch (err) {
    console.warn('[PVDetalle] V1 /metrics fetch failed (V1 detalle)', { clienteId, err });
    setMetrics(null);
  }
}

export default function PuntoVentaDetalle() {
  const { id } = useParams<{ id: string }>();
  const [punto, setPunto] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [chartDataNiveles, setChartDataNiveles] = useState<any>(null);
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [historicoRange, setHistoricoRange] = useState<TuyaHistoricoRange>('24h');
  const [historicoCustom, setHistoricoCustom] = useState<HistoricoCustomWindow>({
    start: dayjs().subtract(3, 'day').startOf('day'),
    end: dayjs(),
  });

  useEffect(() => {
    if (!isHistoricoCustomReady(historicoRange, historicoCustom)) return undefined;

    const fetchPuntoVentaDetails = async () => {
      try {
        const qs = buildTuyaHistoricoQueryParams(historicoRange, historicoCustom, {
          rangeKey: 'historicoRange',
        });
        const response = await get<any>(`/puntoVentas/${id}?${qs}`);
        setPunto(response);
        prepareChartDataTuya(response, setChartDataNiveles);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching punto venta details:', error);
        setLoading(false);
      }
    };
    fetchPuntoVentaDetails();
    const interval = setInterval(() => {
      fetchPuntoVentaDetails();
    }, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, [id, historicoRange, historicoCustom]);

  useEffect(() => {
    const clienteId = punto?.cliente?._id;
    if (clienteId) fetchMetrics(clienteId, setMetrics);
  }, [punto?.cliente?._id]);

  if (loading || !punto) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  const productos = punto?.productos || [];

  const niveles = productos.filter((p: any) => p.product_type === 'Nivel');
  const osmosis = productos.filter((p: any) => p.product_type === 'Osmosis');
  const presion = productos.filter((p: any) => isPressureProductType(p.product_type));

  return (
    <>
      <Helmet>
        <title>{`Detalle Punto de Venta - ${CONFIG.appName}`}</title>
      </Helmet>
      <Box sx={{ p: 3 }}>
        <Button
          variant="outlined"
          color="primary"
          component="a"
          href={getDashboardVersion() === 'v1' ? '/v1/PuntoVenta' : '/PuntoVenta'}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 1,
            padding: '8px 16px',
            borderRadius: '4px',
            textDecoration: 'none',
            '&:hover': {
              backgroundColor: 'primary.light',
              color: 'white',
            },
          }}
        >
          Volver a Puntos de Venta
        </Button>
        <Divider sx={{ borderStyle: 'dashed', my: 2 }} />

        {/* Sección: Datos generales con Mapa */}
        <DatosGenerales punto={punto} />
      
        <Divider sx={{ borderStyle: 'dashed', my: 3 }} />

        <Grid container spacing={2}>
          {/* Sección Izquierda: Presión + Osmosis */}
          <Grid item xs={12} md={12} lg={5}>
            <PresionOsmosisSection presion={presion} osmosis={osmosis} />
          </Grid>

          {/* Sección Derecha: Exportar Reportes + Niveles con Gráficas */}
          <Grid item xs={12} md={12} lg={7}>
            {/* Sección de Exportar Reportes */}
            <Box sx={{ mb: 3 }}>
              <Card variant="outlined" sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>
                  Exportar Reportes
                </Typography>
                <Divider sx={{ mb: 2 }} />
                {/* Reporte Mensual: todo el punto de venta (todos los productos) */}
                <ExportReportButton
                  puntoVentaId={typeof punto._id === 'string' ? punto._id : (punto._id?.toString?.() ?? id)}
                      puntoVentaName={safeDisplayText(punto.name, 'Punto de Venta')}
                />
                {/* Reporte Completo: por cada producto osmosis */}
                {osmosis.length > 0 && (
                  <>
                    <Divider sx={{ my: 2 }} />
                    {osmosis.map((producto: any) => (
                      <Box key={producto._id} sx={{ mb: 2 }}>
                        <ExportReportButton product={producto} />
                      </Box>
                    ))}
                  </>
                )}
              </Card>
            </Box>
            <TuyaNivelSection
              niveles={niveles}
              chartDataNiveles={chartDataNiveles}
              osmosis={osmosis}
              metrics={metrics}
              historicoRange={historicoRange}
              onHistoricoRangeChange={setHistoricoRange}
              historicoCustom={historicoCustom}
              onHistoricoCustomChange={setHistoricoCustom}
            />
          </Grid>
        </Grid>
      </Box>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 🧱 Sección 1: Presión + Osmosis */
/* -------------------------------------------------------------------------- */

export function PresionOsmosisSection({ presion, osmosis }: any) {
  return (
    <Box>
      {/* 🔹 Sistemas de Osmosis */}
      {osmosis.map((p: any) => {
        const tds = toDisplayScalar(getStatusValue(p.status, 'tds_out'));
        const volumeProd = toDisplayScalar(getStatusValue(p.status, 'flowrate_total_1'));
        const volumeReject = toDisplayScalar(getStatusValue(p.status, 'flowrate_total_2'));
        const flowRate = toDisplayScalar(getStatusValue(p.status, 'flowrate_speed_1'));
        const rejectFlow = toDisplayScalar(getStatusValue(p.status, 'flowrate_speed_2'));
        const temp = toDisplayScalar(getStatusValue(p.status, 'temperature'));
        const filter1 = toDisplayScalar(getStatusValue(p.status, 'filter_element_1'));
        const filter2 = toDisplayScalar(getStatusValue(p.status, 'filter_element_2'));
        const filter3 = toDisplayScalar(getStatusValue(p.status, 'filter_element_3'));
        const filter4 = toDisplayScalar(getStatusValue(p.status, 'filter_element_4'));
        const filter5 = getStatusValue(p.status, 'filter_element_5');
        const filter5Display = filter5 !== null && filter5 !== undefined ? toDisplayScalar(filter5) : undefined;

        return (
          <Box key={p._id} sx={{ mb: 2 }}>
            {/* Card principal con información del equipo */}
            <Card variant="outlined" sx={{ p: 2, mb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  {p.icon ? (
                    <img
                      src={`${CONFIG.ICON_URL}/${safeDisplayText(p.icon, '')}`}
                      alt={safeDisplayText(p.name, 'Osmosis')}
                      style={{ width: '50px', height: '50px', marginRight: '12px' }}
                    />
                  ) : (
                    <Box
                      sx={{
                        width: 50,
                        height: 50,
                        mr: 1.5,
                        borderRadius: 1,
                        bgcolor: 'background.neutral',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        typography: 'caption',
                        color: 'text.secondary',
                      }}
                    >
                      RO
                    </Box>
                  )}
                  <Typography variant="h6">{safeDisplayText(p.name, 'Osmosis')}</Typography>
                </Box>
                <Chip
                  label={p.online ? 'Online' : 'Offline'}
                  color={p.online ? 'success' : 'error'}
                  size="small"
                />
              </Box>
              <Divider sx={{ mb: 2 }} />

              {/* Datos principales en Grid */}
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">
                    TDS
                  </Typography>
                  <Typography variant="h6">
                    {tds} <Typography component="span" variant="caption">ppm</Typography>
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">
                    Temperatura
                  </Typography>
                  <Typography variant="h6">
                    {temp} <Typography component="span" variant="caption">°C</Typography>
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">
                    Vol. Total Prod.
                  </Typography>
                  <Typography variant="h6">
                    {volumeProd} <Typography component="span" variant="caption">L</Typography>
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">
                    Vol. Rechazo
                  </Typography>
                  <Typography variant="h6">
                    {volumeReject} <Typography component="span" variant="caption">L</Typography>
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">
                    Flujo Caudal
                  </Typography>
                  <Typography variant="h6">
                    {flowRate} <Typography component="span" variant="caption">L/min</Typography>
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="text.secondary">
                    Flujo Rechazo
                  </Typography>
                  <Typography variant="h6">
                    {rejectFlow} <Typography component="span" variant="caption">L/min</Typography>
                  </Typography>
                </Grid>
                {(() => {
                  const rules = Array.isArray(p.tuya_logs_routine_config?.custom_rules)
                    ? p.tuya_logs_routine_config.custom_rules
                    : [];
                  const labels =
                    p.historico?.product?.custom_field_labels ||
                    Object.fromEntries(
                      rules
                        .filter((r: any) => r?.db_column === 'campo_personalizado_1' || r?.db_column === 'campo_personalizado_2')
                        .map((r: any) => [r.db_column, r.name || r.store_as || r.db_column])
                    );
                  const hours = p.historico?.hours_with_data;
                  const lastStats =
                    Array.isArray(hours) && hours.length
                      ? hours[hours.length - 1]?.estadisticas
                      : null;
                  const c1 =
                    lastStats?.campo_personalizado_1_ultimo ??
                    lastStats?.campo_personalizado_1_promedio;
                  const c2 =
                    lastStats?.campo_personalizado_2_ultimo ??
                    lastStats?.campo_personalizado_2_promedio;
                  if (c1 == null && c2 == null) return null;
                  return (
                    <>
                      {c1 != null && (
                        <Grid item xs={6}>
                          <Typography variant="body2" color="text.secondary">
                            {labels.campo_personalizado_1 || 'Campo personalizado 1'}
                          </Typography>
                          <Typography variant="h6">{toDisplayScalar(c1)}</Typography>
                        </Grid>
                      )}
                      {c2 != null && (
                        <Grid item xs={6}>
                          <Typography variant="body2" color="text.secondary">
                            {labels.campo_personalizado_2 || 'Campo personalizado 2'}
                          </Typography>
                          <Typography variant="h6">{toDisplayScalar(c2)}</Typography>
                        </Grid>
                      )}
                    </>
                  );
                })()}
              </Grid>
            </Card>

            {/* Card de filtros */}
            <Card variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                Estado de Filtros
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <Grid container spacing={1.5}>
                <Grid item xs={6} sm={4}>
                  <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      F. Sedimentos
                    </Typography>
                    <Typography variant="body2" fontWeight="bold">
                      {filter1} H
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={4}>
                  <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      F. Carbon Gran.
                    </Typography>
                    <Typography variant="body2" fontWeight="bold">
                      {filter2} H
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={4}>
                  <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      F. Carbon Bloque
                    </Typography>
                    <Typography variant="body2" fontWeight="bold">
                      {filter3} H
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={4}>
                  <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      Membrana
                    </Typography>
                    <Typography variant="body2" fontWeight="bold">
                      {filter4} H
                    </Typography>
                  </Box>
                </Grid>
                {filter5Display !== undefined && (
                  <Grid item xs={6} sm={4}>
                    <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center' }}>
                      <Typography variant="caption" color="text.secondary">
                        Filtro 5
                      </Typography>
                      <Typography variant="body2" fontWeight="bold">
                        {filter5Display} H
                      </Typography>
                    </Box>
                  </Grid>
                )}
              </Grid>
            </Card>
          </Box>
        );
      })}

      {/* 🔹 Medidores de Presión */}
      {presion.length > 0 && (
        <Box sx={{ mt: 2 }}>
          <Card variant="outlined" sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom sx={{ mb: 2 }}>
            Sensores de Presión
          </Typography>
          {presion.map((p: any) => {
            if (isPressureChainProduct(p)) {
              return <PressureChainCard key={p._id || p.id} product={p} />;
            }
            const presInValue = p.status.find((s: any) => s.code === 'presion_in')?.value;
            const presOutValue = p.status.find((s: any) => s.code === 'presion_out')?.value;
            
            // Convertir a número solo si el valor existe y es válido
            const presIn = presInValue !== null && presInValue !== undefined && presInValue !== '' 
              ? Number(presInValue) 
              : null;
            const presOut = presOutValue !== null && presOutValue !== undefined && presOutValue !== '' 
              ? Number(presOutValue) 
              : null;
            
            return (
              <Box key={p._id} sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'medium' }}>
                    {safeDisplayText(p.name, 'Presión')}
                  </Typography>
                  <Chip 
                    label={p.online ? 'Online' : 'Offline'}
                    color={p.online ? 'success' : 'error'}
                    size="small"
                  />
                </Box>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ bgcolor: 'background.neutral', borderRadius: 1, p: 1, mb: 1 }}>
                      {presIn !== null ? (
                        <PressureGauge
                          value={presIn}
                          maxValue={150}
                          unit="PSI"
                          label="Presión Entrada"
                          color="#3b82f6"
                        />
                      ) : (
                        <Box sx={{ p: 2, textAlign: 'center' }}>
                          <Typography variant="h6" color="text.secondary">
                            Presión Entrada
                          </Typography>
                          <Typography variant="body1" color="text.secondary" sx={{ mt: 1 }}>
                            N/A
                          </Typography>
                        </Box>
                      )}
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ bgcolor: 'background.neutral', borderRadius: 1, p: 1, mb: 1 }}>
                      {presOut !== null ? (
                        <PressureGauge
                          value={presOut}
                          maxValue={150}
                          unit="PSI"
                          label="Presión Salida"
                          color="#8b5cf6"
                        />
                      ) : (
                        <Box sx={{ p: 2, textAlign: 'center' }}>
                          <Typography variant="h6" color="text.secondary">
                            Presión Salida
                          </Typography>
                          <Typography variant="body1" color="text.secondary" sx={{ mt: 1 }}>
                            N/A
                          </Typography>
                        </Box>
                      )}
                    </Box>
                  </Grid>
                </Grid>
              </Box>
            );
          })}
          </Card>
        </Box>
      )}
    </Box>
  );
}

/* -------------------------------------------------------------------------- */
/* 🧱 Sección 2: Datos Generales con Mapa */
/* -------------------------------------------------------------------------- */

function DatosGenerales({ punto }: any) {
  const geoStates = JSON.parse(JSON.stringify(geoData));
  
  // Obtener coordenadas y estado del punto de venta
  const lat = punto.city?.lat || 19.4326;
  const lon = punto.city?.lon || -99.1332;
  const stateName = punto.city?.state;
  
  // Encontrar el estado en el GeoJSON
  const geoState = geoStates.features.find((geo: any) => geo.properties.state_name === stateName);
  
  // Calcular el centro del estado
  let centerCoordinates: [number, number] = [lon, lat];
  let scale = 3000;
  
  if (geoState) {
    const { coordinates } = geoState.geometry;
    let centerX = 0;
    let centerY = 0;
    let totalPoints = 0;

    const extractCoordinates = (coords: any) => {
      if (Array.isArray(coords[0])) {
        coords[0].forEach((point: any) => {
          centerX += point[0];
          centerY += point[1];
          totalPoints += 1;
        });
      } else {
        coords.forEach((polygon: any) => {
          polygon.forEach((point: any) => {
            centerX += point[0];
            centerY += point[1];
            totalPoints += 1;
          });
        });
      }
    };

    extractCoordinates(coordinates);
    
    const calculatedCenter: [number, number] = [centerX / totalPoints, centerY / totalPoints];
    
    // Usar el centro calculado si es válido, sino usar coordenadas de la ciudad
    if (!calculatedCenter.some(coord => Number.isNaN(coord))) {
      centerCoordinates = calculatedCenter;
    }
    
    // Ajustar scale según el estado (algunos estados son más grandes)
    const stateScales: { [key: string]: number } = {
      "Chihuahua": 2200,
      "Sonora": 2200,
      "Coahuila": 2200,
      "Durango": 2400,
      "Baja California": 2800,
      "Baja California Sur": 2600,
      "Tamaulipas": 2400,
      "Veracruz": 2600,
      "Oaxaca": 2800,
      "Chiapas": 2800,
      "Jalisco": 3200,
      "Nuevo León": 3400,
      "Guanajuato": 3600,
      "Michoacán": 2800,
    };
    
    scale = stateScales[stateName] || 3000;
  }
  
  // Preparar el JSON del estado para el mapa
  const stateGeoJson = geoState ? {
    "type": "FeatureCollection",
    "crs": { "type": "name", "properties": { "name": "urn:ogc:def:crs:OGC:1.3:CRS84" } },
    "features": [geoState]
  } : null;

  return (
    <Paper sx={{ p: 3, mb: 4 }}>
      <Typography variant="h5" gutterBottom fontWeight="bold">
        {safeDisplayText(punto.name, 'Punto de Venta')}
      </Typography>
      <Divider sx={{ mb: 3 }} />
      
      <Grid container spacing={3}>
        {/* Información General - Lado Izquierdo */}
        <Grid item xs={12} md={6}>
          <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box>
              <Typography variant="overline" color="text.secondary" fontSize="0.75rem">
                Cliente
              </Typography>
              <Typography variant="h6" fontWeight="medium">
                {safeDisplayText(punto.cliente?.name, 'N/A')}
              </Typography>
            </Box>

            <Box>
              <Typography variant="overline" color="text.secondary" fontSize="0.75rem">
                Ubicación
              </Typography>
              <Typography variant="body1" fontWeight="medium">
                {safeDisplayText(punto.city?.city)}, {safeDisplayText(punto.city?.state)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Lat: {lat.toFixed(4)}, Lon: {lon.toFixed(4)}
              </Typography>
            </Box>

            <Box>
              <Typography variant="overline" color="text.secondary" fontSize="0.75rem">
                Estado del Sistema
              </Typography>
              <Box sx={{ mt: 1 }}>
                <Chip
                  label={punto.online ? 'En Línea' : 'Offline'}
                  color={punto.online ? 'success' : 'error'}
                  size="medium"
                  sx={{ fontWeight: 'bold' }}
                />
              </Box>
            </Box>

            <Box>
              <Typography variant="overline" color="text.secondary" fontSize="0.75rem">
                Productos Instalados
              </Typography>
              <Typography variant="h4" color="primary" fontWeight="bold">
                {punto.productos?.length || 0}
              </Typography>
            </Box>
          </Box>
        </Grid>

        {/* Mapa - Lado Derecho */}
        <Grid item xs={12} md={6}>
          <Paper 
            elevation={0} 
            sx={{ 
              bgcolor: 'background.neutral', 
              borderRadius: 2,
              overflow: 'hidden',
              height: '350px',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center'
            }}
          >
            {stateGeoJson ? (
              <Box sx={{ width: '100%', height: '100%' }}>
                <ComposableMap
                  projection="geoMercator"
                  projectionConfig={{ 
                    scale,
                    center: centerCoordinates
                  }}
                  width={500}
                  height={350}
                  style={{ width: '100%', height: '100%' }}
                >
                  <Geographies geography={stateGeoJson}>
                    {({ geographies }) =>
                      geographies.map((geo) => (
                        <Geography
                          key={geo.rsmKey}
                          geography={geo}
                          fill="#a7c5ec"
                          stroke="#1877f2"
                          strokeWidth={0.8}
                          style={{
                            default: { outline: 'none' },
                            hover: { outline: 'none' },
                            pressed: { outline: 'none' },
                          }}
                        />
                      ))
                    }
                  </Geographies>
                  
                  {/* Marcador del punto de venta */}
                  <Marker coordinates={[lon, lat]}>
                    <circle r={6} fill="#ef4444" stroke="#fff" strokeWidth={2} />
                    <text
                      textAnchor="middle"
                      y={-12}
                      fontSize="10"
                      fontFamily="Arial"
                      fontWeight="bold"
                      fill="#1f2937"
                    >
                      {safeDisplayText(punto.city?.city)}
                    </text>
                  </Marker>
                </ComposableMap>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Mapa no disponible
              </Typography>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Paper>
  );
}

/* -------------------------------------------------------------------------- */
/* 🧱 Componente: Gráfica Histórica de Niveles */
/* -------------------------------------------------------------------------- */

function NivelHistoricoChart({ nivelName, chart }: { nivelName: string; chart: any }) {
  const theme = useTheme();

  console.log('NivelHistoricoChart - nivelName:', nivelName, 'chart:', chart);

  // Los hooks deben llamarse antes de cualquier early return
  const hasData = chart && chart.categories && chart.categories.length > 0 && chart.series && chart.series.length > 0;
  
  const chartOptions = useChart({
    chart: {
      type: 'line',
      toolbar: { show: false },
      zoom: { enabled: false },
    },
    colors: [theme.palette.primary.main],
    stroke: {
      width: 2,
      curve: 'smooth',
    },
    markers: {
      size: 4,
      strokeWidth: 2,
      hover: {
        size: 6,
      },
    },
    xaxis: {
      categories: chart?.categories || [],
      labels: {
        rotate: -45,
        rotateAlways: false,
        style: {
          fontSize: '11px',
        },
      },
    },
    yaxis: {
      title: {
        text: 'Nivel (%)',
      },
      min: 0,
      max: 100,
    },
    tooltip: {
      shared: true,
      intersect: false,
      y: {
        formatter: (value: number) => fNumber(value),
        title: {
          formatter: (seriesName: string) => `${seriesName}: `,
        },
      },
    },
    legend: {
      position: 'top',
      horizontalAlign: 'right',
    },
    grid: {
      strokeDashArray: 3,
    },
  });

  // Preparar series (solo una serie ahora)
  const seriesWithYaxis = chart?.series || [];

  // Validar que hay datos después de preparar las opciones del chart
  if (!hasData) {
    return (
      <Card variant="outlined" sx={{ mb: 3, p: 2 }}>
        <CardHeader
          title={`Histórico de ${nivelName}`}
          subheader="No hay datos históricos disponibles"
        />
      </Card>
    );
  }

  // Obtener el valor actual del producto
  const valorActual = chart?.estadisticas?.valorActual;

  return (
    <Card variant="outlined" sx={{ mb: 3, p: 2 }}>
      <CardHeader
        title={`Histórico de ${nivelName}`}
        subheader={valorActual !== null && valorActual !== undefined 
          ? `Valor actual: ${valorActual}%`
          : 'Valor actual: N/A'}
      />
      <Divider sx={{ mb: 2 }} />
      <Chart
        type="line"
        series={seriesWithYaxis}
        options={chartOptions}
        height={350}
        sx={{ py: 2 }}
      />
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* 🧱 Tuya osmosis metrics (V1-style ranges) */
/* -------------------------------------------------------------------------- */

export function TuyaOsmosisMetricsSection({ osmosis = [], metrics = null }: { osmosis?: any[]; metrics?: MetricsData | null }) {
  useEffect(() => {
    if (!osmosis?.length) return;
    pvDetalleLog('TuyaOsmosisMetricsSection render', {
      osmosisCount: osmosis.length,
      metrics,
      tds_range: metrics?.tds_range,
      production_volume_range: metrics?.production_volume_range,
    });
    logTuyaProductStatus('TuyaOsmosisMetricsSection', osmosis);
  }, [osmosis, metrics]);

  if (!osmosis?.length) return null;

  return (
    <Box sx={{ mt: 4 }}>
      <Divider sx={{ mb: 2 }} />
      {osmosis.map((producto: any) => {
        const getNumber = (code: string) => {
          const v = getStatusValue(producto.status, code);
          const scalar = toDisplayScalar(v, 0);
          const n = Number(scalar);
          return Number.isNaN(n) ? 0 : n;
        };
        const flowProd = getNumber('flowrate_speed_1');
        const flowReject = getNumber('flowrate_speed_2');
        const tds = getNumber('tds_out');
        const volProd = getNumber('flowrate_total_1');
        const volReject = getNumber('flowrate_total_2');
        const tdsRange = toMetricRange(metrics?.tds_range);
        const prodRange = toMetricRange(metrics?.production_volume_range);
        const rejectRange = toMetricRange(metrics?.rejected_volume_range);

        const eficiencia = (flowProd + flowReject) > 0
          ? `${((flowProd / (flowProd + flowReject)) * 100).toFixed(2)}%`
          : 'N/A';
        const tdsEnRango = (tdsRange !== 'N/A' && tds > 0) ? (tds <= tdsRange ? 'Sí' : 'No') : 'N/A';
        const prodEnRango = (prodRange !== 'N/A' && volProd > 0) ? (volProd <= prodRange ? 'Sí' : 'No') : 'N/A';
        const rechEnRango = (rejectRange !== 'N/A' && volReject > 0) ? (volReject <= rejectRange ? 'Sí' : 'No') : 'N/A';

        return (
          <Card key={producto._id ?? producto.id} variant="outlined" sx={{ mb: 2, p: 2 }}>
            <Typography variant="subtitle1" sx={{ mb: 2, textAlign: 'center' }}>
              Metricas de {safeDisplayText(producto.name, 'Osmosis')}
            </Typography>
            <Grid container spacing={1.5}>
              <Grid item xs={6} sm={3}>
                <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center', minHeight: 70, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>
                    Eficiencia
                  </Typography>
                  <Typography variant="body1" fontWeight="bold" color="primary">
                    {eficiencia}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center', minHeight: 70, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>
                    TDS en rango
                  </Typography>
                  <Chip label={tdsEnRango} color={tdsEnRango === 'Sí' ? 'success' : tdsEnRango === 'No' ? 'error' : 'default'} size="small" sx={{ mt: 0 }} />
                  <Typography variant="caption">{tdsRange !== 'N/A' ? `(Máx: ${tdsRange})` : null}</Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center', minHeight: 70, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>
                    Producción en rango
                  </Typography>
                  <Chip label={prodEnRango} color={prodEnRango === 'Sí' ? 'success' : prodEnRango === 'No' ? 'error' : 'default'} size="small" sx={{ mt: 0 }} />
                  <Typography variant="caption">{prodRange !== 'N/A' ? `(Máx: ${prodRange})` : null}</Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ p: 1, bgcolor: 'background.neutral', borderRadius: 1, textAlign: 'center', minHeight: 70, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>
                    Rechazo en rango
                  </Typography>
                  <Chip label={rechEnRango} color={rechEnRango === 'Sí' ? 'success' : rechEnRango === 'No' ? 'error' : 'default'} size="small" sx={{ mt: 0 }} />
                  <Typography variant="caption">{rejectRange !== 'N/A' ? `(Máx: ${rejectRange})` : null}</Typography>
                </Box>
              </Grid>
            </Grid>
          </Card>
        );
      })}
    </Box>
  );
}

/* -------------------------------------------------------------------------- */
/* 🧱 Sección 3: Niveles */
/* -------------------------------------------------------------------------- */

export function TuyaNivelSection({
  niveles,
  chartDataNiveles,
  osmosis = [],
  metrics = null,
  historicoRange = '24h',
  onHistoricoRangeChange,
  historicoCustom,
  onHistoricoCustomChange,
  hidePeriodSelector = false,
}: any) {
  const metricsSection = <TuyaOsmosisMetricsSection osmosis={osmosis} metrics={metrics} />;

  if (niveles.length === 0) {
    return (
      <Box>
        <Card variant="outlined" sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            Niveles
          </Typography>
          <Divider sx={{ mb: 2 }} />
          <Typography variant="body2" color="text.secondary">
            No hay productos de tipo Nivel
          </Typography>
        </Card>
        {metricsSection}
      </Box>
    );
  }

  return (
    <Box>
      {!hidePeriodSelector && (
        <TuyaHistoricoPeriodSelector
          value={historicoRange}
          onChange={onHistoricoRangeChange}
          customWindow={historicoCustom}
          onCustomWindowChange={onHistoricoCustomChange}
        />
      )}
      {/* Card con información de todos los niveles - COMENTADO */}
      {/* <Card variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Typography variant="h6" gutterBottom>
          Niveles de Tanques
        </Typography>
        <Divider sx={{ mb: 2 }} />
        <Grid container spacing={2}>
          {niveles.map((p: any) => {
            const porcentaje = p.status.find(
              (s: any) => s.code === 'liquid_level_percent'
            )?.value;
            const estado = p.status.find(
              (s: any) => s.code === 'liquid_state'
            )?.value;
            const profundidad = p.status.find(
              (s: any) => s.code === 'liquid_depth'
            )?.value;
            
            // Capacidad máxima del tanque: 1100 litros
            const capacidadMaxima = 1100;
            // Calcular litros actuales basado en el porcentaje
            const litrosActuales = porcentaje !== null && porcentaje !== undefined
              ? ((Number(porcentaje) / 100) * capacidadMaxima).toFixed(2)
              : '-';

            return (
              <Grid item xs={12} sm={6} key={p._id}>
                <Box sx={{ p: 1.5, bgcolor: 'background.neutral', borderRadius: 1 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <Typography variant="subtitle2" gutterBottom>
                      {safeDisplayText(p.name, 'Nivel')}
                    </Typography>
                    <Chip
                      label={p.online ? 'Online' : 'Offline'}
                      color={p.online ? 'success' : 'error'}
                      size="small"
                    />
                  </Box>
                  <Typography variant="body2" sx={{ fontSize: '0.85rem' }}>
                    <strong>Estado:</strong> {safeDisplayText(estado, '-')}
                  </Typography>
                  <Typography variant="body2" sx={{ fontSize: '0.85rem' }}>
                    <strong>Nivel:</strong> {porcentaje ?? '-'}%
                  </Typography>
                  <Typography variant="body2" sx={{ fontSize: '0.85rem' }}>
                    <strong>Litros Actuales:</strong> {litrosActuales} L / {capacidadMaxima} L
                  </Typography>
                  <Typography variant="body2" sx={{ fontSize: '0.85rem' }}>
                    <strong>Profundidad:</strong> {profundidad ?? '-'} cm
                  </Typography>
                </Box>
              </Grid>
            );
          })}
        </Grid>
      </Card> */}

      {/* Gráficas históricas de niveles - Mostrar para cada nivel */}
      <Box>
        {niveles.map((nivel: any) => {
          // Buscar el chartData correspondiente a este nivel
          const chartData = chartDataNiveles?.find(
            (cd: any) => String(cd.nivelId) === String(nivel._id ?? nivel.id)
          );
          
          return (
            <NivelHistoricoChart
              key={nivel._id ?? nivel.id}
              nivelName={safeDisplayText(nivel.name, 'Nivel')}
              chart={chartData || null}
            />
          );
        })}
      </Box>

      {metricsSection}
    </Box>
  );
}
