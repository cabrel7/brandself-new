// Explorer v1 : source du sitemap `explorer` (nuxt.config.ts). GET /api/__sitemap__/explorer → { urls: [{ loc, lastmod }] } ; vide si EXPLORER_PUBLIC=false.
import { defineEventHandler } from 'h3'
import { listerUrlsSitemapExplorer } from '#server/services/explorer/sitemap'

export default defineEventHandler(async () => ({ urls: await listerUrlsSitemapExplorer(new Date()) }))
