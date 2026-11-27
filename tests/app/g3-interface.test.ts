// Lot G3 : glissement plan, eau libre et Fellenius dans l'application. A ne pas modifier.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lireSaisie, relire, saisieParDefaut, serialiser, verifier, type Saisie } from '../../app/src/form';
import { verdictsHtml } from '../../app/src/vue';
import { noteDuCalcul } from '../../app/src/note';
import { coupe, vuesDisponibles } from '../../app/src/dessin';
import { fellenius, glissementPlan, rechercherPlan } from '../../src/plan';

const lire = (s: Saisie) => {
  const l = lireSaisie(s);
  if (!l.ok) throw new Error(l.message);
  return l.calcul;
};
const avecPlan = (extra: Partial<Saisie> = {}): Saisie => ({ ...saisieParDefaut(), planActif: true, planDepart: '15', planBeta: '', ...extra });
const cartouche = { projet: '', element: '', date: '2026-11-27' };

describe('G3 : saisie', () => {
  it('par defaut : pas de plan, pas d eau libre ; champs vides', () => {
    const s = saisieParDefaut();
    expect(s.planActif).toBe(false);
    expect(s.planDepart).toBe('15');
    expect(s.planBeta).toBe('');
    expect(s.eauLibre).toBe('');
    const c = lire(s);
    expect(c.plan).toBe(null);
    expect(c.eauLibre).toBe(null);
  });
  it('lecture : depart et beta en nombres, beta vide = recherche, eau libre lue', () => {
    expect(lire(avecPlan()).plan).toEqual({ depart: 15, beta: null });
    expect(lire(avecPlan({ planBeta: '20,5' })).plan).toEqual({ depart: 15, beta: 20.5 });
    expect(lire(avecPlan({ eauLibre: '3' })).eauLibre).toBe(3);
  });
  it('refus : depart illisible, beta hors ]0 ; 90[, eau libre illisible', () => {
    for (const extra of [{ planDepart: 'x' }, { planDepart: '' }, { planBeta: '0' }, { planBeta: '90' }, { planBeta: 'a' }, { eauLibre: 'z' }]) {
      expect(lireSaisie(avecPlan(extra)).ok).toBe(false);
    }
    // Sans plan, les champs du plan ne sont pas lus.
    expect(lireSaisie({ ...saisieParDefaut(), planDepart: 'x', planBeta: '0' }).ok).toBe(true);
  });
  it('serialisation : aller-retour, ancien fichier relu avec les valeurs par defaut', () => {
    const s = avecPlan({ planBeta: '22', eauLibre: '2' });
    expect(relire(serialiser(s))).toEqual(s);
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    for (const k of ['planActif', 'planDepart', 'planBeta', 'eauLibre']) delete ancien[k];
    const r = relire(JSON.stringify(ancien));
    expect(r.planActif).toBe(false);
    expect(r.planDepart).toBe('15');
    expect(r.planBeta).toBe('');
    expect(r.eauLibre).toBe('');
  });
});

describe('G3 : resultat', () => {
  it('sans plan : plan nul ; Fellenius toujours rendu sur le cercle caracteristique', () => {
    const c = lire(saisieParDefaut());
    const r = verifier(c);
    expect(r.plan).toBe(null);
    const d = c.donnees;
    expect(r.fellenius).toBeCloseTo(fellenius(r.caracteristique.resultat, d.couches), 12);
    expect(r.fellenius).toBeLessThanOrEqual(r.caracteristique.F + 1e-9);
  });
  it('plan recherche : caracteristique = rechercherPlan a coefficients 1, une entree par combinaison', () => {
    const c = lire(avecPlan({ eauLibre: '1' }));
    const r = verifier(c);
    const d = c.donnees;
    const attendu = rechercherPlan({ profil: d.profil, couches: d.couches, piezo: d.piezo, bandes: d.bandes, eauLibre: 1, depart: 15 });
    expect(r.plan!.caracteristique.F).toBeCloseTo(attendu.F, 9);
    expect(r.plan!.caracteristique.beta).toBeCloseTo(attendu.beta, 9);
    expect(r.plan!.combinaisons.map((x) => x.nom)).toEqual(r.combinaisons.map((x) => x.nom));
    for (const x of r.plan!.combinaisons) {
      expect(x.taux).toBeCloseTo(x.resultat.taux, 12);
      expect(x.F).toBeCloseTo(x.resultat.F, 12);
      expect(x.conforme).toBe(x.taux <= 1);
    }
  });
  it('plan impose : beta saisi pour toutes les combinaisons', () => {
    const c = lire(avecPlan({ planBeta: '25' }));
    const r = verifier(c);
    const d = c.donnees;
    const attendu = glissementPlan({ profil: d.profil, couches: d.couches, piezo: d.piezo, bandes: d.bandes, eauLibre: null, depart: 15, beta: 25 });
    expect(r.plan!.caracteristique.F).toBeCloseTo(attendu.F, 9);
    for (const x of r.plan!.combinaisons) expect(x.resultat.beta).toBe(25);
  });
  it('seuil Fmin : verdict global du plan, taux = Fmin / F', () => {
    const r = verifier(lire(avecPlan({ Fmin: '1,5' })));
    const F = r.plan!.caracteristique.F;
    expect(r.plan!.global).toEqual({ F, Fmin: 1.5, taux: 1.5 / F, conforme: 1.5 / F <= 1 });
    expect(verifier(lire(avecPlan())).plan!.global).toBe(null);
  });
});

describe('G3 : affichage, dessin, note, pages', () => {
  it('vue : une carte par combinaison du plan, une carte caracteristique du plan, Fellenius dans la carte caracteristique', () => {
    const r = verifier(lire(avecPlan()));
    const html = verdictsHtml(r);
    for (const x of r.plan!.combinaisons) expect(html).toContain(`data-verification="plan-${x.nom}"`);
    expect(html).toContain('data-verification="plan-caracteristique"');
    const carte = html.match(/data-verification="caracteristique">[\s\S]*?<\/div>/)![0];
    expect(carte).toContain('class="fellenius"');
    expect(html).not.toContain('data-verification="fellenius"');
    expect(verdictsHtml(verifier(lire(saisieParDefaut())))).not.toContain('data-verification="plan-');
  });
  it('coupe : plan de glissement et eau libre dessines, sans NaN', () => {
    const c = lire(avecPlan({ eauLibre: '2' }));
    const r = verifier(c);
    const svg = coupe(c, r, vuesDisponibles(r)[0], { cotes: true, tranches: true });
    expect(svg).toContain('class="plan-glissement"');
    expect(svg).toContain('class="eau-libre"');
    expect(svg).not.toMatch(/NaN|Infinity/);
    const svg0 = coupe(lire(saisieParDefaut()), verifier(lire(saisieParDefaut())), vuesDisponibles(verifier(lire(saisieParDefaut())))[0], { cotes: true, tranches: true });
    expect(svg0).not.toContain('class="plan-glissement"');
    expect(svg0).not.toContain('class="eau-libre"');
  });
  it('note : une verification de plus par combinaison du plan, et une pour son seuil', () => {
    const c0 = lire(saisieParDefaut());
    const n0 = noteDuCalcul(c0, verifier(c0), cartouche);
    const c1 = lire(avecPlan());
    const r1 = verifier(c1);
    const n1 = noteDuCalcul(c1, r1, cartouche);
    expect(n1.verifications.length).toBe(n0.verifications.length + r1.plan!.combinaisons.length);
    const c2 = lire(avecPlan({ Fmin: '1,5' }));
    const n2 = noteDuCalcul(c2, verifier(c2), cartouche);
    const c3 = lire({ ...saisieParDefaut(), Fmin: '1,5' });
    const n3 = noteDuCalcul(c3, verifier(c3), cartouche);
    expect(n2.verifications.length).toBe(n3.verifications.length + r1.plan!.combinaisons.length + 1);
    expect(n1.verifications.filter((v) => v.nom.toLowerCase().includes('plan')).length).toBe(r1.plan!.combinaisons.length);
  });
  it('pages : champs en francais et en anglais', () => {
    for (const p of ['app/index.html', 'app/en/index.html']) {
      const h = readFileSync(p, 'utf8');
      for (const ch of ['planActif', 'planDepart', 'planBeta', 'eauLibre']) expect(h).toContain(`data-champ="${ch}"`);
    }
  });
});
