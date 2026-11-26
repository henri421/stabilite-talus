// Validation sur un cas d'ecole : fouille verticale dans une argile non drainee, surcharge en crete.
// Voir docs/validation/cas-ecole-fouille-argile.md.
import { describe, expect, it } from 'vitest';
import { verifierTalus, type DonneesTalus } from '../src/talus';

const cu = 24;
const gamma = 17.3;
const q = 5;
function donnees(H: number, cercle: DonneesTalus['cercle']): DonneesTalus {
  return {
    generation: '1re', profilNormatif: 'recommande', risque: 'normal', approche: 'DA1', cc: 'CC2',
    profil: [{ x: -30, y: H }, { x: 0, y: H }, { x: 0.0001, y: 0 }, { x: 30, y: 0 }],
    couches: [{ nom: 'Argile', base: -40, gamma, gammaSat: gamma, drainage: 'non_draine', cu }],
    piezo: null, bandes: [{ x0: -30, x1: 0, q, nature: 'G' }], cercle,
  };
}
// Quart de cercle centre en crete, R = H : Sf = π cu / ((2/3) γ H + q). Sf = 2 donne H = 2,835 m.
const Hmanuel = (Math.PI * cu - 2 * q) / ((2 / 3) * gamma * 2);

/** Moment resistant et moteur integres a la main (200 000 bandes), cercle centre (0, H + e), R = H + e. */
function mainCercle(H: number, e: number): number {
  const R = H + e;
  const a = Math.sqrt(R * R - e * e);
  const theta = Math.PI / 2 - Math.asin(e / R);
  let M = 0;
  const n = 200000;
  for (let i = 0; i < n; i++) {
    const x = -a + ((i + 0.5) * a) / n;
    const yb = R - Math.sqrt(R * R - x * x);
    M += (gamma * (H - yb) + q) * -x * (a / n);
  }
  return (cu * R * R * theta) / M;
}

describe('cas d ecole : fouille verticale en argile, hauteur critique pour Sf = 2', () => {
  it('formule du manuel : H = 2,835 m pour Sf = 2', () => {
    expect(Hmanuel).toBeCloseTo(2.835, 3);
    expect(mainCercle(Hmanuel, 1e-4)).toBeCloseTo(2.0, 2);
  });
  it('cercle du manuel impose : F = 1,88, sous la valeur exacte 1,99 (m_α ≥ 0,2 et 50 tranches a l arriere quasi vertical)', () => {
    const F = verifierTalus(donnees(Hmanuel, { xc: 0, yc: Hmanuel + 0.05, R: Math.hypot(0.0001, Hmanuel + 0.05) })).caracteristique.F;
    expect(mainCercle(Hmanuel, 0.05)).toBeCloseTo(1.993, 3);
    expect(F).toBeCloseTo(1.882, 2);
    expect(F).toBeLessThan(mainCercle(Hmanuel, 0.05));
  });
  it('le cercle critique est plus defavorable que le quart de cercle : F = 1,71 a H = 2,835 m, Sf = 2 a H ≈ 2,45 m', () => {
    expect(verifierTalus(donnees(Hmanuel, null)).caracteristique.F).toBeCloseTo(1.71, 1);
    expect(verifierTalus(donnees(2.449, null)).caracteristique.F).toBeCloseTo(2.0, 1);
  });
});
