import { describe, expect, it } from 'vitest';
import { MappingTable, hasLabels, mask, unmask } from '../src/index.ts';

describe('masquer puis remettre en clair', () => {
  it('aller-retour complet', () => {
    const table = new MappingTable();
    const source = 'Écris à Marie Lefèvre (marie.lefevre@example.com, 06 12 34 56 78).';
    const masked = mask(source, table);
    expect(masked.text).toBe('Écris à [NOM_1] ([EMAIL_1], [TEL_1]).');
    expect(masked.replacements.map((r) => r.label)).toEqual(['[NOM_1]', '[EMAIL_1]', '[TEL_1]']);
    expect(hasLabels(masked.text)).toBe(true);
    expect(unmask(masked.text, table).text).toBe(source);
  });

  it('même valeur, même étiquette, même sous une autre forme', () => {
    const table = new MappingTable();
    mask('Marie Lefèvre au 06 12 34 56 78', table);
    const second = mask('MARIE LEFEVRE au +33 6 12 34 56 78, et Paul Martin', table);
    expect(second.text).toBe('[NOM_1] au [TEL_1], et [NOM_2]');
    expect(table.size).toBe(3);
  });

  it('positions des étiquettes dans le texte masqué', () => {
    const table = new MappingTable();
    const { text, replacements } = mask('Tel 06 12 34 56 78 ok', table);
    const r = replacements[0]!;
    expect(text.slice(r.start, r.end)).toBe('[TEL_1]');
  });

  it('remise en clair tolérante aux variantes de l’assistant', () => {
    const table = new MappingTable();
    mask('Marie Lefèvre', table);
    expect(unmask('Bonjour [NOM_1], [nom_1], [NOM 1], [ NOM-1 ].', table).text).toBe(
      'Bonjour Marie Lefèvre, Marie Lefèvre, Marie Lefèvre, Marie Lefèvre.',
    );
  });

  it('étiquette inconnue laissée telle quelle, positions des valeurs remises', () => {
    const table = new MappingTable();
    mask('Marie Lefèvre', table);
    const { text, restored } = unmask('[NOM_1] et [NOM_9]', table);
    expect(text).toBe('Marie Lefèvre et [NOM_9]');
    expect(restored).toHaveLength(1);
    const r = restored[0]!;
    expect(text.slice(r.start, r.end)).toBe('Marie Lefèvre');
  });

  it('un texte déjà masqué ne change plus', () => {
    const table = new MappingTable();
    const once = mask('Marie Lefèvre, 06 12 34 56 78', table).text;
    expect(mask(once, table).text).toBe(once);
  });
});

describe('table de correspondance', () => {
  it('se sérialise et se recharge, numérotation comprise', () => {
    const table = new MappingTable();
    mask('Marie Lefèvre et Paul Martin, 06 12 34 56 78', table);
    const copy = MappingTable.fromJSON(JSON.parse(JSON.stringify(table)));
    expect(copy.entries()).toEqual(table.entries());
    expect(mask('Et Julie Bernard', copy).text).toBe('Et [NOM_3]');
    expect(copy.valueFor('[NOM_2]')).toBe('Paul Martin');
  });

  it('se vide', () => {
    const table = new MappingTable();
    mask('Marie Lefèvre', table);
    table.clear();
    expect(table.size).toBe(0);
    expect(mask('Paul Martin', table).text).toBe('[NOM_1]');
  });

  it('ignore une sauvegarde illisible', () => {
    expect(MappingTable.fromJSON(null).size).toBe(0);
    expect(MappingTable.fromJSON({ version: 2 } as never).size).toBe(0);
  });
  it('numéro entre parenthèses : la parenthèse fermante reste', () => {
    const table = new MappingTable();
    expect(mask('Tél. 06 12 34 56 78 (ou +33 6 12 34 56 78).', table).text).toBe('Tél. [TEL_1] (ou [TEL_1]).');
  });

  it('même numéro international sous plusieurs formes, même étiquette', () => {
    const table = new MappingTable();
    expect(mask('+44 (0)20 7946 0958, 0044 20 7946 0958, +44 20 7946 0958', table).text).toBe('[TEL_1], [TEL_1], [TEL_1]');
    expect(mask('0049 30 12345678 et +49 30 12345678', table).text).toBe('[TEL_2] et [TEL_2]');
  });
  it('« Mme Lefèvre » et « Marie Lefèvre » : une seule étiquette, remise avec le nom complet', () => {
    const table = new MappingTable();
    const masked = mask('Destinataire : Mme Lefèvre (Marie Lefèvre).', table);
    expect(masked.text).toBe('Destinataire : Mme [NOM_1] ([NOM_1]).');
    expect(unmask('Bonjour Mme [NOM_1],', table).text).toBe('Bonjour Mme Marie Lefèvre,');
    // Dans l'autre ordre aussi.
    const t2 = new MappingTable();
    expect(mask('Marie Lefèvre, dite Mme Lefèvre', t2).text).toBe('[NOM_1], dite Mme [NOM_1]');
    expect(t2.valueFor('[NOM_1]')).toBe('Marie Lefèvre');
  });

  it('deux personnes du même nom : pas de rapprochement hasardeux', () => {
    const table = new MappingTable();
    expect(mask('Marie Lefèvre et Paul Lefèvre', table).text).toBe('[NOM_1] et [NOM_2]');
    // « Mme Lefèvre » est ambigu : sa propre étiquette.
    expect(mask('Mme Lefèvre', table).text).toBe('Mme [NOM_3]');
  });

  it('le rapprochement survit à la sauvegarde de la table', () => {
    const table = new MappingTable();
    mask('Mme Lefèvre (Marie Lefèvre)', table);
    const reloaded = MappingTable.fromJSON(JSON.parse(JSON.stringify(table.toJSON())));
    expect(mask('Rappeler Mme Lefèvre, puis Marie Lefèvre.', reloaded).text).toBe('Rappeler Mme [NOM_1], puis [NOM_1].');
    expect(reloaded.size).toBe(1);
  });
});
