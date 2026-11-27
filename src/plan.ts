/**
Glissement plan, Fellenius et hauteur critique (lot G3). Noyau pur.

Glissement plan : bloc rigide limite par le terrain et un plan issu d'un point du profil
(le pied, en general), incline de beta sur l'horizontale et remontant vers le haut du talus.
Forces sur le bloc : poids du sol (gamma au-dessus de la ligne piezometrique, gammaSat
au-dessous), poids de l'eau libre au-dessus du terrain et sa poussee horizontale sur la
verticale du point de depart, charges en bande, pression interstitielle sur le plan.
Resistance par couche le long du plan : c' l + N' tan phi' (effort normal effectif du bloc
somme par couche, borne a 0), ou cu l en non draine. F = resistance / effort moteur le long du plan.

Les coefficients d'une combinaison s'appliquent comme dans sol-ec7 (Bishop) : mode
« effets » sur l'effort moteur seul, mode « actions » sur les charges ; gPhi, gC, gCu sur
le sol ; taux = gamma_R;e / F. Toute la masse glisse dans le meme sens : tout est moteur.
L'eau libre est une action permanente de meme source que le poids.

Unites : m, kN/m, kPa, kN/m3 ; beta en degres.
*/
import type { Bande, CombinaisonStabilite, Point, ResultatCercle } from 'sol-ec7';
import type { CoucheSaisie } from './talus';

const RAD = Math.PI / 180;
const NB = 200;

export interface DonneesPlan {
  profil: Point[];
  couches: CoucheSaisie[];
  piezo: Point[] | null;
  bandes: Bande[];
  /** Cote du plan d'eau libre devant le talus ; null ou absent : pas d'eau libre. */
  eauLibre?: number | null;
  /** Poids volumique de l'eau, 9,81 par defaut. */
  gammaW?: number;
  /** Abscisse du point de depart du plan, sur le profil (le pied du talus). */
  depart: number;
  /** Inclinaison du plan sur l'horizontale (degres), dans ]0 ; 90[. */
  beta: number;
}

export interface ResultatPlan {
  beta: number;
  depart: Point;
  sortie: Point;
  /** Longueur du plan (m). */
  L: number;
  /** Poids du sol, de l'eau libre, charges en bande (caracteristiques, kN/m). */
  W: number;
  Weau: number;
  G: number;
  Q: number;
  /** Poussee horizontale de l'eau libre, vers le talus (kN/m). */
  Heau: number;
  /** Resultante de la pression interstitielle sur le plan (kN/m). */
  U: number;
  /** Effort normal effectif, effort moteur et resistance le long du plan (de calcul). */
  N: number;
  T: number;
  R: number;
  F: number;
  taux: number;
}

/** Combinaison a coefficients 1 : valeurs caracteristiques, facteur de securite global. */
export function combinaisonUnite(): CombinaisonStabilite {
  const un = { valeur: 1, source: 'coefficient à 1' };
  return {
    nom: 'caractéristique',
    mode: 'actions',
    actions: { gG_dst: un, gG_stb: un, gQ_dst: un, gQ_stb: { valeur: 0, source: 'variable favorable non comptée' } },
    sol: { gPhi: un, gC: un, gCu: un },
    gRe: un,
  };
}

/** Cote d'une polyligne a l'abscisse x (prolongee a plat aux extremites). */
function coteSur(l: Point[], x: number): number {
  if (x <= l[0].x) return l[0].y;
  for (let i = 1; i < l.length; i++) {
    if (x <= l[i].x) {
      const a = l[i - 1];
      const b = l[i];
      return b.x - a.x < 1e-12 ? b.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
    }
  }
  return l[l.length - 1].y;
}

/** Couche a la cote y : la premiere (du haut vers le bas) dont la base est sous y. */
function coucheA(couches: CoucheSaisie[], y: number): CoucheSaisie {
  return couches.find((c) => y >= c.base) ?? couches[couches.length - 1];
}

/** Poids d'une colonne de sol de largeur 1 entre yBas et yHaut, a l'abscisse x. */
function poidsColonne(couches: CoucheSaisie[], yNappe: number, yBas: number, yHaut: number): number {
  if (!(yHaut > yBas)) return 0;
  const coupures = [yBas, yHaut, yNappe, ...couches.map((c) => c.base)]
    .filter((v) => v >= yBas && v <= yHaut)
    .sort((a, b) => a - b);
  let w = 0;
  for (let i = 1; i < coupures.length; i++) {
    const h = coupures[i] - coupures[i - 1];
    if (h <= 0) continue;
    const ym = (coupures[i] + coupures[i - 1]) / 2;
    const c = coucheA(couches, ym);
    w += h * (ym < yNappe ? c.gammaSat : c.gamma);
  }
  return w;
}

/** Retourne le profil (x -> -x) quand le talus monte vers la gauche. */
function miroir(d: DonneesPlan): { d: DonneesPlan; s: 1 | -1 } {
  const p = d.profil;
  if (p.length < 2) throw new Error('Le profil doit compter au moins deux points.');
  if (p[0].y <= p[p.length - 1].y) return { d, s: 1 };
  const inv = (l: Point[]): Point[] => l.map((q) => ({ x: -q.x, y: q.y })).reverse();
  return {
    s: -1,
    d: {
      ...d,
      profil: inv(p),
      piezo: d.piezo ? inv(d.piezo) : null,
      bandes: d.bandes.map((b) => ({ ...b, x0: -b.x1, x1: -b.x0 })),
      depart: -d.depart,
    },
  };
}

/**
 * Glissement plan pour une combinaison (valeurs caracteristiques par defaut). Leve si le
 * plan ne recoupe pas le terrain au-dessus du depart, ou si l'effort moteur est nul.
 */
export function glissementPlan(donnees: DonneesPlan, cb: CombinaisonStabilite = combinaisonUnite()): ResultatPlan {
  if (!(donnees.beta > 0 && donnees.beta < 90)) throw new Error("L'inclinaison du plan β doit être dans ]0 ; 90[ (degrés).");
  if (donnees.couches.length === 0) throw new Error('Au moins une couche est nécessaire.');
  const { d, s } = miroir(donnees);
  const gw = d.gammaW ?? 9.81;
  const tanB = Math.tan(d.beta * RAD);
  const cosB = Math.cos(d.beta * RAD);
  const sinB = Math.sin(d.beta * RAD);
  const x0 = d.depart;
  const y0 = coteSur(d.profil, x0);
  const yPlan = (x: number): number => y0 + (x - x0) * tanB;
  const ySol = (x: number): number => coteSur(d.profil, x);

  // Sortie : premier recoupement du plan et du terrain apres le depart.
  const xs = d.profil.map((p) => p.x).filter((x) => x > x0 + 1e-9);
  const xFin = d.profil[d.profil.length - 1].x;
  let x1 = Number.NaN;
  let prec = x0;
  for (const xb of [...xs, xFin + 1e6]) {
    const fa = ySol(prec + 1e-9) - yPlan(prec + 1e-9);
    const fb = ySol(xb) - yPlan(xb);
    if (fa > 0 && fb <= 0) {
      let a = prec;
      let b = xb;
      for (let i = 0; i < 80; i++) {
        const m = (a + b) / 2;
        if (ySol(m) - yPlan(m) > 0) a = m;
        else b = m;
      }
      x1 = (a + b) / 2;
      break;
    }
    if (!(fa > 0)) break;
    prec = xb;
  }
  if (!Number.isFinite(x1)) {
    throw new Error('Le plan de glissement ne recoupe pas le terrain au-dessus du point de départ.');
  }

  const eau = d.eauLibre ?? null;
  const dx = (x1 - x0) / NB;
  const l = dx / cosB;
  const actions = cb.actions;
  const surEffets = cb.mode === 'effets';
  let W = 0;
  let Weau = 0;
  let G = 0;
  let Q = 0;
  let U = 0;
  let moteur = 0;
  let resistance = 0;
  const Heau = eau !== null && eau > y0 ? 0.5 * gw * (eau - y0) ** 2 : 0;
  const tranches: { Wn: number; u: number; c: CoucheSaisie }[] = [];
  for (let i = 0; i < NB; i++) {
    const xm = x0 + (i + 0.5) * dx;
    const yb = yPlan(xm);
    const yt = ySol(xm);
    const yN = d.piezo && d.piezo.length > 0 ? coteSur(d.piezo, xm) : -Infinity;
    const w = poidsColonne(d.couches, yN, yb, yt) * dx;
    const we = eau !== null && eau > yt ? gw * (eau - yt) * dx : 0;
    let g = 0;
    let q = 0;
    for (const b of d.bandes) {
      const recouvre = Math.max(0, Math.min(b.x1, xm + dx / 2) - Math.max(b.x0, xm - dx / 2));
      if (b.nature === 'G') g += b.q * recouvre;
      else q += b.q * recouvre;
    }
    const u = Math.max(0, gw * (yN - yb));
    W += w;
    Weau += we;
    G += g;
    Q += q;
    U += u * l;
    const charges = actions.gG_dst.valeur * (w + we + g) + actions.gQ_dst.valeur * q;
    moteur += charges * sinB;
    tranches.push({ Wn: surEffets ? w + we + g + q : charges, u, c: coucheA(d.couches, yb) });
  }
  // La poussee de l'eau libre s'oppose au glissement et serre le plan.
  const gH = actions.gG_dst.valeur;
  moteur -= gH * Heau * cosB;
  const HeauN = (surEffets ? 1 : gH) * Heau * sinB;
  if (!(moteur > 0)) throw new Error('Effort moteur nul ou négatif le long du plan.');

  // Bloc rigide : l'effort normal effectif est somme par couche, puis borne a 0.
  const parCouche = new Map<CoucheSaisie, { l: number; n: number }>();
  tranches.forEach((t, i) => {
    const acc = parCouche.get(t.c) ?? { l: 0, n: 0 };
    acc.l += l;
    acc.n += t.Wn * cosB + (i === 0 ? HeauN : 0) - t.u * l;
    parCouche.set(t.c, acc);
  });
  let N = 0;
  for (const [c, acc] of parCouche) {
    if (c.drainage === 'draine') {
      const tp = Math.tan((c.phiDeg ?? 0) * RAD) / cb.sol.gPhi.valeur;
      const cd = (c.c ?? 0) / cb.sol.gC.valeur;
      const n = Math.max(0, acc.n);
      N += n;
      resistance += cd * acc.l + n * tp;
    } else {
      resistance += ((c.cu ?? 0) / cb.sol.gCu.valeur) * acc.l;
    }
  }

  const F = resistance / moteur;
  return {
    beta: d.beta,
    depart: { x: s * x0, y: y0 },
    sortie: { x: s * x1, y: yPlan(x1) },
    L: (x1 - x0) / cosB,
    W,
    Weau,
    G,
    Q,
    Heau,
    U,
    N,
    T: moteur,
    R: resistance,
    F,
    taux: cb.gRe.valeur / F,
  };
}

/**
 * Plan le plus defavorable : F minimal sur beta, balayage au degre puis affinage au
 * centieme de degre. Les inclinaisons sans bloc valide sont ignorees ; leve si aucune.
 */
export function rechercherPlan(
  d: Omit<DonneesPlan, 'beta'>,
  cb: CombinaisonStabilite = combinaisonUnite(),
  bornes: { betaMin?: number; betaMax?: number } = {},
): ResultatPlan {
  const essai = (beta: number): ResultatPlan | null => {
    try {
      return glissementPlan({ ...d, beta }, cb);
    } catch {
      return null;
    }
  };
  const min = bornes.betaMin ?? 1;
  const max = bornes.betaMax ?? 89;
  let meilleur: ResultatPlan | null = null;
  for (let b = min; b <= max + 1e-9; b += 1) {
    const r = essai(b);
    if (r && (!meilleur || r.F < meilleur.F)) meilleur = r;
  }
  if (!meilleur) throw new Error("Aucun plan de glissement valide entre les inclinaisons données.");
  for (const pas of [0.1, 0.01]) {
    const centre = meilleur.beta;
    for (let k = -10; k <= 10; k++) {
      const b = centre + k * pas;
      if (b < min || b > max) continue;
      const r = essai(b);
      if (r && r.F < meilleur.F) meilleur = r;
    }
  }
  return meilleur;
}

/**
 * Methode de Fellenius (ordinaire) sur les tranches d'un cercle deja analyse par Bishop,
 * a coefficients 1 : F = somme [c' l + (W cos a - u l) tan phi'] / somme W sin a, avec
 * l = b / cos a et l'effort normal effectif borne a 0 ; cu l en non draine. Les charges
 * comptees sont celles retenues par Bishop.
 */
export function fellenius(
  resultat: Extract<ResultatCercle, { valide: true }>,
  couches: CoucheSaisie[],
): number {
  const parNom = new Map(couches.map((c) => [c.nom, c]));
  let num = 0;
  let den = 0;
  for (const t of resultat.tranches) {
    const c = parNom.get(t.materiau);
    const ca = Math.cos(t.alpha);
    const l = t.b / ca;
    const W = t.W + t.G + (t.qRetenue ? t.Q : 0);
    den += resultat.sens * W * Math.sin(t.alpha);
    if (!c) continue;
    if (c.drainage === 'draine') {
      num += (c.c ?? 0) * l + Math.max(0, W * ca - t.u * l) * Math.tan((c.phiDeg ?? 0) * RAD);
    } else {
      num += (c.cu ?? 0) * l;
    }
  }
  if (!(den > 0)) throw new Error('Moment moteur nul ou négatif (Fellenius).');
  return num / den;
}

/**
 * Hauteur pour laquelle F(H) = Fcible, par dichotomie entre hMin et hMax (F decroissant
 * avec H). `F` rend le facteur de securite pour une hauteur, ou leve. Leve si la cible
 * n'est pas encadree.
 */
export function hauteurCritique(F: (H: number) => number, Fcible: number, hMin: number, hMax: number): number {
  const ecart = (h: number): number => F(h) - Fcible;
  let a = hMin;
  let b = hMax;
  if (!(ecart(a) > 0 && ecart(b) < 0)) {
    throw new Error('La hauteur critique n’est pas encadrée : élargir l’intervalle de recherche.');
  }
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (ecart(m) > 0) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
