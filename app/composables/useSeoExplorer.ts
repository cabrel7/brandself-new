// Explorer v1 : balises SEO et JSON-LD d'une page d'annuaire. Tout le calcul est dans `explorer-seo.ts` (fonctions
// pures) ; ce composable ne fait que les poser dans la tête de la page.
import { useHead, useRequestEvent, useResponseHeader, useRoute, useSchemaOrg, useSeoMeta, useSiteConfig, useState } from '#imports'
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import { MARQUE } from '#shared/brand'
import { CONTEXTE_EXPLORER_DEMO } from '#shared/demo'
import { OG_IMAGE_DEFAUT, OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR, ogLocale, sansBarreFinale, urlAbsolue } from '#shared/seo'
import { construireGrapheExplorer, construireMetasExplorer } from '~/utils/explorer-seo'
import type { ElementFilExplorer, TypePageExplorer } from '~/utils/explorer-seo'

export interface UseSeoExplorerOptions {
  type: TypePageExplorer
  libelle: string
  pays?: string
  description: string | null
  total: number
  page: number
  indexable: boolean
  /** Les vitrines AFFICHÉES : le JSON-LD n'en dit pas davantage que l'écran. */
  vitrines: readonly CarteVitrineDTO[]
  /** Fil d'Ariane affiché ; `null` : pas de données structurées de liste (recherche). */
  fil: readonly ElementFilExplorer[] | null
}

export function useSeoExplorer(options: UseSeoExplorerOptions): void {
  const siteUrl = sansBarreFinale(useSiteConfig().url ?? '')
  const chemin = useRoute().path
  // Vitrine de démonstration en ligne : constaté par le serveur (middleware `explorer-demo-noindex`), transmis au navigateur par la charge utile
  // de l'état (`useState`) : l'hydratation garde la même directive, jamais un `index` qui réapparaîtrait côté client.
  const demo = useState<boolean>('explorer-demo', () => import.meta.server && useRequestEvent()?.context[CONTEXTE_EXPLORER_DEMO] === true)
  const metas = construireMetasExplorer({ siteUrl, chemin, ...options, demo: demo.value })
  const imagePartage = urlAbsolue(siteUrl, OG_IMAGE_DEFAUT)

  useSeoMeta({
    title: metas.titre,
    titleTemplate: '%s',
    description: metas.description,
    ogTitle: metas.titre,
    ogDescription: metas.description,
    ogType: 'website',
    ogLocale: ogLocale(options.pays),
    ogSiteName: MARQUE.nom,
    ogUrl: metas.canonique,
    ogImage: [{ url: imagePartage, width: OG_IMAGE_LARGEUR, height: OG_IMAGE_HAUTEUR, alt: MARQUE.nom }],
    twitterCard: 'summary_large_image',
    twitterTitle: metas.titre,
    twitterDescription: metas.description,
    twitterImage: imagePartage,
  })

  useHead({
    htmlAttrs: { lang: 'fr' },
    link: [{ rel: 'canonical', href: metas.canonique }],
    ...(metas.robots ? { meta: [{ name: 'robots', content: metas.robots }] } : {}),
  })

  if (options.fil) {
    useSchemaOrg(construireGrapheExplorer({
      siteUrl,
      chemin,
      titre: metas.titre,
      description: metas.description,
      vitrines: options.vitrines,
      page: options.page,
      fil: options.fil,
    }) as unknown as Parameters<typeof useSchemaOrg>[0])
  }

  // Même directive en en-tête : les moteurs la lisent avant le HTML.
  if (metas.robots && import.meta.server) useResponseHeader('X-Robots-Tag').value = metas.robots
}
