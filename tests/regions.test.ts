// B5c : matériaux en polygones du noyau (DonneesTalus.regions). A ne pas modifier.
import { describe, expect, it } from 'vitest';
import { verifierTalus, type DonneesTalus } from '../src/talus';

// Talus 1/1 de 10 m, limon drainé sur argile non drainée, ligne piézométrique, cercle imposé (base de talus.test.ts).
function base(): DonneesTalus {
  return {
    generation: '1re',
    profilNormatif: 'recommande',
    risque: 'normal',
    approche: 'DA1',
    cc: 'CC2',
    profil: [{ x: -25, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }, { x: 35, y: 0 }],
    couches: [
      { nom: 'Limon', base: 4, gamma: 19, gammaSat: 20, drainage: 'draine', phiDeg: 30, c: 5 },
      { nom: 'Argile', base: -40, gamma: 20, gammaSat: 21, drainage: 'non_draine', cu: 60 },
    ],
    piezo: [{ x: -25, y: 7 }, { x: 0, y: 7 }, { x: 10, y: 0 }, { x: 35, y: 0 }],
    bandes: [],
    cercle: { xc: 2, yc: 16, R: 15 },
  };
}

// Un rectangle qui recouvre tout le limon (au-dessus de la cote 4), avec les paramètres exacts du limon.
const LIMON_EN_REGION = {
  contour: [{ x: -60, y: 4 }, { x: 60, y: 4 }, { x: 60, y: 30 }, { x: -60, y: 30 }],
  couche: { nom: 'Limon', base: 4, gamma: 19, gammaSat: 20, drainage: 'draine' as const, phiDeg: 30, c: 5 },
};

// Lentille faible (φ' = 8°, c' = 0) traversée par le cercle imposé, dans le talus.
const LENTILLE = {
  contour: [{ x: -4, y: 1 }, { x: 8, y: 1 }, { x: 8, y: 6 }, { x: -4, y: 6 }],
  couche: { nom: 'Lentille', base: 1, gamma: 18, gammaSat: 19, drainage: 'draine' as const, phiDeg: 8, c: 0 },
};

describe('B5c : noyau sans région', () => {
  it('absente ou vide : même F caractéristique à 1e-12', () => {
    const sans = verifierTalus(base());
    const vide = verifierTalus({ ...base(), regions: [] });
    expect(Math.abs(vide.caracteristique.F - sans.caracteristique.F)).toBeLessThanOrEqual(1e-12);
    expect(vide.tauxMax).toBeCloseTo(sans.tauxMax, 12);
  });
});

describe('B5c : noyau avec région', () => {
  it('une région qui recouvre le limon avec ses paramètres donne le même F à 1e-9', () => {
    const sans = verifierTalus(base());
    const avec = verifierTalus({ ...base(), regions: [LIMON_EN_REGION] });
    expect(Math.abs(avec.caracteristique.F - sans.caracteristique.F)).toBeLessThanOrEqual(1e-9);
  }, 60000);

  it('une lentille faible dans le talus fait baisser F', () => {
    const sans = verifierTalus(base());
    const avec = verifierTalus({ ...base(), regions: [LENTILLE] });
    expect(avec.caracteristique.F).toBeLessThan(sans.caracteristique.F);
  }, 60000);

  it('contour de moins de 3 points refusé, message en français', () => {
    const invalide = { ...LENTILLE, contour: LENTILLE.contour.slice(0, 2) };
    expect(() => verifierTalus({ ...base(), regions: [invalide] })).toThrow(/au moins 3 sommets/);
    expect(() => verifierTalus({ ...base(), regions: [invalide] })).toThrow(/^La région /);
  });
});
