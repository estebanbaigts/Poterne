// En-tête écrit par l'assistant dans le corps du mail rédigé.
import { describe, expect, it } from 'vitest';
import { splitHeaders } from '../../src/content/core.ts';

describe('en-tête dans le corps du mail', () => {
  it('« À : » donne le destinataire et sort du corps ; « Copie : » sans adresse reste', () => {
    const d = splitHeaders({
      to: '',
      subject: 'Relance',
      body: 'À : [EMAIL_1]\nCopie : [NOM_3]\n\nMadame [NOM_1],\n\nNous revenons vers vous.',
    });
    expect(d.to).toBe('[EMAIL_1]');
    expect(d.cc).toBe('');
    expect(d.body).toBe('Copie : [NOM_3]\n\nMadame [NOM_1],\n\nNous revenons vers vous.');
  });

  it('copie avec adresse et objet repris', () => {
    const d = splitHeaders({ to: '', subject: '', body: 'To: paul@example.com\nCc: [EMAIL_2]\nObjet : Rendez-vous\n\nBonjour,' });
    expect(d).toEqual({ to: 'paul@example.com', cc: '[EMAIL_2]', subject: 'Rendez-vous', body: 'Bonjour,' });
  });

  it('destinataire déjà connu : le corps ne change pas', () => {
    const body = 'À : [EMAIL_1]\n\nBonjour,';
    expect(splitHeaders({ to: 'marie@example.com', subject: 'x', body }).body).toBe(body);
  });

  it('pas d’en-tête : rien ne change', () => {
    const d = { to: '', subject: 'Objet', body: 'Bonjour Marie,\nÀ bientôt.' };
    expect(splitHeaders(d)).toEqual({ ...d, cc: '' });
  });
});
