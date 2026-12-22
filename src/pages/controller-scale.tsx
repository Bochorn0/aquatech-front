import { Box, Slider, Typography } from '@mui/material';

/** Misma cuenta que la pantalla: a 5.5 pulsos por segundo, 1.0 L/min es 1/330 L por pulso. */
export const PULSES_PER_LPM = 330;
export const FLOW_LPM_MIN = 0.1;
export const FLOW_LPM_MAX = 10;
export const PRESSURE_SCALE_MIN = 0.5;
export const PRESSURE_SCALE_MAX = 1.5;

const DEFAULT_LITERS_PER_PULSE = 1 / PULSES_PER_LPM;

export function pulseFactor(value?: number) {
  if (value == null || !Number.isFinite(value) || value <= 0 || Math.abs(value - 0.1) < 0.000001) {
    return DEFAULT_LITERS_PER_PULSE;
  }
  return value;
}

/** Décimas de L/min, igual que el número que escribe el controlador en la pantalla. */
export function flowTenths(litersPerPulse?: number) {
  const tenths = Math.round(pulseFactor(litersPerPulse) * PULSES_PER_LPM * 10);
  if (tenths < 1) return 1;
  if (tenths > 100) return 100;
  return tenths;
}

export function flowLpm(litersPerPulse?: number) {
  return flowTenths(litersPerPulse) / 10;
}

export function litersPerPulseFromLpm(lpm: number) {
  const tenths = Math.round(lpm * 10);
  const clamped = Math.min(100, Math.max(1, tenths));
  return clamped / (PULSES_PER_LPM * 10);
}

export function pressureScaleValue(value?: number) {
  const scale = Number(value ?? 1);
  if (!Number.isFinite(scale)) return 1;
  return Math.min(PRESSURE_SCALE_MAX, Math.max(PRESSURE_SCALE_MIN, Math.round(scale * 100) / 100));
}

export function FlowScaleBar({
  litersPerPulse,
  onChange,
}: {
  litersPerPulse?: number;
  onChange: (litersPerPulse: number) => void;
}) {
  const lpm = flowLpm(litersPerPulse);
  return (
    <Box sx={{ px: 0.5 }}>
      <Box display="flex" justifyContent="space-between" alignItems="baseline" gap={1} mb={0.5}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          Factor de conversión
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {lpm.toFixed(1)} L/min
        </Typography>
      </Box>
      <Slider
        value={lpm}
        min={FLOW_LPM_MIN}
        max={FLOW_LPM_MAX}
        step={0.1}
        onChange={(_event, value) =>
          onChange(litersPerPulseFromLpm(Array.isArray(value) ? value[0] : value))
        }
        valueLabelDisplay="auto"
        valueLabelFormat={(value) => `${Number(value).toFixed(1)} L/min`}
      />
      <Typography variant="caption" color="text.secondary">
        El mismo número que la pantalla del controlador, a 5.5 pulsos por segundo. Va de 0.1 a 10.0
        L/min.
      </Typography>
    </Box>
  );
}

export function PressureScaleBar({
  scale,
  onChange,
}: {
  scale?: number;
  onChange: (scale: number) => void;
}) {
  const value = pressureScaleValue(scale);
  return (
    <Box sx={{ px: 0.5 }}>
      <Box display="flex" justifyContent="space-between" alignItems="baseline" gap={1} mb={0.5}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          Factor de conversión
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {value.toFixed(2)}
        </Typography>
      </Box>
      <Slider
        value={value}
        min={PRESSURE_SCALE_MIN}
        max={PRESSURE_SCALE_MAX}
        step={0.01}
        onChange={(_event, next) =>
          onChange(pressureScaleValue(Array.isArray(next) ? next[0] : next))
        }
        valueLabelDisplay="auto"
        valueLabelFormat={(next) => Number(next).toFixed(2)}
      />
      <Typography variant="caption" color="text.secondary">
        1.00 deja la lectura igual. Va de 0.50 a 1.50, igual que la pantalla.
      </Typography>
    </Box>
  );
}
