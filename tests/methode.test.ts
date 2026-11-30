// B5a : methode de calcul du noyau (Bishop par defaut ; Spencer, Morgenstern-Price, Janbu). A ne pas modifier.
import { describe, expect, it } from 'vitest';
import { analyserCercle, type CombinaisonStabilite, type CoucheTalus, type DonneesBishop } from 'sol-ec7';
import { verifierTalus, type DonneesTalus } from '../src/talus';

// Talus de base de talus.test.ts (cas B de sol-ec7), cercle impose (0 : pas de recherche).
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

// Valeurs de la methode de Bishop avant B5a (sans methode) : a ne pas modifier.
const GOLDEN_CARACTERISTIQUE = 1.9923945843564;
const GOLDEN_COMBINAISONS = [1.4537987130282035, 1.4467000576458184];

describe('B5a : defaut Bishop', () => {
  it('sans methode, les nombres sont ceux d avant B5a (1e-12)', () => {
    const r = verifierTalus(base());
    expect(r.caracteristique.F).toBeCloseTo(GOLDEN_CARACTERISTIQUE, 12);
    expect(r.combinaisons.map((c) => c.F)[0]).toBeCloseTo(GOLDEN_COMBINAISONS[0], 12);
    expect(r.combinaisons.map((c) => c.F)[1]).toBeCloseTo(GOLDEN_COMBINAISONS[1], 12);
  });

  it('methode bishop explicite : memes nombres que sans methode (1e-12)', () => {
    const sans = verifierTalus(base());
    const avec = verifierTalus({ ...base(), methode: 'bishop' });
    expect(avec.caracteristique.F).toBeCloseTo(sans.caracteristique.F, 12);
    sans.combinaisons.forEach((c, i) => expect(avec.combinaisons[i].F).toBeCloseTo(c.F, 12));
    expect(avec.caracteristique.resultat.methode).toBe('bishop');
    expect(avec.caracteristique.resultat.lambda).toBeNull();
  });
});

describe('B5a : Spencer et Morgenstern-Price', () => {
  it('Spencer : F caracteristique = analyserCercle de sol-ec7 avec methode spencer, sur le meme cercle', () => {
    const un = { valeur: 1, source: 'valeur caractéristique, coefficient à 1' };
    const comb: CombinaisonStabilite = {
      nom: 'caractéristique',
      mode: 'actions',
      actions: { gG_dst: un, gG_stb: un, gQ_dst: un, gQ_stb: { valeur: 0, source: 'action variable favorable non comptée' } },
      sol: { gPhi: un, gC: un, gCu: un },
      gRe: un,
    };
    const couches: CoucheTalus[] = [
      { nom: 'Limon', base: 4, gamma: 19, gammaSat: 20, drainage: 'draine', phi: (30 * Math.PI) / 180, c: 5 },
      { nom: 'Argile', base: -40, gamma: 20, gammaSat: 21, drainage: 'non_draine', cu: 60 },
    ];
    const d: DonneesBishop = {
      profil: base().profil,
      couches,
      piezo: base().piezo,
      gammaW: 9.81,
      bandes: [],
      combinaison: comb,
      nbTranches: 50,
      methode: 'spencer',
    };
    const attendu = analyserCercle(d, { xc: 2, yc: 16, R: 15 });
    if (!attendu.valide) throw new Error(attendu.motif);

    const r = verifierTalus({ ...base(), methode: 'spencer' });
    expect(r.caracteristique.resultat.methode).toBe('spencer');
    expect(r.caracteristique.F).toBeCloseTo(attendu.F, 10);
    // Spencer n'est pas Bishop sur ce cas : la methode est bien appliquee.
    expect(Math.abs(r.caracteristique.F - GOLDEN_CARACTERISTIQUE)).toBeGreaterThan(1e-6);
  });

  it('Spencer et M-P rendent un lambda ; Janbu rend sa methode', () => {
    const spencer = verifierTalus({ ...base(), methode: 'spencer' });
    expect(spencer.caracteristique.resultat.lambda).not.toBeNull();
    const mp = verifierTalus({ ...base(), methode: 'morgenstern-price', fonction: 'demi-sinus' });
    expect(mp.caracteristique.resultat.methode).toBe('morgenstern-price');
    expect(mp.caracteristique.resultat.lambda).not.toBeNull();
    const janbu = verifierTalus({ ...base(), methode: 'janbu' });
    expect(janbu.caracteristique.resultat.methode).toBe('janbu');
  });

  it('fonction constante et demi-sinus donnent deux resultats M-P valides', () => {
    const c = verifierTalus({ ...base(), methode: 'morgenstern-price', fonction: 'constante' });
    const s = verifierTalus({ ...base(), methode: 'morgenstern-price', fonction: 'demi-sinus' });
    expect(Number.isFinite(c.caracteristique.F)).toBe(true);
    expect(Number.isFinite(s.caracteristique.F)).toBe(true);
  });

  it('methode inconnue : refusee par le noyau', () => {
    expect(() => verifierTalus({ ...base(), methode: 'inconnue' as unknown as 'bishop' })).toThrow();
  });
});
