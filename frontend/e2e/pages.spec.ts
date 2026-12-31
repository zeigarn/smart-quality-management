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
    'inspection-choice',
    'operator',
    async (page) => {
      await first('/lots?q=26-1228', /26-1228/)(page)
      await page
        .getByRole('link', { name: /\d{4}, \d\d:\d\d/ })
        .filter({ visible: true })
        .first()
        .click()
      await expect(page.getByLabel('Outer diameter, sample 2')).toBeVisible()
      // What this person typed before a colleague saved another value for the same sample.
      await page.evaluate(async () => {
        const me = (await (await fetch('/api/me')).json()) as { id: string }
        const field = [...document.querySelectorAll('input')].find((i) =>
          i.labels?.[0]?.textContent?.includes('sample 2'),
        )
        const at = field?.id.replace(/^m-(.*)-2$/, '$1/2') ?? ''
        const draft = { [at]: { version: 0, base: '', mine: '20.031' } }
        sessionStorage.setItem(`measurements ${location.pathname.split('/')[2]} ${me.id}`, JSON.stringify(draft))
      })
      await page.reload()
      await expect(page.getByRole('button', { name: /sample 2: 20.031 Yours/ })).toBeVisible()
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
      await expect(page.getByText(/ mm over the limit/).first()).toBeVisible()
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
  [
    'report-defect',
    'operator',
    async (page) => {
      await first('/lots?q=26-1210', /26-1210/)(page)
      await page.getByRole('button', { name: 'Report a defect' }).click()
      await page.getByRole('button', { name: 'Report defect' }).click()
      await expect(page.getByLabel('Defect type')).toBeFocused()
      // All that is missing is named at once.
      for (const field of ['Defect type', 'Severity', 'Parts affected', 'Description'])
        await expect(page.getByLabel(field)).toHaveAttribute('aria-invalid', 'true')
    },
  ],
  ['no-match', 'engineer', go('/lots?q=nothing-like-this')],
  [
    'account-change',
    'admin',
    async (page) => {
      await page.goto('/users')
      await page.getByRole('button', { name: 'Change Olga Fabbri' }).click()
    },
  ],
]

const SIZES = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 375, height: 812 },
}

for (const [size, viewport] of Object.entries(SIZES)) {
  // Only the colours differ, so the tablet needs one of them.
  for (const colorScheme of size === 'tablet' ? (['light'] as const) : (['light', 'dark'] as const)) {
    test.describe(`${size}, ${colorScheme}`, () => {
      test.use({ viewport, colorScheme })
      for (const account of ['operator', 'engineer', 'manager', 'manager2', 'admin'] as const) {
        test(`the pages of the ${account} are accessible and fit the screen`, async ({ page }) => {
          const problems: string[] = []
          page.on('pageerror', (error) => problems.push(`script error: ${error.message}`))
          page.on('console', (message) => {
            // Expected refusals: 401 for the very first question "who am I", and 400 for the form that is sent empty.
            if (message.type() === 'error' && !/status of 40[01]/.test(message.text())) problems.push(message.text())
          })
          await signIn(page, `${account}@example.com`)
          for (const [name, , open] of PAGES.filter(([, who]) => who === account)) {
            await open(page)
            await expect(page.getByText('Loading…')).toHaveCount(0)
            await expect(page.locator('h1')).toHaveCount(1)
            // Text that is still appearing would be measured with the wrong contrast.
            await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)))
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

test('the sign-in page is accessible on a phone', async ({ page }) => {
  await page.setViewportSize(SIZES.phone)
  await page.goto('/')
  await expect(page.getByLabel('E-mail address')).toBeFocused()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  const folder = process.env.SCREENSHOTS
  if (folder) await page.screenshot({ path: `${folder}/phone-light/sign-in.png` })
})

test('on a phone every page can be reached with the bar at the bottom', async ({ page }) => {
  await page.setViewportSize(SIZES.phone)
  await signIn(page, 'manager@example.com')
  await page.getByRole('link', { name: 'Lots', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Lots' })).toBeVisible()
  await page.getByRole('button', { name: 'More' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Reports' }).click()
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'More' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'More' })).toBeFocused()
  await page.getByRole('button', { name: 'More' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})
