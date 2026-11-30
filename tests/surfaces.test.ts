// B5b : surfaces du noyau (entree-sortie, blocs, polyligne imposee). A ne pas modifier.
import { describe, expect, it } from 'vitest';
import { analyserSurface, type CombinaisonStabilite, type CoucheTalus, type DonneesBishop, type Point } from 'sol-ec7';
import { facteurCaracteristique, verifierTalus, type DonneesTalus } from '../src/talus';

// Talus de base de methode.test.ts, sans cercle impose : la surface est saisie par l'essai.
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
    cercle: null,
  };
}

// Valeur de la methode de Bishop avant B5b, cercle impose de methode.test.ts : a ne pas modifier.
const GOLDEN_CERCLE_IMPOSE = 1.9923945843564;

// Coefficients a 1, comme dans src/talus.ts : pour recalculer la surface avec le moteur.
const un = { valeur: 1, source: 'valeur caractéristique, coefficient à 1' };
const COMBINAISON: CombinaisonStabilite = {
  nom: 'caractéristique',
  mode: 'actions',
  actions: { gG_dst: un, gG_stb: un, gQ_dst: un, gQ_stb: { valeur: 0, source: 'ignoré' } },
  sol: { gPhi: un, gC: un, gCu: un },
  gRe: un,
};

function donneesMoteur(methode: 'spencer' | 'bishop'): DonneesBishop {
  const couches: CoucheTalus[] = [
    { nom: 'Limon', base: 4, gamma: 19, gammaSat: 20, drainage: 'draine', phi: (30 * Math.PI) / 180, c: 5 },
    { nom: 'Argile', base: -40, gamma: 20, gammaSat: 21, drainage: 'non_draine', cu: 60 },
  ];
  const b = base();
  return {
    profil: b.profil,
    couches,
    piezo: b.piezo,
    gammaW: 9.81,
    bandes: [],
    combinaison: COMBINAISON,
    nbTranches: 50,
    methode,
  };
}

/** Abscisses ou le cercle (xc, yc, R) coupe le terrain du profil, par balayage fin. */
function croisementsTerrain(c: { xc: number; yc: number; R: number }, profil: Point[]): number[] {
  const terrain = (x: number): number => {
    if (x <= profil[0].x) return profil[0].y;
    for (let i = 0; i + 1 < profil.length; i++) {
      const p = profil[i];
      const q = profil[i + 1];
      if (x <= q.x) return p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x);
    }
    return profil[profil.length - 1].y;
  };
  const g = (x: number): number => Math.hypot(x - c.xc, terrain(x) - c.yc) - c.R;
  const xs: number[] = [];
  const pas = 0.001;
  for (let x = profil[0].x; x < profil[profil.length - 1].x; x += pas) {
    const g0 = g(x);
    const g1 = g(x + pas);
    if (g0 * g1 <= 0 && g0 !== g1) xs.push(x + (pas * g0) / (g0 - g1));
  }
  return xs;
}

describe('B5b : defaut inchange', () => {
  it('sans surface, le cercle impose donne les nombres d avant B5b (1e-12)', () => {
    const r = verifierTalus({ ...base(), cercle: { xc: 2, yc: 16, R: 15 } });
    expect(r.caracteristique.F).toBeCloseTo(GOLDEN_CERCLE_IMPOSE, 12);
    expect(r.caracteristique.polyligne).toBeNull();
    expect(r.caracteristique.cercle).not.toBeNull();
  });

  it('surface absente ou explicitement undefined : memes nombres', () => {
    const sans = verifierTalus({ ...base(), cercle: { xc: 2, yc: 16, R: 15 } });
    const avec = verifierTalus({ ...base(), cercle: { xc: 2, yc: 16, R: 15 }, surface: undefined });
    expect(avec.caracteristique.F).toBeCloseTo(sans.caracteristique.F, 12);
  });
});

describe('B5b : entree-sortie', () => {
  it('le cercle rendu coupe le terrain dans chacune des deux plages', () => {
    const r = verifierTalus({
      ...base(),
      surface: { type: 'entree-sortie', xEntree: [-5, 0], xSortie: [12, 20] },
    });
    const c = r.caracteristique.cercle;
    expect(c).not.toBeNull();
    expect(r.caracteristique.polyligne).toBeNull();
    const xs = croisementsTerrain(c!, base().profil);
    // Le moteur pousse souvent le point d'entree ou de sortie au bord de sa plage : tolerance 1e-3 m.
    expect(xs.some((x) => x >= -5 - 1e-3 && x <= 0 + 1e-3), 'une intersection dans la plage d entree').toBe(true);
    expect(xs.some((x) => x >= 12 - 1e-3 && x <= 20 + 1e-3), 'une intersection dans la plage de sortie').toBe(true);
  });

  it('la hauteur critique reste disponible sur un cercle d entree-sortie', () => {
    const F = facteurCaracteristique({ ...base(), surface: { type: 'entree-sortie', xEntree: [-5, 0], xSortie: [12, 20] } });
    expect(F).toBeGreaterThan(0);
  });
});

describe('B5b : polyligne imposee', () => {
  const points: Point[] = [
    { x: -2, y: 10 },
    { x: 4, y: 5 },
    { x: 10, y: 2 },
    { x: 18, y: 0 },
  ];

  it('avec Spencer, F caracteristique = analyserSurface du moteur sur la meme polyligne (1e-12)', () => {
    const r = verifierTalus({ ...base(), methode: 'spencer', surface: { type: 'polyligne', points } });
    const attendu = analyserSurface(donneesMoteur('spencer'), { points });
    expect(attendu.valide).toBe(true);
    if (!attendu.valide) return;
    expect(r.caracteristique.F).toBeCloseTo(attendu.F, 12);
    expect(r.caracteristique.cercle).toBeNull();
    expect(r.caracteristique.polyligne).toEqual(points);
  });

  it('facteur de securite caracteristique refuse : la hauteur critique suppose un cercle', () => {
    expect(() => facteurCaracteristique({ ...base(), methode: 'spencer', surface: { type: 'polyligne', points } })).toThrow(/cercle/);
  });
});

describe('B5b : blocs et refus de Bishop', () => {
  const MESSAGE = 'Bishop simplifié suppose une surface circulaire : choisir Spencer, Morgenstern-Price ou Janbu.';

  it('blocs sans methode (Bishop) : erreur en francais', () => {
    expect(() =>
      verifierTalus({ ...base(), surface: { type: 'blocs', xEntree: [-5, 0], xSortie: [12, 20], segments: 2 } })
    ).toThrow(MESSAGE);
  });

  it('polyligne avec methode bishop explicite : meme erreur', () => {
    expect(() =>
      verifierTalus({
        ...base(),
        methode: 'bishop',
        surface: { type: 'polyligne', points: [{ x: -2, y: 10 }, { x: 4, y: 5 }, { x: 18, y: 0 }] },
      })
    ).toThrow(MESSAGE);
  });

  it('blocs avec Janbu : un bloc, pas de cercle, polyligne de la surface rendue', () => {
    const r = verifierTalus({
      ...base(),
      methode: 'janbu',
      surface: { type: 'blocs', xEntree: [-5, 0], xSortie: [12, 20], segments: 2 },
    });
    expect(r.caracteristique.cercle).toBeNull();
    expect(r.caracteristique.polyligne).not.toBeNull();
    expect(r.caracteristique.polyligne!.length).toBeGreaterThanOrEqual(3);
    expect(r.caracteristique.F).toBeGreaterThan(0);
  }, 120000);

  it('blocs : meme graine, meme resultat (deterministe)', () => {
    const d: DonneesTalus = {
      ...base(),
      methode: 'spencer',
      surface: { type: 'blocs', xEntree: [-5, 0], xSortie: [12, 20], segments: 2 },
    };
    expect(verifierTalus(d).caracteristique.F).toBe(verifierTalus(d).caracteristique.F);
  }, 120000);

  it('hauteur critique refusee pour des blocs', () => {
    expect(() =>
      facteurCaracteristique({
        ...base(),
        methode: 'janbu',
        surface: { type: 'blocs', xEntree: [-5, 0], xSortie: [12, 20], segments: 2 },
      })
    ).toThrow(/cercle/);
  }, 120000);
});
