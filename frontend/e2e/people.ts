import { expect, type Browser, type Page } from '@playwright/test'

/** The accounts of demo/load.mjs. */
export type Account = 'operator' | 'engineer' | 'manager' | 'manager2' | 'admin'
export const PASSWORD = 'demo-quality-2027'

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto('/')
  await page.getByLabel('E-mail address').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeHidden()
}

/** Another person at another computer. */
export async function person(browser: Browser, account: Account) {
  const page = await (await browser.newContext()).newPage()
  await signIn(page, `${account}@example.com`)
  return page
}

export const unique = () => Math.random().toString(36).slice(2, 8).toUpperCase()

export async function newLot(page: Page, product: string, parts = 60) {
  const number = `T-${unique()}`
  await page.goto('/lots/new')
  await page.getByLabel('Lot number').fill(number)
  await page.getByLabel('Product').selectOption({ label: product })
  await page.getByLabel('Number of parts').fill(String(parts))
  await page.getByRole('button', { name: 'Record lot' }).click()
  await expect(page.getByRole('heading', { name: `Lot ${number}` })).toBeVisible()
  return { number, url: page.url() }
}
