import { useEffect, useRef, useState } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router'
import { roles } from './labels'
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
import { FirstPasswordPage, SignInPage } from './pages/SignInPage'
import { UsersPage } from './pages/UsersPage'
import { MeProvider, useCan, useMe, useMeQuery, useSignOut } from './session'
import { Button } from './ui/form'
import { Empty, Loaded, PageTitle, TextLink } from './ui/layout'

export function App() {
  const me = useMeQuery()
  return (
    <Loaded query={me}>
      {(person) => {
        if (!person) return <SignInPage />
        if (person.mustChangePassword) return <FirstPasswordPage me={person} />
        return (
          <MeProvider me={person}>
            <Shell />
          </MeProvider>
        )
      }}
    </Loaded>
  )
}

function useSections(): [string, string][] {
  const can = useCan()
  const sections: [string, string, boolean][] = [
    ['/', 'Today', can.workOnQuality],
    ['/lots', 'Lots', can.workOnQuality],
    ['/nonconformities', 'Nonconformities', can.workOnQuality],
    ['/corrective-actions', 'Corrective actions', can.workOnQuality],
    ['/products', 'Products and plans', can.workOnQuality],
    ['/defect-types', 'Defect types', can.decide],
    ['/reports', 'Reports', can.decide],
    ['/users', 'Accounts', can.manageUsers],
    ['/audit-log', 'Audit log', can.readAudit],
  ]
  return sections.filter(([, , visible]) => visible).map(([path, name]) => [path, name])
}

function Shell() {
  const me = useMe()
  const can = useCan()
  const sections = useSections()
  const signOut = useSignOut()
  const location = useLocation()
  const [menuFor, setMenuFor] = useState<string | null>(null)
  // The menu belongs to the page on which it was opened, so it closes with every step to another one.
  const menuOpen = menuFor === location.pathname

  // A new page starts at the top, also for someone who uses the keyboard or a screen reader.
  const main = useRef<HTMLElement>(null)
  const shown = useRef(location.pathname)
  useEffect(() => {
    if (shown.current === location.pathname) return
    shown.current = location.pathname
    window.scrollTo(0, 0)
    if (!main.current?.contains(document.activeElement)) main.current?.focus({ preventScroll: true })
  }, [location.pathname])

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <a
        href="#main"
        className="sr-only z-20 rounded bg-paper p-3 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to the content
      </a>
      <header className="border-b border-line bg-paper lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:py-5">
          <p className="flex items-center gap-2.5 leading-tight font-bold">
            <img src="/favicon.svg" alt="" className="size-8" />
            Smart Quality Management
          </p>
          <Button
            look="secondary"
            className="lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="menu"
            onClick={() => setMenuFor(menuOpen ? null : location.pathname)}
          >
            Menu
          </Button>
        </div>
        <div id="menu" className={`${menuOpen ? 'block' : 'hidden'} lg:flex lg:min-h-0 lg:flex-1 lg:flex-col`}>
          <nav aria-label="Main" className="px-2 pb-3 lg:flex-1 lg:overflow-y-auto">
            <ul>
              {sections.map(([path, name]) => (
                <li key={path}>
                  <NavLink
                    to={path}
                    end={path === '/'}
                    className={({ isActive }) =>
                      `block rounded border-l-4 px-3 py-2 font-medium ${
                        // An inspection has its own address, but belongs to a lot.
                        isActive || (path === '/lots' && location.pathname.startsWith('/inspections/'))
                          ? 'border-steel bg-wash text-steel-strong'
                          : 'border-transparent hover:bg-wash/60'
                      }`
                    }
                  >
                    {name}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="border-t border-line px-4 py-3">
            <p className="font-semibold break-words">{me.fullName}</p>
            <p className="mb-2 text-sm text-muted">{roles[me.role]}</p>
            <div className="flex items-center gap-4">
              <TextLink to="/account">Password</TextLink>
              <button
                type="button"
                className="min-h-8 font-medium text-steel underline decoration-line underline-offset-3 hover:decoration-current"
                onClick={() => void signOut()}
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} className="min-w-0 outline-none px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <div className="mx-auto max-w-6xl">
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
        </div>
      </main>
    </div>
  )
}

function NotFound() {
  return (
    <>
      <PageTitle title="Page not found" />
      <Empty>
        This page does not exist, or your role does not include it. <TextLink to="/">Go to the start</TextLink>
      </Empty>
    </>
  )
}
