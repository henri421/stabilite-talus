// Lot G3 : glissement plan, Fellenius, hauteur critique. Cas d'ecole calcules a la main. A ne pas modifier.
import { describe, expect, it } from 'vitest';
import { analyserCercle, type Point } from 'sol-ec7';
import { combinaisonUnite, fellenius, glissementPlan, hauteurCritique, rechercherPlan, type DonneesPlan } from '../src/plan';
import type { CoucheSaisie } from '../src/talus';

// Berge a 45 degres de 4 m, nappe et riviere a 2 m au-dessus du pied, gamma_w = 10.
const sol: CoucheSaisie = { nom: 'sol', base: -50, gamma: 17, gammaSat: 20, drainage: 'draine', phiDeg: 23, c: 15 };
const berge = (eauLibre: number | null): Omit<DonneesPlan, 'beta'> => ({
  profil: [{ x: -10, y: 0 }, { x: 0, y: 0 }, { x: 4, y: 4 }, { x: 40, y: 4 }],
  couches: [sol],
  piezo: [{ x: -10, y: 2 }, { x: 40, y: 2 }],
  bandes: [],
  eauLibre,
  gammaW: 10,
  depart: 0,
});
// Forme fermee : U1 = 28,2 kN sur le parement immerge, U2 sur le plan.
function formeFermee(beta: number, avecU1: boolean): number {
  const b = (beta * Math.PI) / 180;
  const k = 1 / Math.tan(b) - 1;
  const W = 17 * 6 * k + 20 * 2 * k;
  const U1 = avecU1 ? 20 * Math.SQRT2 : 0;
  const a = Math.PI / 4 - b;
  const N = W * Math.cos(b) + U1 * Math.cos(a) - 20 * (2 / Math.sin(b)) / 2;
  const T = W * Math.sin(b) - U1 * Math.sin(a);
  return (15 * (4 / Math.sin(b)) + N * Math.tan((23 * Math.PI) / 180)) / T;
}

describe('glissement plan : berge avec eau libre (cas d ecole)', () => {
  it('cas (i), beta = 26,2 : F = 3,307 (tableau 3,3068) et forme fermee', () => {
    const r = glissementPlan({ ...berge(2), beta: 26.2 });
    expect(r.F).toBeCloseTo(3.3068, 2);
    expect(r.F).toBeCloseTo(formeFermee(26.2, true), 3);
    expect(r.L).toBeCloseTo(4 / Math.sin((26.2 * Math.PI) / 180), 3);
    expect(r.Heau).toBeCloseTo(20, 6);
  });
  it('cas (i), tableau : beta = 20 -> 3,5721 ; 30 -> 3,4225', () => {
    expect(glissementPlan({ ...berge(2), beta: 20 }).F).toBeCloseTo(3.5721, 2);
    expect(glissementPlan({ ...berge(2), beta: 30 }).F).toBeCloseTo(3.4225, 2);
  });
  it('cas (i), recherche : F min 3,31 vers 26 degres', () => {
    const r = rechercherPlan(berge(2));
    expect(r.F).toBeCloseTo(3.307, 2);
    expect(r.beta).toBeGreaterThan(25.5);
    expect(r.beta).toBeLessThan(27);
  });
  it('cas (ii), vidange rapide : F min 2,66 vers 27 degres', () => {
    const r = rechercherPlan(berge(null));
    expect(r.F).toBeCloseTo(2.66, 1);
    expect(r.F).toBeCloseTo(formeFermee(r.beta, false), 3);
    expect(r.beta).toBeGreaterThan(26);
    expect(r.beta).toBeLessThan(28.5);
    expect(glissementPlan({ ...berge(null), beta: 25 }).F).toBeCloseTo(2.68, 1);
    expect(glissementPlan({ ...berge(null), beta: 10 }).F).toBeCloseTo(4.98, 1);
  });
  it('talus montant vers la gauche : meme resultat par symetrie', () => {
    const d = berge(2);
    const inv = (l: Point[]): Point[] => l.map((p) => ({ x: -p.x, y: p.y })).reverse();
    const r = glissementPlan({ ...d, profil: inv(d.profil), piezo: inv(d.piezo!), depart: 0, beta: 26.2 });
    expect(r.F).toBeCloseTo(glissementPlan({ ...d, beta: 26.2 }).F, 9);
    expect(r.sortie.x).toBeLessThan(0);
  });
  it('coefficients : gPhi et gC divisent la resistance, taux = gRe / F', () => {
    const cb = combinaisonUnite();
    const m2 = { ...cb, sol: { gPhi: { valeur: 1.25, source: '' }, gC: { valeur: 1.25, source: '' }, gCu: { valeur: 1.4, source: '' } } };
    const r1 = glissementPlan({ ...berge(2), beta: 26.2 });
    const r2 = glissementPlan({ ...berge(2), beta: 26.2 }, m2);
    expect(r2.F).toBeCloseTo(r1.F / 1.25, 9);
    expect(r2.taux).toBeCloseTo(1 / r2.F, 9);
  });
  it('plan plus raide que le parement : refuse', () => {
    expect(() => glissementPlan({ ...berge(2), beta: 50 })).toThrow(/plan/);
  });
});

describe('fouille verticale, plan a 30 degres, nappe a 2 m (cas d ecole)', () => {
  const argile: CoucheSaisie = { nom: 'argile', base: -20, gamma: 22, gammaSat: 22, drainage: 'draine', phiDeg: 20, c: 15 };
  const fouille = (h: number): DonneesPlan => ({
    profil: [{ x: -10, y: 0 }, { x: 0, y: 0 }, { x: 1e-6, y: h }, { x: 40, y: h }],
    couches: [argile],
    piezo: [{ x: -10, y: h - 2 }, { x: 40, y: h - 2 }],
    bandes: [],
    gammaW: 10,
    depart: 0,
    beta: 30,
  });
  it('h = 3,38 m donne F = 1,5', () => {
    expect(glissementPlan(fouille(3.38)).F).toBeCloseTo(1.5, 2);
  });
  it('hauteur critique pour F = 1,5 : 3,38 m', () => {
    const h = hauteurCritique((H) => glissementPlan(fouille(H)).F, 1.5, 2.01, 3.99);
    expect(h).toBeCloseTo(3.38, 2);
  });
  it('hauteur critique non encadree : refusee', () => {
    expect(() => hauteurCritique((H) => glissementPlan(fouille(H)).F, 1.5, 3.5, 3.9)).toThrow(/encadr/);
  });
});

describe('Fellenius', () => {
  const talus = (couche: CoucheSaisie) => ({
    profil: [{ x: -20, y: 10 }, { x: 0, y: 10 }, { x: 15, y: 0 }, { x: 40, y: 0 }],
    couches: [{ ...couche, phi: couche.phiDeg === undefined ? undefined : (couche.phiDeg * Math.PI) / 180 }],
    piezo: null,
    gammaW: 9.81,
    bandes: [],
    combinaison: combinaisonUnite(),
    nbTranches: 50,
  });
  const cercle = { xc: 10, yc: 22, R: 22.5 };
  it('argile non drainee : Fellenius = Bishop (m_alpha = cos alpha)', () => {
    const c: CoucheSaisie = { nom: 'argile', base: -30, gamma: 19, gammaSat: 19, drainage: 'non_draine', cu: 40 };
    const r = analyserCercle(talus(c), cercle);
    if (!r.valide) throw new Error(r.motif);
    expect(fellenius(r, [c])).toBeCloseTo(r.F, 6);
  });
  it('sol frottant : Fellenius inferieur a Bishop, ecart de moins de 15 %', () => {
    const c: CoucheSaisie = { nom: 'sable', base: -30, gamma: 19, gammaSat: 20, drainage: 'draine', phiDeg: 30, c: 10 };
    const r = analyserCercle(talus(c), cercle);
    if (!r.valide) throw new Error(r.motif);
    const f = fellenius(r, [c]);
    expect(f).toBeLessThan(r.F);
    expect(f).toBeGreaterThan(0.85 * r.F);
  });
});
