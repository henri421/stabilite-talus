// B5a : choix de la methode dans l'application (liste, cablage, entrees, note, format, anglais). A ne pas modifier.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { definirLangue } from 'aedificium-ui';
import { lireSaisie, relire, saisieParDefaut, serialiser } from '../../app/src/form';
import { noteDuCalcul } from '../../app/src/note';
import { blocEntrees } from '../../app/src/vue';
import { calculer, impose } from './_commun';

const cartouche = { projet: '', element: '', date: '2026-11-30' };
const CHOIX = ['bishop', 'spencer', 'mp-constante', 'mp-demi-sinus', 'janbu'] as const;

describe('B5a : defaut et correspondance avec le noyau', () => {
  it('par defaut : Bishop, aucune methode ni fonction passee au noyau', () => {
    const s = saisieParDefaut();
    expect(s.methode).toBe('bishop');
    const d = lireSaisie(s);
    if (!d.ok) throw new Error(d.message);
    expect(d.calcul.donnees.methode).toBeUndefined();
    expect(d.calcul.donnees.fonction).toBeUndefined();
  });

  it('chaque choix de la liste correspond a la methode et a la fonction du noyau', () => {
    const attendu: Record<(typeof CHOIX)[number], [string | undefined, string | undefined]> = {
      bishop: [undefined, undefined],
      spencer: ['spencer', undefined],
      'mp-constante': ['morgenstern-price', 'constante'],
      'mp-demi-sinus': ['morgenstern-price', 'demi-sinus'],
      janbu: ['janbu', undefined],
    };
    for (const choix of CHOIX) {
      const l = lireSaisie({ ...saisieParDefaut(), methode: choix });
      if (!l.ok) throw new Error(l.message);
      expect([l.calcul.donnees.methode, l.calcul.donnees.fonction], choix).toEqual(attendu[choix]);
    }
  });

  it('Spencer change le resultat ; sans methode, le resultat est celui de Bishop', () => {
    const { r } = calculer({ ...impose(), methode: 'spencer' });
    expect(r.caracteristique.resultat.methode).toBe('spencer');
    const bishop = calculer(impose()).r;
    expect(bishop.caracteristique.resultat.methode).toBe('bishop');
  });
});

describe('B5a : entrees et note', () => {
  it('ligne Methode dans les entrees ; lambda dans la note pour Spencer et M-P, pas pour Bishop', () => {
    const { calcul, r } = calculer({ ...impose(), methode: 'spencer' });
    expect(JSON.stringify(blocEntrees(calcul))).toContain('Spencer');
    expect(JSON.stringify(noteDuCalcul(calcul, r, cartouche))).toContain('λ');

    const b = calculer(impose());
    expect(JSON.stringify(blocEntrees(b.calcul))).not.toContain('Spencer');
    expect(JSON.stringify(noteDuCalcul(b.calcul, b.r, cartouche))).not.toContain('λ');

    const mp = calculer({ ...impose(), methode: 'mp-demi-sinus' });
    expect(JSON.stringify(noteDuCalcul(mp.calcul, mp.r, cartouche))).toContain('λ');
  });
});

describe('B5a : format', () => {
  it('aller-retour avec une methode ; ancien fichier relu en Bishop ; valeur inconnue ramenee a Bishop', () => {
    const s = { ...saisieParDefaut(), methode: 'janbu' as const };
    expect(relire(serialiser(s))).toEqual(s);

    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.methode;
    expect(relire(JSON.stringify(ancien)).methode).toBe('bishop');

    const inconnu = JSON.parse(serialiser(saisieParDefaut()));
    inconnu.methode = 'autre';
    expect(relire(JSON.stringify(inconnu)).methode).toBe('bishop');
  });
});

describe('B5a : pages et anglais', () => {
  const fr = readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');
  const en = readFileSync(new URL('../../app/en/index.html', import.meta.url), 'utf8');

  it('la liste Methode existe dans les deux pages, avec les cinq choix', () => {
    for (const html of [fr, en]) {
      expect(html).toContain('data-champ="methode"');
      for (const v of CHOIX) expect(html).toContain(`value="${v}"`);
    }
  });

  it('libelles anglais sans accent ni mot francais', () => {
    definirLangue('en');
    try {
      const libelles = [...en.matchAll(/<option value="(?:bishop|spencer|mp-constante|mp-demi-sinus|janbu)">([^<]*)<\/option>/g)].map((m) => m[1]);
      expect(libelles).toHaveLength(5);
      for (const l of libelles) {
        expect(l).not.toMatch(/[éèàçôêâîù]/);
        expect(l).not.toMatch(/fonction/i);
      }
      const { calcul, r } = calculer({ ...impose(), methode: 'spencer' });
      expect(JSON.stringify(blocEntrees(calcul))).not.toMatch(/Méthode|Aucune/);
      expect(JSON.stringify(noteDuCalcul(calcul, r, cartouche))).not.toMatch(/Méthode/);
    } finally {
      definirLangue('fr');
    }
  });
});
