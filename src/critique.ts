/**
 * Hauteur critique d'un talus (lot G3, champ de l'interface) : hauteur H_c des talus
 * geometriquement semblables au talus saisi pour laquelle le facteur de securite caracteristique
 * vaut F cible (1 pour la rupture, ou un seuil de la methode classique).
 *
 * Toute la coupe (profil, bases des couches, nappe, bandes, cote limite, cercle impose) est
 * dilatee par homothetie de rapport s = H / H0 autour du point (0 ; y_min), H0 = y_max - y_min du
 * profil. Les angles sont conserves ; les intensites des charges et les parametres des sols ne
 * changent pas. F diminue avec H tant que le sol a une cohesion ; en sol purement frottant, F ne
 * depend pas de H et il n'y a pas de hauteur critique.
 */
import { facteurCaracteristique, type DonneesTalus } from './talus';

export interface ResultatHauteurCritique {
  /** Hauteur du talus saisi et son facteur caracteristique. */
  H0: number;
  F0: number;
  /** Hauteur critique (m) et facteur vise. */
  Hc: number;
  Fcible: number;
}

/** Coupe dilatee de rapport s autour de (0 ; y_min du profil). */
export function talusSemblable(d: DonneesTalus, s: number): DonneesTalus {
  const y0 = Math.min(...d.profil.map((p) => p.y));
  const pt = (p: { x: number; y: number }) => ({ x: s * p.x, y: y0 + s * (p.y - y0) });
  const cote = (y: number) => y0 + s * (y - y0);
  return {
    ...d,
    profil: d.profil.map(pt),
    couches: d.couches.map((c) => ({ ...c, base: cote(c.base) })),
    piezo: d.piezo === null ? null : d.piezo.map(pt),
    bandes: d.bandes.map((b) => ({ ...b, x0: s * b.x0, x1: s * b.x1 })),
    cercle: d.cercle === null ? null : { xc: s * d.cercle.xc, yc: cote(d.cercle.yc), R: s * d.cercle.R },
    ...(d.coteLimite === undefined ? {} : { coteLimite: cote(d.coteLimite) }),
    ...(d.surface === undefined ? {} : { surface: surfaceDilatee(d.surface, s, pt) }),
    ...(d.regions === undefined
      ? {}
      : { regions: d.regions.map((r) => ({ contour: r.contour.map(pt), couche: { ...r.couche, base: cote(r.couche.base) } })) }),
    ...(d.renforts === undefined ? {} : { renforts: d.renforts.map((r) => renfortDilate(r, s, pt)) }),
  };
}

/** Renfort dilate comme la coupe : tete et longueurs (libre comprise) ; forces, inclinaison et sens inchanges. */
function renfortDilate(
  r: NonNullable<DonneesTalus['renforts']>[number],
  s: number,
  pt: (p: { x: number; y: number }) => { x: number; y: number }
): NonNullable<DonneesTalus['renforts']>[number] {
  const tete = pt({ x: r.x0, y: r.y0 });
  return {
    ...r,
    x0: tete.x,
    y0: tete.y,
    L: s * r.L,
    ...(r.longueurLibre === undefined ? {} : { longueurLibre: s * r.longueurLibre }),
  };
}

/** Surface saisie dilatee comme la coupe : plages d'abscisses en x, polyligne point par point. */
function surfaceDilatee(
  surface: NonNullable<DonneesTalus['surface']>,
  s: number,
  pt: (p: { x: number; y: number }) => { x: number; y: number }
): NonNullable<DonneesTalus['surface']> {
  if (surface.type === 'polyligne') return { type: 'polyligne', points: surface.points.map(pt) };
  const plage = (r: [number, number]): [number, number] => [s * r[0], s * r[1]];
  return { ...surface, xEntree: plage(surface.xEntree), xSortie: plage(surface.xSortie) };
}

/**
 * Hauteur critique. Leve si F ne passe pas sous la cible en dilatant jusqu'a 64 fois, ni au-dessus
 * en reduisant jusqu'a 1/64 (sol sans cohesion, ou talus instable a toute hauteur).
 */
export function hauteurCritiqueTalus(d: DonneesTalus, Fcible = 1): ResultatHauteurCritique {
  if (!(Number.isFinite(Fcible) && Fcible > 0)) throw new Error('Le facteur visé pour la hauteur critique doit être strictement positif.');
  const ys = d.profil.map((p) => p.y);
  const H0 = Math.max(...ys) - Math.min(...ys);
  if (!(H0 > 0)) throw new Error('Le profil doit avoir une hauteur pour chercher la hauteur critique.');
  const memo = new Map<number, number>();
  const F = (H: number): number => {
    const v = memo.get(H);
    if (v !== undefined) return v;
    const f = facteurCaracteristique(talusSemblable(d, H / H0));
    memo.set(H, f);
    return f;
  };
  const F0 = F(H0);
  let hMin = H0;
  let hMax = H0;
  if (F0 > Fcible) {
    while (F(hMax) > Fcible) {
      hMin = hMax;
      hMax *= 2;
      if (hMax > 64 * H0) throw new Error('Pas de hauteur critique : F ne diminue pas avec la hauteur (sol sans cohésion ?).');
    }
  } else {
    while (F(hMin) <= Fcible) {
      hMax = hMin;
      hMin /= 2;
      if (hMin < H0 / 64) throw new Error('Pas de hauteur critique : le talus reste sous le facteur visé même très bas.');
    }
  }
  // Dichotomie jusqu'a 5 mm d'ecart, puis interpolation lineaire entre les bornes.
  let a = hMin;
  let b = hMax;
  while (b - a > 0.005) {
    const m = (a + b) / 2;
    if (F(m) > Fcible) a = m;
    else b = m;
  }
  const Fa = F(a);
  const Fb = F(b);
  const Hc = Fa > Fb ? a + ((Fa - Fcible) * (b - a)) / (Fa - Fb) : (a + b) / 2;
  return { H0, F0, Hc, Fcible };
}
