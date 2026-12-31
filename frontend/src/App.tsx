import { useEffect, useRef, useState } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router'
import { t, useLanguage } from './language'
import { AccountPage } from './pages/AccountPage'
import { ActionPage } from './pages/ActionPage'
import { ActionsPage } from './pages/ActionsPage'
import { AuditPage } from './pages/AuditPage'
import { DefectTypesPage } from './pages/DefectTypesPage'
import { HomePage } from './pages/HomePage'
import { InspectionPage } from './pages/InspectionPage'
import { LotPage } from './pages/LotPage'
import { LotsPage } from './pages/LotsPage'
import { NewLotPage } from './pages/NewLotPage'
import { NonconformitiesPage } from './pages/NonconformitiesPage'
import { NonconformityPage } from './pages/NonconformityPage'
import { ProductPage } from './pages/ProductPage'
import { ProductsPage } from './pages/ProductsPage'
import { ReportsPage } from './pages/ReportsPage'
import { FirstPasswordPage, SignInAgain, SignInPage } from './pages/SignInPage'
import { UsersPage } from './pages/UsersPage'
import { MeProvider, signOut, useCan, useMe, useMeQuery, type Me } from './session'
import { ErrorMessage, useSubmit } from './ui/form'
import { Icon, Sign, type IconName } from './ui/icons'
import { LanguageButton } from './ui/LanguageButton'
import { Empty, Loaded, PageTitle, TextLink } from './ui/layout'
import { Notices } from './ui/notice'
import { Sheet } from './ui/sheet'

export function App() {
  // Draws every page again when the language changes. What is typed stays.
  useLanguage()
  const me = useMeQuery()
  /** Who used this page last. After a while without work the session ends, but what was typed should not. */
  const [last, setLast] = useState<Me | null>(null)
  if (me.data && me.data !== last) setLast(me.data)
  const person = me.data ?? (me.data === null ? last : null)

  if (person && !person.mustChangePassword)
    return (
      <Notices>
        <MeProvider key={person.id} me={person}>
          <Shell />
        </MeProvider>
        {me.data === null && <SignInAgain last={person} />}
      </Notices>
    )
  return <Loaded query={me}>{(current) => (current ? <FirstPasswordPage me={current} /> : <SignInPage />)}</Loaded>
}

type Section = [path: string, name: string, icon: IconName]

function useSections(): Section[] {
  const can = useCan()
  const sections: [...Section, visible: boolean][] = [
    ['/', t.app.today, 'today', can.workOnQuality],
    ['/lots', t.app.lots, 'lots', can.workOnQuality],
    ['/nonconformities', t.app.nonconformities, 'nonconformities', can.workOnQuality],
    ['/corrective-actions', t.app.actions, 'actions', can.workOnQuality],
    ['/products', t.app.products, 'products', can.workOnQuality],
    ['/defect-types', t.app.defectTypes, 'defects', can.decide],
    ['/reports', t.app.reports, 'reports', can.decide],
    ['/users', t.app.accounts, 'accounts', can.manageUsers],
    ['/audit-log', t.app.audit, 'audit', can.readAudit],
  ]
  return sections.filter(([, , , visible]) => visible).map(([path, name, icon]) => [path, name, icon])
}

/** An inspection has its own address, but belongs to a lot. The first page of an administrator are the accounts. */
function useIsHere() {
  const { pathname } = useLocation()
  const can = useCan()
  return (path: string) =>
    path === '/'
      ? pathname === '/'
      : pathname.startsWith(path) ||
        (path === '/lots' && pathname.startsWith('/inspections/')) ||
        (path === '/users' && pathname === '/' && can.manageUsers)
}

function Shell() {
  const can = useCan()
  const { pathname } = useLocation()
  // A new page starts at the top, also for someone who uses the keyboard or a screen reader.
  const main = useRef<HTMLElement>(null)
  const shown = useRef(pathname)
  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    window.scrollTo(0, 0)
    if (!main.current?.contains(document.activeElement)) main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <div className="min-h-dvh overflow-x-clip pb-(--dock)">
      <a
        href="#main"
        className="sr-only z-20 rounded-xl bg-raised p-3 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        {t.app.skip}
      </a>
      <TopBar />
      <main
        id="main"
        ref={main}
        tabIndex={-1}
        className="mx-auto min-w-0 max-w-[88rem] px-4 pt-7 pb-10 outline-none sm:px-8 lg:px-12 lg:pt-9"
      >
        <Routes>
          {can.workOnQuality && (
            <>
              <Route path="/" element={<HomePage />} />
              <Route path="/lots" element={<LotsPage />} />
              <Route path="/lots/new" element={<NewLotPage />} />
              <Route path="/lots/:id" element={<LotPage />} />
              <Route path="/inspections/:id" element={<InspectionPage />} />
              <Route path="/nonconformities" element={<NonconformitiesPage />} />
              <Route path="/nonconformities/:id" element={<NonconformityPage />} />
              <Route path="/corrective-actions" element={<ActionsPage />} />
              <Route path="/corrective-actions/:id" element={<ActionPage />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/:id" element={<ProductPage />} />
            </>
          )}
          {can.decide && <Route path="/defect-types" element={<DefectTypesPage />} />}
          {can.decide && <Route path="/reports" element={<ReportsPage />} />}
          {can.manageUsers && <Route path="/users" element={<UsersPage />} />}
          {can.manageUsers && <Route path="/" element={<UsersPage />} />}
          {can.readAudit && <Route path="/audit-log" element={<AuditPage />} />}
          <Route path="/account" element={<AccountPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Dock />
    </div>
  )
}

/** The sections stand in one line with the name. Those with more sections than fit there get a second line. */
function TopBar() {
  const sections = useSections()
  const isHere = useIsHere()
  return (
    <header className="mx-auto hidden max-w-[88rem] flex-wrap items-center gap-x-9 px-12 pt-3 lg:flex">
      <p className="flex min-h-12 items-center gap-2.5 text-lg font-semibold">
        <Sign className="size-8" />
        Smart Quality Management
      </p>
      <nav
        aria-label={t.app.main}
        className={sections.length > 5 ? 'order-last w-full' : 'max-[88rem]:order-last max-[88rem]:w-full'}
      >
        <ul className="flex flex-wrap gap-x-7">
          {sections.map(([path, name]) => (
            <li key={path}>
              <Link
                to={path}
                aria-current={isHere(path) ? 'page' : undefined}
                className={`flex min-h-12 items-center border-b-3 transition-colors ${
                  isHere(path) ? 'border-ink' : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="ml-auto">
        <Person />
      </div>
    </header>
  )
}

function Person() {
  const me = useMe()
  const { error, pending, run } = useSubmit()
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-5">
        <p className="min-w-0 break-words">
          <span className="font-semibold">{me.fullName}</span> <span className="text-muted">{t.roles[me.role]}</span>
        </p>
        <span className="flex items-center gap-5">
          <TextLink to="/account">{t.app.password}</TextLink>
          <button
            type="button"
            disabled={pending}
            className="min-h-11 font-medium underline decoration-field underline-offset-4 hover:decoration-current"
            onClick={() => void run(signOut)}
          >
            {t.app.signOut}
          </button>
          <LanguageButton />
        </span>
      </div>
      <ErrorMessage error={error} />
    </div>
  )
}

/** On a phone: the pages for the daily work within reach of the thumb, and the rest behind "More". */
function Dock() {
  const { pathname } = useLocation()
  const sections = useSections()
  const isHere = useIsHere()
  /** The menu belongs to the page on which it was opened, so it closes with every step to another one. */
  const [openOn, setOpenOn] = useState<string | null>(null)
  const direct = sections.slice(0, 3)
  const rest = sections.slice(3)
  const inRest = pathname === '/account' || rest.some(([path]) => isHere(path))
  const item = (here: boolean) =>
    `flex h-15 flex-col items-center justify-center gap-0.5 border-t-3 text-xs font-medium ${here ? 'border-ink text-ink' : 'border-transparent text-muted'}`
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">
      <nav aria-label={t.app.main} className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col px-1">
        {direct.map(([path, name, icon]) => (
          <Link key={path} to={path} aria-current={isHere(path) ? 'page' : undefined} className={item(isHere(path))}>
            <Icon name={icon} className="size-5.5" />
            {name}
          </Link>
        ))}
        <button type="button" aria-haspopup="dialog" className={item(inRest)} onClick={() => setOpenOn(pathname)}>
          <Icon name="more" className="size-5.5" />
          {t.app.more}
        </button>
      </nav>
      {openOn === pathname && (
        <Sheet title={t.app.more} onClose={() => setOpenOn(null)}>
          {rest.length > 0 && (
            <ul className="mb-5 divide-y divide-line border-y border-line">
              {rest.map(([path, name, icon]) => (
                <li key={path}>
                  <Link
                    to={path}
                    aria-current={isHere(path) ? 'page' : undefined}
                    className="flex min-h-13 items-center gap-3.5 text-base font-medium"
                    onClick={() => setOpenOn(null)}
                  >
                    <Icon name={icon} className="size-5.5 text-accent" />
                    <span className="flex-1">{name}</span>
                    <Icon name="next" className="size-4.5 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Person />
        </Sheet>
      )}
    </div>
  )
}

function NotFound() {
  return (
    <>
      <PageTitle title={t.app.notFound} />
      <Empty>
        {t.app.notFoundText((text) => (
          <TextLink to="/">{text}</TextLink>
        ))}
      </Empty>
    </>
  )
}
