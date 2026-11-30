# Moteur de Poterne

Repère les données sensibles d'un texte, les remplace par des étiquettes et les remet en clair. Tout se passe en mémoire : pas de réseau, pas de dépendance au navigateur. L'extension l'utilise ; on peut le tester seul dans Node.

```ts
import { MappingTable, mask, unmask } from '@poterne/moteur';

const table = new MappingTable();
mask('Écris à Marie Lefèvre, 06 12 34 56 78', table).text;
// 'Écris à [NOM_1], [TEL_1]'
unmask('Bonjour [NOM_1]', table).text;
// 'Bonjour Marie Lefèvre'
```

## Ce qu'il repère

| Type | Étiquette | Règle |
| --- | --- | --- |
| Nom | `[NOM_n]` | Civilité suivie d'un nom (« Mme Lefèvre ») ; prénom connu suivi d'un nom (« Marie Lefèvre », « Jean-Pierre DUPONT ») ; nom en capitales puis prénom ; liste de l'utilisateur. |
| E-mail | `[EMAIL_n]` | Adresse complète. |
| Téléphone | `[TEL_n]` | Numéros français (06 12 34 56 78, +33, 0033) et internationaux (+44, 0049, +1 (415)…) de 8 à 15 chiffres. |
| Adresse postale | `[ADRESSE_n]` | Numéro, type de voie, nom de voie ; code postal et ville s'ils suivent. |
| IBAN | `[IBAN_n]` | Forme d'IBAN, clé valide ou au moins dix chiffres (IBAN partiels). |
| N° de sécurité sociale | `[SECU_n]` | Structure du NIR (Corse comprise), avec ou sans clé. |

Une même donnée garde la même étiquette (« MARIE LEFEVRE » et « Marie Lefèvre » donnent `[NOM_1]`, « +33 6… » et « 06… » donnent `[TEL_1]`). « Mme Lefèvre » et « Marie Lefèvre » donnent aussi la même étiquette, remise en clair avec le nom complet, sauf si deux personnes portent ce nom (Marie et Paul Lefèvre) : le nom seul garde alors sa propre étiquette. Numéros internationaux avec + ou 00 ; une même ligne écrite de plusieurs façons (+44 (0)20…, 0044 20…) garde une étiquette. En cas de chevauchement, le type le plus sûr l'emporte (e-mail, IBAN, sécurité sociale, téléphone, adresse, nom).

La remise en clair tolère les variantes qu'un assistant peut écrire : `[nom_1]`, `[NOM 1]`, `[ NOM-1 ]`.

## Limites

- Il peut rater une donnée : un prénom seul (« Bonjour Marie »), un nom sans prénom connu ni civilité, une coquille, un format inhabituel.
- C'est de la pseudonymisation : le reste du texte part tel quel, et le contexte peut suffire à reconnaître quelqu'un.
- Il travaille sur du texte : les PDF et les images ne sont pas lus.

## API

- `detect(text, { kinds?, customNames? })` : données repérées, triées, sans chevauchement.
- `mask(text, table, options)` : texte masqué et liste des remplacements (avec leur position).
- `unmask(text, table)` : texte remis en clair et position des valeurs remises.
- `MappingTable` : `labelFor`, `valueFor`, `entries`, `clear`, `toJSON`, `MappingTable.fromJSON`.

## Tests

```
npm test -w moteur
npm run typecheck -w moteur
```
