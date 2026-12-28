// Vitrines de démonstration en ligne : leurs comptes ont une adresse en `…@demo.jesuis.invalid`. Un visiteur qui leur écrit déclencherait un e-mail
// vers une adresse qui ne peut jamais être livrée, un rebond de plus chez le fournisseur et un risque pour la réputation de l'expéditeur.
// Une adresse du domaine réservé `.invalid` (RFC 6761) n'est donc jamais envoyée au fournisseur.
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it } from 'vitest'
import { estAdresseInjoignable } from '../../shared/demo'
import { ResendEmailTransport } from '../../server/services/emails/transport'

describe('estAdresseInjoignable', () => {
  it.each([
    'seed-demo-awa@demo.jesuis.invalid',
    'AWA@DEMO.JESUIS.INVALID',
    'Awa Ndour <awa@demo.jesuis.invalid>',
    '  awa@demo.jesuis.invalid  ',
    'awa@invalid',
  ])('should flag %j as never deliverable', (adresse) => {
    expect(estAdresseInjoignable(adresse)).toBe(true)
  })

  it.each([
    'visiteur@exemple.test',
    'contact@cabinet.example',
    'cabrel@gmail.com',
    'awa@invalid.com',
    'awa@invalid-studio.fr',
    'awa@mail.invalid.fr',
    'invalid@gmail.com',
    '',
  ])('should not flag %j', (adresse) => {
    expect(estAdresseInjoignable(adresse)).toBe(false)
  })
})

async function avecServeur(run: (baseUrl: string, recues: string[]) => Promise<void>): Promise<void> {
  const recues: string[] = []
  const serveur = createServer((requete: IncomingMessage, reponse: ServerResponse) => {
    recues.push(`${requete.method} ${requete.url}`)
    reponse.writeHead(200, { 'content-type': 'application/json' })
    reponse.end(JSON.stringify({ id: 'email-test' }))
  })
  await new Promise<void>((pret) => serveur.listen(0, '127.0.0.1', pret))
  const adresse = serveur.address()
  if (!adresse || typeof adresse === 'string') throw new Error('Adresse du serveur HTTP de test indisponible.')
  try {
    await run(`http://127.0.0.1:${adresse.port}`, recues)
  } finally {
    await new Promise<void>((fini) => serveur.close(() => fini()))
  }
}

const MESSAGE = { subject: 'Nouveau message', text: 'Bonjour', attachments: [] }
const SANS_CLE = ''

describe('ResendEmailTransport et adresse injoignable', () => {
  it('should not call the provider for an address of the .invalid domain, and resolve', async () => {
    await avecServeur(async (baseUrl, recues) => {
      const transport = new ResendEmailTransport('re_test', baseUrl)
      await expect(transport.send({ ...MESSAGE, to: 'seed-demo-awa@demo.jesuis.invalid' }, 'cle-1')).resolves.toBeUndefined()
      expect(recues).toEqual([])
    })
  })

  it('should not ask for a configured provider key to drop such an address', async () => {
    await avecServeur(async (baseUrl, recues) => {
      // Chaîne vide et non `undefined` : `undefined` applique la valeur par défaut du constructeur, la clé de l'environnement de test.
      const transport = new ResendEmailTransport(SANS_CLE, baseUrl)
      await expect(transport.send({ ...MESSAGE, to: 'awa@demo.jesuis.invalid' }, 'cle-2')).resolves.toBeUndefined()
      expect(recues).toEqual([])
    })
  })

  it('should still send to a deliverable address', async () => {
    await avecServeur(async (baseUrl, recues) => {
      const transport = new ResendEmailTransport('re_test', baseUrl)
      await transport.send({ ...MESSAGE, to: 'visiteur@exemple.test' }, 'cle-3')
      expect(recues).toEqual(['POST /emails'])
    })
  })

  it('should keep refusing a missing provider key for a deliverable address', async () => {
    await avecServeur(async (baseUrl) => {
      const transport = new ResendEmailTransport(SANS_CLE, baseUrl)
      await expect(transport.send({ ...MESSAGE, to: 'visiteur@exemple.test' }, 'cle-4')).rejects.toMatchObject({ code: 'RESEND_NON_CONFIGURE' })
    })
  })
})
