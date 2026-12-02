// Glottic opening over one quiet breath: 0 = rest, 1 = full abduction.
const BREATH_PERIOD_MS = 4200;

export function breathingOpening(elapsedMs) {
  const phase = (Math.max(0, elapsedMs) % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
  // Shorter opening interval followed by a slower return. The gap stays open.
  const halfWave = phase < .42 ? phase/.42 : 1-(phase-.42)/.58;
  return .5 - .5*Math.cos(Math.PI*halfWave);
}
