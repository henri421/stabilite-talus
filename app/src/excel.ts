/**
 * Classeur Excel du calcul courant (fiche 11.3). Module PUR : la description
 * vient du noyau (`classeurTalus`), la mise en page d'aedificium-ui ; ici,
 * seulement le cartouche et la traduction des libelles du noyau.
 */

import { classeurDeCalcul, nomDeFichierXlsx, type CartoucheXlsx, type ClasseurCalcul } from 'aedificium-ui';
import { classeurTalus } from '../../src/formules';
import type { Calcul, Resultat } from './form';
import { normeDe } from './note';
import { phrase, textes } from './textes';
import { VERSION_OUTIL } from './version';

export const TYPE_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Classeur traduit dans la langue courante (les libelles du noyau sont en francais). */
export function classeurDuCalcul(
  calcul: Calcul,
  r: Resultat,
  infos: { titre: string; projet: string; element: string; date: string },
): ClasseurCalcul {
  const cartouche: CartoucheXlsx = {
    titre: infos.titre,
    projet: infos.projet,
    element: infos.element.trim() === '' ? textes().note.element : infos.element,
    outil: 'stabilite-talus',
    version: VERSION_OUTIL,
    norme: normeDe(calcul, r),
    date: infos.date,
  };
  const c = classeurTalus(calcul.donnees, r, cartouche, { plan: calcul.plan, eauLibre: calcul.eauLibre });
  const p = (t: string | undefined): string | undefined => (t === undefined ? t : phrase(t));
  return {
    ...c,
    donnees: c.donnees.map((g) => ({
      titre: phrase(g.titre),
      lignes: g.lignes.map((l) => ({
        ...l,
        grandeur: phrase(l.grandeur),
        source: p(l.source),
        // Le nom d'une couche est une saisie : il ne se traduit pas.
        valeur: typeof l.valeur === 'string' && !l.grandeur.startsWith('Nom, ') ? phrase(l.valeur) : l.valeur,
      })),
    })),
    calcul: c.calcul.map((g) => ({ titre: phrase(g.titre), lignes: g.lignes.map((l) => ({ ...l, grandeur: phrase(l.grandeur), clause: p(l.clause) })) })),
    verifications: c.verifications.map((v) => ({ ...v, nom: phrase(v.nom), clause: p(v.clause) })),
  };
}

/** Octets et nom du fichier. */
export function fichierExcel(c: ClasseurCalcul, generation: string): { nom: string; octets: Uint8Array } {
  return {
    nom: nomDeFichierXlsx('stabilite-talus', c.cartouche.element, generation, c.cartouche.date),
    octets: classeurDeCalcul(c),
  };
}
