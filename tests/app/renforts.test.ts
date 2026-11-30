// B5d : renforts généraux dans l'application (saisie, format, dessin, note, anglais). A ne pas modifier.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { definirLangue } from 'aedificium-ui';
import { lireSaisie, relire, saisieParDefaut, serialiser, type RenfortSaisie, type Saisie } from '../../app/src/form';
import { coupe } from '../../app/src/dessin';
import { noteDuCalcul } from '../../app/src/note';
import { textes } from '../../app/src/textes';
import { blocEntrees } from '../../app/src/vue';
import { calculer, impose } from './_commun';

const cartouche = { projet: '', element: '', date: '2026-11-30' };

// Talus et cercle de tests/renforts.test.ts (le clou coupe le cercle imposé).
const TALUS = {
  profil: [{ x: '-25', y: '10' }, { x: '0', y: '10' }, { x: '10', y: '0' }, { x: '35', y: '0' }],
  piezo: [{ x: '-25', y: '7' }, { x: '0', y: '7' }, { x: '10', y: '0' }, { x: '35', y: '0' }],
  xc: '2',
  yc: '16',
  R: '15',
};
const SAISIE_IMPOSEE: Partial<Saisie> = { ...impose(), ...TALUS };

// Talus à crête à gauche : sens de glissement -1 ; le clou, tiré vers la gauche depuis la face, coupe le cercle.
const CLOU_COUPE: RenfortSaisie = {
  type: 'clou',
  x0: '12',
  y0: '1.5',
  L: '20',
  inclinaison: '0',
  sens: 'gauche',
  Rt: '100',
  rpo: '10',
  longueurLibre: '0',
  Rtete: '',
};
const TIRANT_HORS: RenfortSaisie = {
  type: 'tirant',
  x0: '-25',
  y0: '9.5',
  L: '10',
  inclinaison: '0',
  sens: 'gauche',
  Rt: '100',
  rpo: '10',
  longueurLibre: '2',
  Rtete: '50',
};
const AVEC_RENFORTS: Saisie = { ...saisieParDefaut(), renforts: [CLOU_COUPE, TIRANT_HORS] };

describe('B5d : lecture de la saisie', () => {
  it('sans renfort : aucun champ renforts dans le noyau', () => {
    const l = lireSaisie(saisieParDefaut());
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.donnees.renforts).toBeUndefined();
  });

  it('clou sans R_tête : pas de limite en tête ; sens droite donne +1', () => {
    const l = lireSaisie({ ...saisieParDefaut(), renforts: [{ ...CLOU_COUPE, sens: 'droite' }] });
    if (!l.ok) throw new Error(l.message);
    const r = l.calcul.donnees.renforts?.[0];
    expect(r).toEqual({ type: 'clou', x0: 12, y0: 1.5, L: 20, inclinaison: 0, sens: 1, Rt: 100, rpo: 10 });
    expect(r).not.toHaveProperty('Rtete');
  });

  it('tirant : longueur libre et R_tête lues en nombres', () => {
    const l = lireSaisie({ ...saisieParDefaut(), renforts: [TIRANT_HORS] });
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.donnees.renforts?.[0]).toMatchObject({ type: 'tirant', longueurLibre: 2, Rtete: 50, sens: -1 });
  });

  it('géosynthétique : ni longueur libre ni R_tête, même si saisies', () => {
    const l = lireSaisie({ ...saisieParDefaut(), renforts: [{ ...CLOU_COUPE, type: 'geosynthetique', Rtete: '50', longueurLibre: '3' }] });
    if (!l.ok) throw new Error(l.message);
    const r = l.calcul.donnees.renforts?.[0];
    expect(r).not.toHaveProperty('Rtete');
    expect(r).not.toHaveProperty('longueurLibre');
  });

  it('un nombre illisible est refusé en nommant la valeur', () => {
    const l = lireSaisie({ ...saisieParDefaut(), renforts: [{ ...CLOU_COUPE, rpo: 'abc' }] });
    expect(l.ok).toBe(false);
    if (!l.ok) expect(l.message).toContain('abc');
  });
});

describe('B5d : format', () => {
  it('aller-retour avec deux renforts', () => {
    expect(relire(serialiser(AVEC_RENFORTS))).toEqual(AVEC_RENFORTS);
  });

  it('ancien fichier (sans renforts) relu sans renfort', () => {
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.renforts;
    expect(relire(JSON.stringify(ancien)).renforts).toEqual([]);
  });
});

describe('B5d : dessin et note', () => {
  it('le renfort est dessiné en trait, son point de coupe marqué, sans NaN', () => {
    const { calcul, r } = calculer({ ...SAISIE_IMPOSEE, renforts: [CLOU_COUPE, TIRANT_HORS] } as Saisie);
    const svg = coupe(calcul, r, 'caracteristique', { cotes: true, tranches: true });
    expect(svg).not.toMatch(/NaN|Infinity/);
    expect(svg).toMatch(/<line class="renfort"/);
    expect(svg).toMatch(/<circle class="renfort-coupe"/);
  }, 60000);

  it('la note donne la force retenue du renfort qui coupe, et « ne coupe pas la surface » pour l\'autre', () => {
    const { calcul, r } = calculer({ ...SAISIE_IMPOSEE, renforts: [CLOU_COUPE, TIRANT_HORS] } as Saisie);
    const texte = JSON.stringify(noteDuCalcul(calcul, r, cartouche));
    expect(texte).toContain(textes().renforts.nonCoupe);
    expect(texte).toMatch(/\d kN\/m/);
  }, 60000);

  it('les entrées listent chaque renfort', () => {
    const { calcul } = calculer({ ...SAISIE_IMPOSEE, renforts: [CLOU_COUPE, TIRANT_HORS] } as Saisie);
    expect(JSON.stringify(blocEntrees(calcul))).toContain(textes().renforts.renfort(2));
  });
});

describe('B5d : pages et anglais', () => {
  const en = readFileSync(new URL('../../app/en/index.html', import.meta.url), 'utf8');
  const fr = readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');

  it('le bloc des renforts existe dans les deux pages', () => {
    for (const html of [fr, en]) {
      expect(html).toContain('data-role="renforts"');
      expect(html).toContain('data-action="ajouter-renfort"');
    }
  });

  it('libellés anglais du bloc sans accent ni mot français', () => {
    definirLangue('en');
    try {
      const libelles = [
        textes().page.ajouterRenfort,
        textes().page.retirerRenfort(1),
        textes().page.renfort(1),
        textes().renforts.nonCoupe,
        textes().renforts.gouverne.rupture,
        textes().renforts.gouverne.stable,
        textes().renforts.gouverne.tete,
      ];
      for (const l of libelles) {
        expect(l).not.toMatch(/[éèàçôêâîù]/);
        expect(l).not.toMatch(/\b(un|une|renfort|le|la|des|côté)\b/i);
      }
      expect(en).not.toMatch(/Ajouter un renfort|Renforts généraux/);
    } finally {
      definirLangue('fr');
    }
  });

  it('note en anglais : pas de « renfort » français', () => {
    definirLangue('en');
    try {
      const { calcul, r } = calculer({ ...SAISIE_IMPOSEE, renforts: [CLOU_COUPE, TIRANT_HORS] } as Saisie);
      // Les classes SVG (« renfort », « renfort-coupe ») ne sont pas du texte : on les retire avant de chercher.
      const texte = (JSON.stringify(noteDuCalcul(calcul, r, cartouche)) + JSON.stringify(blocEntrees(calcul))).replace(/class=\\?"[^"\\]*\\?"/g, '');
      expect(texte).not.toMatch(/renfort|ne coupe pas/i);
      expect(texte).toContain(textes().renforts.nonCoupe);
    } finally {
      definirLangue('fr');
    }
  }, 60000);
});
