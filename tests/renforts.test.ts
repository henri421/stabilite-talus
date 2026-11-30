// B5d : renforts généraux du noyau (DonneesTalus.renforts). A ne pas modifier.
import { describe, expect, it } from 'vitest';
import { analyserCercle, type CombinaisonStabilite, type DonneesBishop } from 'sol-ec7';
import { talusSemblable } from '../src/critique';
import { verifierTalus, type DonneesTalus, type RenfortTalus } from '../src/talus';

// Talus 1/1 de 10 m, limon drainé sur argile non drainée, ligne piézométrique, cercle imposé (base de regions.test.ts).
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

// Talus à crête à gauche : le sens du glissement est -1 (moteur). Clou horizontal à y = 1,5 m, tête à
// x = 12 m (face du talus), tiré vers la gauche : il entre dans le cercle à droite, sort à gauche, dans
// la partie du cercle sous le terrain (arc de glissement), et son ancrage stable est au-delà.
const CLOU_COUPE: RenfortTalus = {
  type: 'clou',
  x0: 12,
  y0: 1.5,
  L: 20,
  inclinaison: 0,
  sens: -1,
  Rt: 100,
  rpo: 10,
  Rtete: 500,
};

// Géosynthétique haut, à y = 9,5 m, dans le même sens : le cercle ne l'atteint pas.
const RENFORT_HORS: RenfortTalus = {
  type: 'geosynthetique',
  x0: -25,
  y0: 9.5,
  L: 10,
  inclinaison: 0,
  sens: -1,
  Rt: 100,
  rpo: 10,
};

// Coefficients à 1, comme la combinaison caractéristique du noyau (T ne dépend pas des coefficients).
const un = { valeur: 1, source: 'test' };
const UNITE: CombinaisonStabilite = {
  nom: 'caractéristique',
  mode: 'actions',
  actions: { gG_dst: un, gG_stb: un, gQ_dst: un, gQ_stb: { valeur: 0, source: 'test' } },
  sol: { gPhi: un, gC: un, gCu: un },
  gRe: un,
};

describe('B5d : noyau sans renfort', () => {
  it('absent ou vide : même F caractéristique à 1e-12', () => {
    const sans = verifierTalus(base());
    const vide = verifierTalus({ ...base(), renforts: [] });
    expect(Math.abs(vide.caracteristique.F - sans.caracteristique.F)).toBeLessThanOrEqual(1e-12);
    expect(vide.tauxMax).toBeCloseTo(sans.tauxMax, 12);
  });
});

describe('B5d : noyau avec renfort', () => {
  it('un clou qui coupe le cercle imposé fait monter F', () => {
    const sans = verifierTalus(base());
    const avec = verifierTalus({ ...base(), renforts: [CLOU_COUPE] });
    expect(avec.caracteristique.F).toBeGreaterThan(sans.caracteristique.F);
    expect(avec.caracteristique.resultat.renfortsGeneraux).toHaveLength(1);
  }, 60000);

  it('T retenu égal à celui de analyserCercle du moteur sur le même cercle', () => {
    const avec = verifierTalus({ ...base(), renforts: [CLOU_COUPE] });
    const donnees: DonneesBishop = {
      profil: base().profil,
      couches: [
        { nom: 'Limon', base: 4, gamma: 19, gammaSat: 20, drainage: 'draine', phi: (30 * Math.PI) / 180, c: 5 },
        { nom: 'Argile', base: -40, gamma: 20, gammaSat: 21, drainage: 'non_draine', cu: 60 },
      ],
      piezo: base().piezo,
      gammaW: 9.81,
      bandes: [],
      combinaison: UNITE,
      nbTranches: 50,
      renfortsGeneraux: [CLOU_COUPE],
    };
    const moteur = analyserCercle(donnees, { xc: 2, yc: 16, R: 15 });
    expect(moteur.valide).toBe(true);
    if (!moteur.valide) return;
    expect(avec.caracteristique.resultat.renfortsGeneraux[0].T).toBeCloseTo(moteur.renfortsGeneraux[0].T, 9);
    expect(avec.caracteristique.resultat.renfortsGeneraux[0].indice).toBe(0);
  }, 60000);

  it('un renfort hors du cercle n\'apparaît pas et ne change pas F', () => {
    const sans = verifierTalus(base());
    const hors = verifierTalus({ ...base(), renforts: [RENFORT_HORS] });
    expect(hors.caracteristique.resultat.renfortsGeneraux).toHaveLength(0);
    expect(Math.abs(hors.caracteristique.F - sans.caracteristique.F)).toBeLessThanOrEqual(1e-12);
  }, 60000);

  it('la hauteur critique dilate la position et la longueur des renforts', () => {
    const d = { ...base(), renforts: [CLOU_COUPE] };
    const s = talusSemblable(d, 2);
    expect(s.renforts?.[0]).toMatchObject({ x0: 24, y0: 3, L: 40, Rt: 100, rpo: 10 });
  });
});
