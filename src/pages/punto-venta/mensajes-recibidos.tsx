import type { Dayjs } from 'dayjs';

import dayjs from 'dayjs';
import { Fragment, useMemo, useState, useEffect } from 'react';

import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DateTimePicker, LocalizationProvider } from '@mui/x-date-pickers';
import {
  Box,
  Card,
  Chip,
  Table,
  Button,
  Collapse,
  MenuItem,
  TableRow,
  TextField,
  TableBody,
  TableCell,
  TableHead,
  Typography,
  IconButton,
  CardContent,
  TableContainer,
  TablePagination,
  CircularProgress,
} from '@mui/material';

import { get } from 'src/api/axiosHelperV2';

import { Iconify } from 'src/components/iconify';

type MensajeReading = {
  name?: string | null;
  type?: string | null;
  value?: number | string | null;
};

type MensajeItem = {
  id: number;
  timestamp?: string | null;
  received_at?: string | null;
  resource_id?: string | null;
  resource_type?: string | null;
  source?: string | null;
  readings: MensajeReading[];
  payload: Record<string, unknown>;
  has_original_payload?: boolean;
};

type MensajesResponse = {
  success: boolean;
  data?: {
    total: number;
    page: number;
    limit: number;
    sensor_types: string[];
    items: MensajeItem[];
  };
  message?: string;
};

const SENSOR_LABELS: Record<string, string> = {
  presion_in: 'Presión entrada',
  presion_2: 'Presión 2',
  presion_3: 'Presión 3',
  presion_4: 'Presión 4',
  presion_5: 'Presión 5',
  flujo_entrada: 'Flujo entrada',
  caudal_cruda: 'Flujo tienda',
  flujo_produccion: 'Flujo producción',
  flujo_rechazo: 'Flujo rechazo',
  flujo_purificada: 'Flujo purificada',
  relay_1: 'Bomba',
  relay_2: 'Cloro',
  relay_3: 'Flush',
  relay_1_s: 'Bomba encendida (s)',
  relay_2_s: 'Cloro encendido (s)',
  relay_3_s: 'Flush encendido (s)',
  relay_1_on: 'Último encendido bomba',
  relay_2_on: 'Último encendido cloro',
  relay_3_on: 'Último encendido flush',
  relay_1_off: 'Último apagado bomba',
  relay_2_off: 'Último apagado cloro',
  relay_3_off: 'Último apagado flush',
  acumulado_cruda: 'Acumulado cruda',
  acumulado_produccion: 'Acumulado producción',
  acumulado_rechazo: 'Acumulado rechazo',
  eficiencia: 'Eficiencia',
};

function sensorLabel(type?: string | null, name?: string | null) {
  const key = String(type || '').trim();
  if (key && SENSOR_LABELS[key]) return SENSOR_LABELS[key];
  const named = String(name || '').trim();
  return named || key || 'Dato';
}

function formatStamp(value?: string | null) {
  if (!value) return 'Sin fecha';
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('DD/MM/YYYY HH:mm:ss') : String(value);
}

function formatValue(value: unknown) {
  if (value == null || value === '') return '—';
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function summaryReadings(readings: MensajeReading[]) {
  const preferred = ['presion_in', 'presion_2', 'flujo_entrada', 'caudal_cruda', 'flujo_produccion', 'flujo_rechazo', 'relay_1', 'relay_2', 'relay_3'];
  const byType = new Map(readings.map((item) => [String(item.type || item.name || ''), item]));
  const picked = preferred
    .map((type) => byType.get(type))
    .filter((item): item is MensajeReading => Boolean(item));
  if (picked.length > 0) return picked.slice(0, 6);
  return readings.slice(0, 6);
}

export function MensajesRecibidosCard({ puntoId }: { puntoId?: string }) {
  const [startDate, setStartDate] = useState<Dayjs | null>(dayjs().subtract(7, 'day'));
  const [endDate, setEndDate] = useState<Dayjs | null>(dayjs());
  const [sensor, setSensor] = useState('');
  const [relay, setRelay] = useState('');
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState({
    start: dayjs().subtract(7, 'day').toISOString(),
    end: dayjs().toISOString(),
    sensor: '',
    relay: '',
    q: '',
  });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<MensajeItem[]>([]);
  const [sensorTypes, setSensorTypes] = useState<string[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);

  const canQuery = Boolean(puntoId);

  useEffect(() => {
    if (!canQuery || !puntoId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    get<MensajesResponse>(`/puntoVentas/${encodeURIComponent(puntoId)}/mensajes`, {
      start: applied.start,
      end: applied.end,
      sensor: applied.sensor || undefined,
      relay: applied.relay || undefined,
      q: applied.q || undefined,
      page: page + 1,
      limit: rowsPerPage,
    })
      .then((response) => {
        if (cancelled) return;
        if (!response?.success || !response.data) {
          setItems([]);
          setTotal(0);
          setError(response?.message || 'No se pudieron cargar los mensajes.');
          return;
        }
        setItems(response.data.items || []);
        setTotal(response.data.total || 0);
        setSensorTypes(response.data.sensor_types || []);
      })
      .catch((err) => {
        if (cancelled) return;
        setItems([]);
        setTotal(0);
        setError(err?.message || 'No se pudieron cargar los mensajes.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applied, canQuery, page, puntoId, rowsPerPage]);

  const sensorOptions = useMemo(
    () => sensorTypes.map((type) => ({ type, label: sensorLabel(type) })),
    [sensorTypes]
  );

  const applyFilters = () => {
    const start = startDate?.isValid() ? startDate : dayjs().subtract(7, 'day');
    const end = endDate?.isValid() ? endDate : dayjs();
    setPage(0);
    setOpenId(null);
    setApplied({
      start: start.toISOString(),
      end: end.toISOString(),
      sensor,
      relay,
      q: search.trim(),
    });
  };

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" sx={{ mb: 0.5 }}>
          Mensajes / datos recibidos
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Consulta lo que envió el controlador en un rango de fechas y filtra por dato, relevador o texto.
        </Typography>

        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
            <DateTimePicker
              label="Desde"
              value={startDate}
              onChange={setStartDate}
              slotProps={{ textField: { size: 'small' } }}
            />
            <DateTimePicker
              label="Hasta"
              value={endDate}
              onChange={setEndDate}
              slotProps={{ textField: { size: 'small' } }}
            />
            <TextField
              select
              size="small"
              label="Dato"
              value={sensor}
              onChange={(event) => setSensor(event.target.value)}
              sx={{ minWidth: 180 }}
            >
              <MenuItem value="">Todos</MenuItem>
              {sensorOptions.map((option) => (
                <MenuItem key={option.type} value={option.type}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Relevador encendido"
              value={relay}
              onChange={(event) => setRelay(event.target.value)}
              sx={{ minWidth: 190 }}
            >
              <MenuItem value="">Cualquiera</MenuItem>
              <MenuItem value="1">Bomba</MenuItem>
              <MenuItem value="2">Cloro</MenuItem>
              <MenuItem value="3">Flush</MenuItem>
            </TextField>
            <TextField
              size="small"
              label="Buscar"
              placeholder="Presión, flujo, valor..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') applyFilters();
              }}
              sx={{ minWidth: 200 }}
            />
            <Button variant="contained" onClick={applyFilters}>
              Filtrar
            </Button>
          </Box>
        </LocalizationProvider>

        {error && (
          <Typography variant="body2" color="error" sx={{ mb: 2 }}>
            {error}
          </Typography>
        )}

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={28} />
          </Box>
        ) : items.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No hay mensajes recibidos con estos filtros.
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell width={48} />
                  <TableCell>Fecha</TableCell>
                  <TableCell>Origen</TableCell>
                  <TableCell>Datos recibidos</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => {
                  const open = openId === item.id;
                  return (
                    <Fragment key={item.id}>
                      <TableRow hover>
                        <TableCell>
                          <IconButton size="small" onClick={() => setOpenId(open ? null : item.id)}>
                            <Iconify icon={open ? 'eva:arrow-ios-upward-fill' : 'eva:arrow-ios-downward-fill'} />
                          </IconButton>
                        </TableCell>
                        <TableCell>{formatStamp(item.timestamp || item.received_at)}</TableCell>
                        <TableCell>{item.source || item.resource_id || item.resource_type || 'Controlador'}</TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                            {summaryReadings(item.readings || []).map((reading, index) => (
                              <Chip
                                key={`${item.id}-${reading.type || reading.name || index}`}
                                size="small"
                                label={`${sensorLabel(reading.type, reading.name)}: ${formatValue(reading.value)}`}
                              />
                            ))}
                          </Box>
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={4} sx={{ py: 0, borderBottom: open ? undefined : 0 }}>
                          <Collapse in={open} timeout="auto" unmountOnExit>
                            <Box sx={{ py: 1.5 }}>
                              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                                {item.has_original_payload ? 'Mensaje original' : 'Datos guardados del mensaje'}
                              </Typography>
                              <Box
                                component="pre"
                                sx={{
                                  m: 0,
                                  p: 1.5,
                                  borderRadius: 1,
                                  bgcolor: 'background.neutral',
                                  overflow: 'auto',
                                  fontSize: 12,
                                }}
                              >
                                {JSON.stringify(item.payload || {}, null, 2)}
                              </Box>
                            </Box>
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        <TablePagination
          component="div"
          count={total}
          page={page}
          onPageChange={(_event, nextPage) => {
            setPage(nextPage);
            setOpenId(null);
          }}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(parseInt(event.target.value, 10));
            setPage(0);
            setOpenId(null);
          }}
          rowsPerPageOptions={[10, 25, 50]}
          labelRowsPerPage="Mensajes por página"
        />
      </CardContent>
    </Card>
  );
}
