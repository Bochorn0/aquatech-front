import { Box, Slider, Typography } from "@mui/material";

/** Misma cuenta que el sketch: a 5.5 Hz el Dragino DW-005 marca 1.0 L/min con 1/330 L por pulso. */
export const LITERS_PER_PULSE = 1 / 330;
const FLOW_RATE_MIN = 0.1;
const FLOW_RATE_MAX = 10;

/** Escala de cada transmisor, en MPa, en el mismo orden que PRESSURE_MPA del sketch. */
export const PRESSURE_SENSORS = [
  { sensor: 1, title: "S1 · GPIO 26", mpa: 0.812, hint: "0.812 MPa" },
  { sensor: 2, title: "S2 · GPIO 27", mpa: 1.983, hint: "1.983 MPa" },
  { sensor: 3, title: "S3 · GPIO 14", mpa: 0.915, hint: "0.915 MPa" },
  { sensor: 4, title: "S4 · GPIO 12", mpa: 2.327, hint: "2.327 MPa" },
  { sensor: 5, title: "S5 · GPIO 13", mpa: 0.915, hint: "0.915 MPa" },
];

const SCALE_MIN = 0.5;
const SCALE_MAX = 1.5;

export function pulseFactor(value?: number) {
  if (value == null || !Number.isFinite(value) || value <= 0 || Math.abs(value - 0.1) < 0.000001) return LITERS_PER_PULSE;
  return value;
}

export function flowRateFromPulse(litersPerPulse?: number) {
  return Math.round(pulseFactor(litersPerPulse) * 330 * 10) / 10;
}

export function pulseFromFlowRate(litersPerMinute: number) {
  const rate = Math.min(FLOW_RATE_MAX, Math.max(FLOW_RATE_MIN, litersPerMinute));
  return rate / 330;
}

function adjustPsi(psi: number) {
  if (psi <= 20) return psi;
  return 20 + (psi - 20) * (34 / 48);
}

/** Lectura a 20 mA con factor 1. span = 1, luego la misma compresión del sketch. */
export function nominalFullScalePsi(mpa: number) {
  return adjustPsi(mpa * 145.038 * (18 / 22));
}

export function pressureScale(value?: number) {
  if (value == null || !Number.isFinite(value) || value < SCALE_MIN || value > SCALE_MAX) return 1;
  return value;
}

export function fullScalePsi(mpa: number, scale?: number) {
  return Math.round(nominalFullScalePsi(mpa) * pressureScale(scale) * 10) / 10;
}

export function scaleFromFullScalePsi(mpa: number, psi: number) {
  const nominal = nominalFullScalePsi(mpa);
  if (!(nominal > 0)) return 1;
  const scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, psi / nominal));
  return Math.round(scale * 10000) / 10000;
}

const barSx = (color: string) => ({
  color,
  height: 10,
  mt: 1,
  mb: 0.5,
  "& .MuiSlider-rail": { opacity: 0.28, height: 10 },
  "& .MuiSlider-track": { border: "none", height: 10 },
  "& .MuiSlider-thumb": { width: 22, height: 22, backgroundColor: "#fff", border: `3px solid ${color}` },
  "& .MuiSlider-valueLabel": { backgroundColor: color, borderRadius: 1, fontVariantNumeric: "tabular-nums" },
});

export function FlowScaleBar({
  litersPerPulse,
  onChange,
}: {
  litersPerPulse?: number;
  onChange: (litersPerPulse: number) => void;
}) {
  const rate = flowRateFromPulse(litersPerPulse);
  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="baseline" gap={1}>
        <Typography variant="body2">A 5.5 pulsos por segundo</Typography>
        <Typography variant="subtitle2" sx={{ fontVariantNumeric: "tabular-nums" }}>{rate.toFixed(1)} L/min</Typography>
      </Box>
      <Slider
        aria-label="Caudal que representa el factor"
        min={FLOW_RATE_MIN}
        max={FLOW_RATE_MAX}
        step={0.1}
        value={rate}
        valueLabelDisplay="on"
        valueLabelFormat={(value) => `${Number(value).toFixed(1)} L/min`}
        onChange={(_, value) => {
          const next = Array.isArray(value) ? value[0] : value;
          onChange(pulseFromFlowRate(next));
        }}
        sx={barSx("#0891B2")}
      />
      <Typography variant="caption" color="text.secondary">
        Subir la barra aumenta el factor, de décima en décima. Equivale a {pulseFactor(litersPerPulse).toFixed(5)} L por pulso.
      </Typography>
    </Box>
  );
}

export function PressureScaleBar({
  mpa,
  scale,
  onChange,
}: {
  mpa: number;
  scale?: number;
  onChange: (scale: number) => void;
}) {
  const nominal = nominalFullScalePsi(mpa);
  const psi = fullScalePsi(mpa, scale);
  const min = Math.round(nominal * SCALE_MIN * 10) / 10;
  const max = Math.round(nominal * SCALE_MAX * 10) / 10;
  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="baseline" gap={1}>
        <Typography variant="body2">A 20 mA, fondo de escala</Typography>
        <Typography variant="subtitle2" sx={{ fontVariantNumeric: "tabular-nums" }}>{psi.toFixed(1)} psi</Typography>
      </Box>
      <Slider
        aria-label="Presión que representa el factor"
        min={min}
        max={max}
        step={0.1}
        value={Math.min(max, Math.max(min, psi))}
        valueLabelDisplay="on"
        valueLabelFormat={(value) => `${Number(value).toFixed(1)} psi`}
        onChange={(_, value) => {
          const next = Array.isArray(value) ? value[0] : value;
          onChange(scaleFromFullScalePsi(mpa, next));
        }}
        sx={barSx("#0F3A5A")}
      />
      <Typography variant="caption" color="text.secondary">
        Subir la barra aumenta la lectura, de décima en décima. Factor {pressureScale(scale).toFixed(2)}.
      </Typography>
    </Box>
  );
}
