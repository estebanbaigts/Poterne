import { describe, expect, it } from 'vitest';
import { detect, isValidIban, nirKeyMatches, type Kind } from '../src/index.ts';

const found = (text: string, kind?: Kind) =>
  detect(text)
    .filter((s) => !kind || s.kind === kind)
    .map((s) => `${s.kind}:${s.value}`);

describe('e-mails', () => {
  it('repère les adresses usuelles', () => {
    expect(found('Écrire à marie.lefevre@example.com ou p.martin+devis@sous.domaine.fr.')).toEqual([
      'EMAIL:marie.lefevre@example.com',
      'EMAIL:p.martin+devis@sous.domaine.fr',
    ]);
  });
  it('ignore un @ isolé', () => {
    expect(found('rdv @ 10h, chez nous', 'EMAIL')).toEqual([]);
  });
});

describe('téléphones', () => {
  it.each([
    ['06 12 34 56 78'],
    ['06.12.34.56.78'],
    ['0612345678'],
    ['06-12-34-56-78'],
    ['+33 6 12 34 56 78'],
    ['+33 (0)6 12 34 56 78'],
    ['0033 6 12 34 56 78'],
    ['+44 20 7946 0958'],
    ['+44 (0)20 7946 0958'],
    ['0044 20 7946 0958'],
    ['+1 (415) 555-0132'],
    ['+1-415-555-0132'],
    ['+49 30 12345678'],
    ['0049 30 12345678'],
    ['+32 470 12 34 56'],
    ['+41 79 123 45 67'],
    ['+351 912 345 678'],
    ['+212 6 12 34 56 78'],
    ['+34 612 34 56 78'],
    ['+39 06 1234 5678'],
  ])('%s', (tel) => {
    expect(found(`Appelez le ${tel} demain.`, 'TEL')).toEqual([`TEL:${tel}`]);
  });
  it.each([
    ['(ou +33 6 12 34 56 78).', 'TEL:+33 6 12 34 56 78'],
    ['(+44 20 7946 0958)', 'TEL:+44 20 7946 0958'],
    ['(06 12 34 56 78)', 'TEL:06 12 34 56 78'],
    ['tél. +1 (415) 555-0132)', 'TEL:+1 (415) 555-0132'],
  ])('parenthèses autour : %s', (text, expected) => {
    expect(found(text, 'TEL')).toEqual([expected]);
  });
  it('ignore un nombre qui commence par 00 sans séparateur', () => {
    expect(found('Référence 00123456789.', 'TEL')).toEqual([]);
  });
  it('ignore les nombres trop courts et les dates', () => {
    expect(found('Le 12/03/2024, montant 1234 €, code 06 12.', 'TEL')).toEqual([]);
  });
});

describe('IBAN', () => {
  it('repère un IBAN valide, avec ou sans espaces', () => {
    expect(isValidIban('FR76 3000 6000 0112 3456 7890 189')).toBe(true);
    expect(found('IBAN : FR76 3000 6000 0112 3456 7890 189.', 'IBAN')).toEqual(['IBAN:FR76 3000 6000 0112 3456 7890 189']);
    expect(found('IBAN FR7630006000011234567890189', 'IBAN')).toEqual(['IBAN:FR7630006000011234567890189']);
  });
  it('masque aussi un IBAN partiel ou avec une coquille', () => {
    expect(found('compte FR76 3000 6000 0112 3456', 'IBAN')).toEqual(['IBAN:FR76 3000 6000 0112 3456']);
  });
  it('ignore les codes qui en ont vaguement la forme', () => {
    expect(found('Référence AB12 CDEF GHIJ', 'IBAN')).toEqual([]);
  });
});

describe('numéro de sécurité sociale', () => {
  it('repère le NIR avec ou sans clé', () => {
    expect(found('NIR : 2 84 05 75 123 456 72', 'SECU')).toEqual(['SECU:2 84 05 75 123 456 72']);
    expect(found('n° 184127645108946', 'SECU')).toEqual(['SECU:184127645108946']);
    expect(found('Né en Corse : 1 85 07 2A 123 456', 'SECU')).toEqual(['SECU:1 85 07 2A 123 456']);
  });
  it('vérifie la clé quand elle est là', () => {
    expect(nirKeyMatches('2 84 05 75 123 456 72')).toBe(true);
    expect(nirKeyMatches('2 84 05 75 123 456 71')).toBe(false);
    expect(nirKeyMatches('2 84 05 75 123 456')).toBe(null);
  });
});

describe('adresses postales', () => {
  it('numéro, voie, code postal et ville', () => {
    expect(found('Livraison au 12 rue des Lilas, 69003 Lyon pour lundi.', 'ADRESSE')).toEqual(['ADRESSE:12 rue des Lilas, 69003 Lyon']);
  });
  it('ville après une virgule', () => {
    expect(found('Elle habite 12 rue des Lilas, Lyon.', 'ADRESSE')).toEqual(['ADRESSE:12 rue des Lilas, Lyon']);
  });
  it('sur deux lignes, avec bis et abréviation', () => {
    expect(found('Adresse :\n3 bis av. Jean Jaurès\n75019 Paris\nMerci', 'ADRESSE')).toEqual(['ADRESSE:3 bis av. Jean Jaurès\n75019 Paris']);
  });
  it('voie seule', () => {
    expect(found('rendez-vous au 45 boulevard de la Liberté demain', 'ADRESSE')).toEqual(['ADRESSE:45 boulevard de la Liberté']);
  });
  it('ignore « 3 rues plus loin »', () => {
    expect(found('C’est 3 rues plus loin.', 'ADRESSE')).toEqual([]);
  });
});

describe('noms', () => {
  it('prénom connu suivi d’un nom', () => {
    expect(found('Le dossier de Marie Lefèvre est complet.', 'NOM')).toEqual(['NOM:Marie Lefèvre']);
    expect(found('Signé : Jean-Pierre DUPONT', 'NOM')).toEqual(['NOM:Jean-Pierre DUPONT']);
    expect(found('Avec Jean Paul Sartre.', 'NOM')).toEqual(['NOM:Jean Paul Sartre']);
    expect(found('Contact : Marie de La Tour', 'NOM')).toEqual(['NOM:Marie de La Tour']);
    expect(found('Avec Anne Le Goff.', 'NOM')).toEqual(['NOM:Anne Le Goff']);
  });
  it('civilité', () => {
    expect(found('Bonjour Mme Lefèvre, et M. Martin-Leroy', 'NOM')).toEqual(['NOM:Lefèvre', 'NOM:Martin-Leroy']);
    expect(found('Rendez-vous avec le Dr Benali', 'NOM')).toEqual(['NOM:Benali']);
  });
  it('nom en capitales puis prénom', () => {
    expect(found('LEFÈVRE Marie, née le 3 mai', 'NOM')).toEqual(['NOM:LEFÈVRE Marie']);
  });
  it('liste de l’utilisateur', () => {
    const spans = detect('Le projet Hermès pour la société Kaliop.', { customNames: ['Kaliop', 'projet hermès'] });
    expect(spans.map((s) => s.value)).toEqual(['projet Hermès', 'Kaliop']);
  });
  it('un prénom seul ou un sigle ne suffisent pas', () => {
    expect(found('Bonjour Marie, voici le PDF et le RIB.', 'NOM')).toEqual([]);
    expect(found('IBAN Marie', 'NOM')).toEqual([]);
  });
});

describe('ensemble', () => {
  it('la fiche de Thomas (site, version 2)', () => {
    const fiche = [
      'Rédige-moi un mail pour la cliente avec ces infos.',
      'Nom : Marie Lefèvre',
      'E-mail : marie.lefevre@example.com',
      'Téléphone : 06 12 34 56 78',
      'Adresse : 12 rue des Lilas, Lyon',
      'IBAN : FR76 3000 6000 0112 3456',
      'Colis jamais reçu, remboursement accordé.',
    ].join('\n');
    expect(found(fiche)).toEqual([
      'NOM:Marie Lefèvre',
      'EMAIL:marie.lefevre@example.com',
      'TEL:06 12 34 56 78',
      'ADRESSE:12 rue des Lilas, Lyon',
      'IBAN:FR76 3000 6000 0112 3456',
    ]);
  });
  it('pas de chevauchement : le type le plus sûr gagne', () => {
    const spans = detect('Écrire à marie.lefevre@example.com');
    expect(spans).toHaveLength(1);
    expect(spans[0]?.kind).toBe('EMAIL');
  });
  it('types choisis seulement', () => {
    expect(detect('Marie Lefèvre, 06 12 34 56 78', { kinds: ['TEL'] }).map((s) => s.kind)).toEqual(['TEL']);
  });
  it('texte sans donnée', () => {
    expect(detect('Peux-tu résumer ce compte rendu de réunion ?')).toEqual([]);
  });
});
