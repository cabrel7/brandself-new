import { describe, expect, it } from 'vitest'
import { MEDIA_WIDTHS } from '../../shared/medias'
import { uploadMedia } from '../../server/services/medias'
import { makePng } from '../support/images'
import { fakeEvent } from '../support/h3'
import { createUser, insertVitrineRow } from './support/fabriques'
import { bloquerEnBase } from './support/admin-a2'

// `HEAD /medias/:id/:fichier` répond comme `GET` (mêmes en-têtes, content-length compris), sans corps côté serveur HTTP.
// Un média inconnu ou non publiable reste un 404 uniforme en no-store. Base, stockage et handlers RÉELS.

const LARGEUR = MEDIA_WIDTHS[0]

async function mediaDe(userId: string): Promise<string> {
  return (await uploadMedia(userId, await makePng(2000, 1500))).id
}

async function appeler(methode: 'GET' | 'HEAD', id: string, fichier: string, headers: Record<string, string> = {}) {
  const module = await import(methode === 'GET' ? '../../server/routes/medias/[id]/[fichier].get' : '../../server/routes/medias/[id]/[fichier].head')
  const event = fakeEvent({ method: methode, url: `/medias/${id}/${fichier}`, params: { id, fichier }, headers })
  const corps = await module.default(event)
  return { corps, statut: event.node.res.statusCode, enTetes: event.node.res.getHeaders() }
}

describe('route HEAD /medias/[id]/[fichier]', () => {
  it('should answer HEAD like GET: 200 with the same content-type, content-length, cache-control and etag', async () => {
    const user = await createUser()
    const id = await mediaDe(user.id)

    const get = await appeler('GET', id, `${LARGEUR}.webp`)
    const head = await appeler('HEAD', id, `${LARGEUR}.webp`)

    expect(head.statut).toBe(200)
    expect(get.statut).toBe(200)
    for (const nom of ['content-type', 'content-length', 'cache-control', 'etag']) {
      expect(head.enTetes[nom], nom).toBeDefined()
      expect(head.enTetes[nom], nom).toEqual(get.enTetes[nom])
    }
    expect(head.enTetes['content-type']).toBe('image/webp')
    expect(head.enTetes['content-length']).toBe((get.corps as Buffer).length)
    expect(String(head.enTetes['cache-control'])).toContain('immutable')
  })

  it('should answer HEAD on the share image (jpeg) with its length', async () => {
    const user = await createUser()
    const id = await mediaDe(user.id)

    const head = await appeler('HEAD', id, 'partage.jpg')

    expect(head.statut).toBe(200)
    expect(head.enTetes['content-type']).toBe('image/jpeg')
    expect(Number(head.enTetes['content-length'])).toBeGreaterThan(0)
  })

  it('should answer HEAD 304 when the etag matches', async () => {
    const user = await createUser()
    const id = await mediaDe(user.id)
    const { enTetes } = await appeler('HEAD', id, `${LARGEUR}.webp`)

    const reponse = await appeler('HEAD', id, `${LARGEUR}.webp`, { 'If-None-Match': String(enTetes.etag) })

    expect(reponse.statut).toBe(304)
  })

  it('should keep the uniform no-store 404 on HEAD for an unknown media, a malformed name and a blocked vitrine', async () => {
    const user = await createUser()
    const id = await mediaDe(user.id)
    const vitrine = await insertVitrineRow(user.id, { publiee: true })
    await bloquerEnBase(vitrine.id)

    for (const [cible, fichier] of [['identifiant-inconnu', `${LARGEUR}.webp`], ['identifiant-inconnu', 'x.png'], [id, `${LARGEUR}.webp`]] as const) {
      const reponse = await appeler('HEAD', cible, fichier)
      expect(reponse.statut).toBe(404)
      expect(reponse.enTetes['cache-control']).toBe('no-store')
    }
  })
})
