// UAAL was used as a visual reference. Dimensions are in synthetic model units.
export function laryngealTissue(x, anterior, downstream) {
  const lateral = Math.abs(x);
  const foldAxis = lateral + 0.37*anterior - 2.4;
  const folds = (Math.hypot(foldAxis/1.8, anterior/2.9, downstream/.76)-1)*.76;
  const hoodCenter = 2.65 - .06*x*x;
  const hood = (Math.hypot(x/3.45, (anterior-hoodCenter)/1.05, (downstream+3.4)/.9)-1)*.9;
  const posteriorMounds = (Math.hypot((lateral-2.48)/1.25, (anterior+2.38)/1.08,
    (downstream+.85)/1.07)-1)*1.07;
  return {folds, hood, posteriorMounds};
}

const BREATH_PERIOD_MS = 4200;

export function breathingOpening(elapsedMs) {
  const phase = (Math.max(0, elapsedMs) % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
  // Shorter opening interval followed by a slower return. The gap stays open.
  const halfWave = phase < .42 ? phase/.42 : 1-(phase-.42)/.58;
  return .5 - .5*Math.cos(Math.PI*halfWave);
}

export function breathingDisplacement(x, anterior, downstream) {
  const alongFold = Math.exp(-(((anterior+.75)/2.85)**2));
  const acrossGlottis = Math.exp(-((downstream/1.55)**2));
  const nearMedialEdge = Math.exp(-((x/3.2)**4));
  return .66*Math.tanh(x/.5)*nearMedialEdge*alongFold*acrossGlottis;
}
