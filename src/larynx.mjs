// UAAL was used as a visual reference. Dimensions are in synthetic model units.
const anteriorCommissure = 2.45;
const vestibularOffset = .68;

function glotticHalfWidth(anterior) {
  return .18 + .36 * Math.max(0, anteriorCommissure - anterior);
}

function foldLevel(anterior) {
  return .08 - .12 * anterior;
}

function roundedIntersection(a, b, radius) {
  const overlap = Math.max(0, radius - Math.abs(a - b)) / radius;
  return Math.max(a, b) + overlap * overlap * radius * .25;
}

export function epiglottisProfile(x, anterior, downstream) {
  // The leaf rises from its anterior attachment. Its free edge curves
  // toward the inlet above the anterior ends of the vocal folds.
  const across = x / 4.35;
  const along = anterior - (3.58 - .15*x*x);
  const depth = downstream + 2.85 - .24*along - .52*across*across;
  return (Math.hypot(across*across, along/2.22, depth/.90) - 1)*.90;
}

export function laryngealTissue(x, anterior, downstream) {
  const lateral = Math.abs(x);
  const foldDepth = downstream - foldLevel(anterior);
  // The two medial margins meet toward the anterior commissure and diverge
  // toward the arytenoids. The folds are continuous with the lateral walls.
  const foldProfile = (Math.hypot((anterior-.18)/2.83, foldDepth/.91)-1)*.91;
  const folds = roundedIntersection(foldProfile, glotticHalfWidth(anterior)-lateral, .28);

  // The vestibular folds sit above and farther out than the true folds.
  const vestibularProfile = (Math.hypot((anterior-.15)/2.47, (foldDepth+1.56)/.81)-1)*.81;
  const vestibular = roundedIntersection(vestibularProfile, glotticHalfWidth(anterior)+vestibularOffset-lateral, .32);

  const rimCenter = 2.66 + .14*anterior;
  const rim = (Math.hypot((lateral-rimCenter)/1.02, (anterior+.12)/3.2,
    (downstream+1.92+.19*anterior)/.95)-1)*.95;

  const posteriorMounds = (Math.hypot((lateral-1.82)/1.03, (anterior+2.38)/.85,
    (downstream+1.62)/1.13)-1)*.85;
  const posteriorCenter = -3.13 + .09*x*x - .22*Math.exp(-((x/.82)**2));
  const posteriorRim = (Math.hypot(x/2.85, (anterior-posteriorCenter)/.82,
    (downstream+.90)/1.25)-1)*.82;
  // Posterior tissue separates the lateral views of the lower pharynx.
  const postcricoid = (Math.hypot(x/2.78, (anterior+8.6)/2.7, (downstream+2)/2.92)-1)*2.7;
  return {folds, vestibular, epiglottis:epiglottisProfile(x,anterior,downstream), rim,
    posteriorMounds, posteriorRim, postcricoid};
}

export function vocalEdgeTint(x, anterior, downstream) {
  const edgeOffset = Math.abs(x) - glotticHalfWidth(anterior);
  return Math.exp(-(((edgeOffset-.07)/.41)**2)-(((downstream-foldLevel(anterior))/.97)**4));
}

export function vestibularEdgeTint(x, anterior, downstream) {
  const edgeOffset = Math.abs(x) - glotticHalfWidth(anterior) - vestibularOffset;
  const levelOffset = downstream - foldLevel(anterior) + 1.56;
  return Math.exp(-((edgeOffset/.65)**2)-((levelOffset/1.02)**2)-((anterior/2.35)**4));
}

const BREATH_PERIOD_MS = 4200;

export function breathingOpening(elapsedMs) {
  const phase = (Math.max(0, elapsedMs) % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
  // Shorter opening interval followed by a slower return. The gap stays open.
  const halfWave = phase < .42 ? phase/.42 : 1-(phase-.42)/.58;
  return .5 - .5*Math.cos(Math.PI*halfWave);
}

export function breathingDisplacement(x, anterior, downstream) {
  const fromCommissure = Math.max(0, Math.min(1, (anteriorCommissure-anterior)/3.6));
  const alongFold = fromCommissure * Math.exp(-(((anterior+.7)/2.8)**4));
  const acrossGlottis = Math.exp(-(((downstream-foldLevel(anterior))/1.2)**2));
  const nearMedialEdge = Math.exp(-((x/3.2)**4));
  return .72*Math.tanh(x/.5)*nearMedialEdge*alongFold*acrossGlottis;
}
