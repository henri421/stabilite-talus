# Validation — hauteur critique d'une fouille verticale en argile (cas d'école)

Exercice classique d'enseignement : fouille verticale dans une argile non drainée, cu = 24 kPa,
γ = 17,3 kN/m³, surcharge q = 5 kPa en crête. Question : la hauteur H pour un coefficient de
sécurité Sf = 2. Cas figé par `tests/validation-cas-ecole-fouille-argile.test.ts`.

## Solution de l'énoncé

Quart de cercle centré sur l'arête de crête, de rayon R = H, passant par le pied :
Sf = π cu / ((2/3) γ H + q), d'où **H = 2,835 m** pour Sf = 2.

## Saisie dans l'outil

EN 1997-1:2004, valeurs recommandées ; on lit le coefficient caractéristique F (tous coefficients à 1).
Profil horizontal en crête, parement vertical (pied décalé de 0,1 mm), une couche non drainée, bande
permanente q = 5 kPa sur la crête.

## Résultats à H = 2,835 m

| Cercle | Main (intégration exacte) | Outil |
| --- | --- | --- |
| Quart de cercle de l'énoncé (centre relevé de 5 cm pour que l'arc rejoigne la crête) | 1,99 | 1,88 |
| Cercle critique recherché | — | 1,71 |

**Hauteur pour F = 2 avec le cercle critique : 2,45 m**, contre 2,835 m dans l'énoncé.

## Lecture

- Sur le cercle imposé, l'outil donne 6 % de moins que l'intégration exacte. Deux causes, toutes deux
  du côté de la sécurité : la borne m_α ≥ 0,2 (l'arrière de l'arc est presque vertical : −3 %) et la
  discrétisation à 50 tranches, en point milieu, de cette partie raide (−3 %). Le calcul à la main
  avec les mêmes règles redonne 1,882.
- Le quart de cercle de l'énoncé n'est pas le cercle critique : la recherche trouve un cercle plus
  défavorable, et la hauteur admissible baisse de 14 %. La formule de l'énoncé est donc optimiste.
