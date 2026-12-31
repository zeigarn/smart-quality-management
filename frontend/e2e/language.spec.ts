import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { newLot, PASSWORD, person, signIn } from './people'

test.describe('in a Turkish browser', () => {
  test.use({ locale: 'tr-TR', viewport: { width: 390, height: 844 } })

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`every page speaks Turkish, fits a phone and is accessible, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
      await page.getByLabel('E-posta adresi').fill('manager@example.com')
      await page.getByLabel('Şifre').fill(PASSWORD)
      await page.getByRole('button', { name: 'Oturum aç' }).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bugün')

      const problems: string[] = []
      const lists = ['/lots', '/nonconformities', '/corrective-actions', '/products']
      for (const path of [
        '/',
        ...lists,
        ...lists.map((l) => `${l} first`),
        '/defect-types',
        '/reports',
        '/audit-log',
      ]) {
        const [list = '/', first] = path.split(' ')
        await page.goto(list)
        if (first) await page.locator(`main a[href^="${list}/"]:visible`).last().click()
        await expect(page.getByText('Yükleniyor…')).toHaveCount(0)
        await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)))
        const { violations } = await new AxeBuilder({ page }).analyze()
        problems.push(...violations.map((v) => `${path}: ${v.id}, ${v.nodes[0]?.target.join(' ')}`))
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        if (wide > 0) problems.push(`${path}: ${wide} px too wide`)
      }
      expect(problems).toEqual([])
    })
  }
})

test('the language can be changed while measuring, and a comma is as good as a point', async ({ page, browser }) => {
  const operator = await person(browser, 'operator')
  const lot = await newLot(operator, 'SH-2040 Drive shaft 20 mm')
  await operator.getByRole('button', { name: 'Start inspection' }).click()
  await operator.getByLabel('Outer diameter, sample 1').fill('20.005')

  await operator.getByRole('button', { name: 'Türkçe' }).click()
  await expect(operator.getByRole('heading', { level: 1 })).toContainText(lot.number)
  // What was typed is still there, now with a comma.
  await expect(operator.getByLabel('Outer diameter, numune 1')).toHaveValue('20,005')
  await operator.getByLabel('Outer diameter, numune 2').fill('20,031')
  await expect(operator.getByText('Sınırı 0,011 mm aşıyor')).toBeVisible()
  await operator.getByLabel('Outer diameter, numune 3').fill('19.991')
  await operator.getByRole('button', { name: 'Kaydet' }).click()
  await expect(operator.getByRole('status', { name: 'Bildirim' })).toContainText('Değerler kaydedildi')

  // The choice and the values are there after a reload, and in English they have a point again.
  await operator.reload()
  await expect(operator.getByLabel('Outer diameter, numune 3')).toHaveValue('19,991')
  await operator.getByRole('button', { name: 'English' }).click()
  await expect(operator.getByLabel('Outer diameter, sample 2')).toHaveValue('20.031')

  // Another browser keeps its own language.
  await signIn(page, 'engineer@example.com')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Today')
})
