// Fixed, abducted teaching model. Dimensions are in synthetic model units.
// UAAL was used as a visual reference for the fold pair and aperture.
export function laryngealTissue(x, anterior, downstream) {
  const lateral = Math.abs(x);
  const foldAxis = lateral + 0.37*anterior - 2.4;
  const folds = (Math.hypot(foldAxis/1.8, anterior/2.9, downstream/.76)-1)*.76;
  const hoodCenter = 2.65 - .06*x*x;
  const hood = (Math.hypot(x/3.45, (anterior-hoodCenter)/1.05, (downstream+3.4)/.9)-1)*.9;
  return {folds, hood};
}
