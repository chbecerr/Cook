// Physical constants and thermodynamic helper functions.
// Units: SI (m, kg, s, J, W) with temperatures in °C unless noted.

export const SIGMA = 5.670374e-8;      // Stefan–Boltzmann W/m²K⁴
export const L_VAP = 2.257e6;          // latent heat of vaporisation of water J/kg
export const L_FUS = 3.34e5;           // latent heat of fusion J/kg
export const R_GAS = 8.314;
export const K0 = 273.15;

// Specific heats (J/kg·K) of food components (Choi & Okos, simplified)
export const CP = { water: 4180, ice: 2050, protein: 1710, fat: 1980, carb: 1550, ash: 1090 };
// Thermal conductivities (W/m·K)
export const KC = { water: 0.58, ice: 2.2, protein: 0.20, fat: 0.18, carb: 0.22, ash: 0.33 };

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const logistic = (T, Tm, w) => 1 / (1 + Math.exp(-(T - Tm) / w));

// Saturation vapour pressure of water (Pa), Tetens/Magnus form.
export function psat(T) { return 610.78 * Math.exp(17.27 * T / (T + 237.3)); }
// Saturated vapour density kg/m³
export function rhoVapSat(T) { return psat(T) * 0.018015 / (R_GAS * (T + K0)); }

// Atmospheric pressure at altitude (m), Pa
export function pressureAt(alt) { return 101325 * Math.pow(1 - 2.25577e-5 * alt, 5.25588); }

// Boiling point of water at the given altitude (°C). Inverts the Magnus formula,
// calibrated so that sea level gives 100 °C.
export function boilingPoint(alt) {
  const P = pressureAt(alt);
  const l = Math.log(P / 610.78);
  return 237.3 * l / (17.27 - l) + 0.24;
}

// Black-body radiative flux exchanged between a surface at Ts and emitter at Te (W/m²)
export function radFlux(Te, Ts, epsView) {
  const a = Te + K0, b = Ts + K0;
  return epsView * SIGMA * (a * a * a * a - b * b * b * b);
}

// Arrhenius rate scaled to a reference temperature.
export function arrhenius(T, kRef, TrefC, Ea) {
  return kRef * Math.exp((Ea / R_GAS) * (1 / (TrefC + K0) - 1 / (T + K0)));
}

export function fmtTime(s) {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
export function fmtDur(s) {
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${(s / 60).toFixed(s < 600 ? 1 : 0)} min`;
  return `${(s / 3600).toFixed(1)} h`;
}

let units = 'C';
export function setUnits(u) { units = u; }
export function getUnits() { return units; }
export function fmtT(T, digits = 0) {
  if (!isFinite(T)) return '—';
  if (units === 'F') return `${(T * 9 / 5 + 32).toFixed(digits)}°F`;
  return `${T.toFixed(digits)}°C`;
}
