import { describe, expect, it } from 'vitest'
import { construireLiensAgenda, dateCompacteUtc } from '../../app/utils/agenda-liens'

const EVENEMENT = {
  service: 'Consultation & bilan',
  professionnel: 'Dr Cabrel Nguesso',
  metier: 'Médecin généraliste',
  lieu: 'Cabinet Bonanjo, Rue de l’Épargne #12',
  debut: '2026-03-04T09:30:00.000Z',
  fin: '2026-03-04T10:15:00.000Z',
}

function parametres(url: string): URLSearchParams {
  return new URL(url).searchParams
}

describe('dateCompacteUtc', () => {
  it('formate en YYYYMMDDTHHMMSSZ sans millisecondes', () => {
    expect(dateCompacteUtc('2026-03-04T09:30:00.000Z')).toBe('20260304T093000Z')
  })

  it('convertit un décalage horaire en UTC', () => {
    expect(dateCompacteUtc('2026-03-04T10:30:00+01:00')).toBe('20260304T093000Z')
  })

  it('refuse une date invalide', () => {
    expect(() => dateCompacteUtc('pas-une-date')).toThrow(RangeError)
  })
})

describe('construireLiensAgenda', () => {
  const liens = construireLiensAgenda(EVENEMENT)

  it('Google : dates UTC compactes, titre, lieu et détails décodables', () => {
    expect(liens.google.startsWith('https://calendar.google.com/calendar/render?')).toBe(true)
    const p = parametres(liens.google)
    expect(p.get('action')).toBe('TEMPLATE')
    expect(p.get('dates')).toBe('20260304T093000Z/20260304T101500Z')
    expect(p.get('text')).toBe('Consultation & bilan – Dr Cabrel Nguesso')
    expect(p.get('location')).toBe('Cabinet Bonanjo, Rue de l’Épargne #12')
    expect(p.get('details')).toBe('Dr Cabrel Nguesso, Médecin généraliste')
  })

  it('Outlook : dates ISO UTC, sujet, lieu et corps décodables', () => {
    expect(liens.outlook.startsWith('https://outlook.live.com/calendar/0/deeplink/compose?')).toBe(true)
    const p = parametres(liens.outlook)
    expect(p.get('path')).toBe('/calendar/action/compose')
    expect(p.get('rru')).toBe('addevent')
    expect(p.get('startdt')).toBe('2026-03-04T09:30:00.000Z')
    expect(p.get('enddt')).toBe('2026-03-04T10:15:00.000Z')
    expect(p.get('subject')).toBe('Consultation & bilan – Dr Cabrel Nguesso')
    expect(p.get('location')).toBe('Cabinet Bonanjo, Rue de l’Épargne #12')
  })

  it('encode & et # pour ne pas casser la chaîne de requête', () => {
    for (const url of [liens.google, liens.outlook]) {
      const requete = url.split('?')[1] ?? ''
      expect(requete).not.toContain('# ')
      expect(requete).not.toMatch(/ /)
      expect(requete).toContain('%26')
      expect(requete).toContain('%23')
      expect(requete).toContain('%C3%A9')
    }
  })

  it('omet le lieu quand il est inconnu', () => {
    const sansLieu = construireLiensAgenda({ ...EVENEMENT, lieu: null })
    expect(parametres(sansLieu.google).has('location')).toBe(false)
    expect(parametres(sansLieu.outlook).has('location')).toBe(false)
  })

  it('ne contient aucune donnée du visiteur', () => {
    const evenement = EVENEMENT as typeof EVENEMENT & Record<string, string>
    expect(Object.keys(evenement).sort()).toEqual(['debut', 'fin', 'lieu', 'metier', 'professionnel', 'service'])
    const tout = decodeURIComponent(liens.google + liens.outlook)
    expect(tout).not.toMatch(/@|visiteur|\+237/i)
  })
})
