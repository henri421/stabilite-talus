// Hauteur critique d'un talus semblable : coupe dilatee, F(H_c) = cible, cas d'ecole de la fouille en argile.
import { describe, expect, it } from 'vitest';
import { facteurCaracteristique, type DonneesTalus } from '../src/talus';
import { hauteurCritiqueTalus, talusSemblable } from '../src/critique';

const argile = (H: number, cu = 30, gamma = 20): DonneesTalus => ({
  generation: '1re',
  profilNormatif: 'recommande',
  risque: 'normal' as DonneesTalus['risque'],
  approche: 'DA1',
  cc: 'CC2',
  profil: [
    { x: -3 * H, y: H },
    { x: 0, y: H },
    { x: 0.001, y: 0 },
    { x: 3 * H, y: 0 },
  ],
  couches: [{ nom: 'argile', drainage: 'non_draine', base: -H, gamma, gammaSat: gamma, cu }],
  piezo: null,
  bandes: [],
  cercle: null,
});

describe('hauteur critique', () => {
  it('coupe semblable : profil, couches, bandes et cercle dilatés autour du pied', () => {
    const d = { ...argile(2), bandes: [{ x0: -4, x1: -2, q: 10, nature: 'Q' as const }], cercle: { xc: 1, yc: 4, R: 5 } };
    const s = talusSemblable(d, 1.5);
    expect(s.profil[1]).toEqual({ x: 0, y: 3 });
    expect(s.couches[0].base).toBeCloseTo(-3, 12);
    expect(s.bandes[0]).toMatchObject({ x0: -6, x1: -3, q: 10 });
    expect(s.cercle).toEqual({ xc: 1.5, yc: 6, R: 7.5 });
  });

  it('F(H_c) = cible et H_c proportionnel à c_u / γ en argile non drainée', () => {
    const r = hauteurCritiqueTalus(argile(2), 1);
    expect(r.H0).toBe(2);
    expect(Math.abs(facteurCaracteristique(talusSemblable(argile(2), r.Hc / 2)) - 1)).toBeLessThan(0.01);
    // Similitude : H_c ne depend que de c_u / gamma, a la discretisation pres.
    const r2 = hauteurCritiqueTalus(argile(2, 60), 1);
    expect(r2.Hc / r.Hc).toBeCloseTo(2, 1);
    // Fouille verticale en argile : N_s = gamma H_c / c_u = 3,83 pour le cercle critique theorique ;
    // Bishop a 80 tranches sur la face verticale donne environ 4,0.
    expect((r.Hc * 20) / 30).toBeGreaterThan(3.7);
    expect((r.Hc * 20) / 30).toBeLessThan(4.2);
  }, 60000);

  it('cible 1,5 : plus bas que la rupture', () => {
    const r1 = hauteurCritiqueTalus(argile(2), 1);
    const r15 = hauteurCritiqueTalus(argile(2), 1.5);
    expect(r15.Hc).toBeLessThan(r1.Hc);
    expect(r15.Hc).toBeCloseTo(r1.Hc / 1.5, 1);
  }, 60000);

  it('sol sans cohésion : pas de hauteur critique', () => {
    const d: DonneesTalus = {
      ...argile(4),
      profil: [{ x: -30, y: 4 }, { x: 0, y: 4 }, { x: 8, y: 0 }, { x: 40, y: 0 }],
      couches: [{ nom: 'sable', drainage: 'draine', base: -30, gamma: 18, gammaSat: 20, phiDeg: 35, c: 0 }],
    };
    expect(() => hauteurCritiqueTalus(d, 1)).toThrow(/hauteur critique/);
  }, 60000);
});
