import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { signIn, type Account } from './people'

/** Opens the first link in the list of a page. */
const first = (list: string, link: RegExp) => async (page: Page) => {
  await page.goto(list)
  await page.getByRole('link', { name: link }).filter({ visible: true }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(
    /^(Lots|Nonconformities|Corrective actions|Products and plans)$/,
  )
}
const go = (path: string) => async (page: Page) => {
  await page.goto(path)
}

const PAGES: [string, Account, (page: Page) => Promise<void>][] = [
  ['today', 'manager', go('/')],
  ['today-operator', 'operator', go('/')],
  ['lots', 'engineer', go('/lots')],
  ['lot-new', 'operator', go('/lots/new')],
  ['lot-rejected', 'manager', first('/lots?q=26-1214', /26-1214/)],
  ['lot-on-hold', 'manager', first('/lots?q=26-1218', /26-1218/)],
  [
    'inspection-running',
    'operator',
    async (page) => {
      await first('/lots?q=26-1228', /26-1228/)(page)
      await page
        .getByRole('region')
        .or(page.locator('section'))
        .getByRole('link', { name: /\d{4}, \d\d:\d\d/ })
        .filter({ visible: true })
        .first()
        .click()
      await page.getByLabel('Outer diameter, sample 2').fill('20.031')
    },
  ],
  [
    'inspection-finished',
    'engineer',
    async (page) => {
      await first('/lots?q=26-1210', /26-1210/)(page)
      await page
        .getByRole('link', { name: /\d{4}, \d\d:\d\d/ })
        .filter({ visible: true })
        .last()
        .click()
      await expect(page.getByText('Does not conform').first()).toBeVisible()
    },
  ],
  ['nonconformities', 'engineer', go('/nonconformities')],
  ['nonconformity-approval', 'manager2', first('/nonconformities?status=AWAITING_APPROVAL', /^NC-/)],
  ['nonconformity-open', 'engineer', first('/nonconformities?q=26-1224', /^NC-/)],
  ['actions', 'engineer', go('/corrective-actions')],
  ['action', 'operator', first('/corrective-actions?q=drifts', /^CA-/)],
  ['products', 'engineer', go('/products')],
  ['product', 'engineer', first('/products', /^SH-2040/)],
  ['defect-types', 'engineer', go('/defect-types')],
  ['reports', 'engineer', go('/reports')],
  ['accounts', 'admin', go('/users')],
  ['audit-log', 'manager', go('/audit-log')],
  ['password', 'operator', go('/account')],
  ['not-found', 'operator', go('/users')],
]

const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 375, height: 812 } }

for (const [size, viewport] of Object.entries(SIZES)) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${size}, ${colorScheme}`, () => {
      test.use({ viewport, colorScheme })
      for (const account of ['operator', 'engineer', 'manager', 'manager2', 'admin'] as const) {
        test(`the pages of the ${account} are accessible and fit the screen`, async ({ page }) => {
          const problems: string[] = []
          page.on('pageerror', (error) => problems.push(`script error: ${error.message}`))
          page.on('console', (message) => {
            // The very first question "who am I" is answered with 401. That is no mistake.
            if (message.type() === 'error' && !message.text().includes('401')) problems.push(message.text())
          })
          await signIn(page, `${account}@example.com`)
          for (const [name, , open] of PAGES.filter(([, who]) => who === account)) {
            await open(page)
            await expect(page.getByText('Loading…')).toHaveCount(0)
            await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
            const { violations } = await new AxeBuilder({ page }).analyze()
            problems.push(...violations.map((v) => `${name}: ${v.id}, ${v.nodes[0]?.target.join(' ')}`))
            const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
            if (wide > 0) problems.push(`${name}: ${wide} px too wide`)
            const folder = process.env.SCREENSHOTS
            if (folder) await page.screenshot({ path: `${folder}/${size}-${colorScheme}/${name}.png`, fullPage: true })
          }
          expect(problems).toEqual([])
        })
      }
    })
  }
}
