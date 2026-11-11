import { useCallback, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useSession } from '@/auth/session'
import { AppFrameContext, type TopbarOverride } from '@/components/AppFrame'
import { Icon } from '@/components/Icon'
import { navDrawerId, NavDrawer } from '@/components/NavDrawer'
import { navItemsFor, type NavItem } from '@/components/navigation'
import { Sidebar } from '@/components/Sidebar'
import { useToastFrame } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

export function AppShell() {
  const { data: session, isPending } = useSession()
  const items = isPending ? [] : navItemsFor(session ?? null)
  const isAdmin = session?.role === 'admin'
  const location = useLocation()
  const [frame, setFrame] = useState<HTMLDivElement | null>(null)
  const registerToastFrame = useToastFrame()
  const frameRef = useCallback(
    (element: HTMLDivElement | null) => {
      setFrame(element)
      registerToastFrame(element)
    },
    [registerToastFrame],
  )
  const [topbar, setTopbar] = useState<TopbarOverride | null>(null)
  const frameContext = useMemo(() => ({ frame, setTopbar }), [frame])
  const [menu, setMenu] = useState<{ openedAt: string | null; trigger: HTMLElement } | null>(null)
  const isMenuOpen = menu?.openedAt === location.key
  const openMenu = (trigger: HTMLElement) => setMenu({ openedAt: location.key, trigger })
  const closeMenu = () => setMenu((current) => current && { ...current, openedAt: null })

  return (
    <AppFrameContext value={frameContext}>
      <div className="ec-frame app-frame" ref={frameRef}>
        <div className="ec-app">
          <Sidebar items={items} session={session} />
          <div className="ec-col">
            <Topbar override={topbar} isMenuOpen={isMenuOpen} onOpenMenu={openMenu} />
            <main className="ec-main">
              <Outlet />
            </main>
            <BottomNav items={items} isMenuOpen={isMenuOpen} onOpenMenu={isAdmin ? openMenu : undefined} />
          </div>
        </div>
        <NavDrawer
          open={isMenuOpen}
          onClose={closeMenu}
          returnFocusTo={menu?.trigger ?? null}
          items={items}
          session={session}
        />
      </div>
    </AppFrameContext>
  )
}

type MenuTriggerProps = {
  isMenuOpen: boolean
  onOpenMenu: (trigger: HTMLElement) => void
}

function menuTriggerAttributes(isMenuOpen: boolean) {
  return { 'aria-haspopup': 'dialog', 'aria-expanded': isMenuOpen, 'aria-controls': navDrawerId } as const
}

type TopbarProps = MenuTriggerProps & { override: TopbarOverride | null }

function Topbar({ override, isMenuOpen, onOpenMenu }: TopbarProps) {
  return (
    <header className="ec-topbar">
      {override?.backTo ? (
        <Link className="ec-btn ec-btn--ghost ec-btn--icon" to={override.backTo} aria-label={ptBR.breadcrumbs.back}>
          <Icon name="back" />
        </Link>
      ) : (
        <span className="ec-logo__mark">
          <Icon name="logo" />
        </span>
      )}
      <span className="ec-grow ec-trunc" style={{ font: '700 16px/24px var(--font-sans)' }}>
        {override ? override.title : ptBR.appName}
      </span>
      <button className="ec-btn ec-btn--ghost ec-btn--icon" type="button" aria-label={ptBR.nav.openMenu}
        {...menuTriggerAttributes(isMenuOpen)}
        onClick={(event) => onOpenMenu(event.currentTarget)}
      >
        <Icon name="menu" />
      </button>
    </header>
  )
}

type BottomNavProps = { items: NavItem[] } & Pick<MenuTriggerProps, 'isMenuOpen'> & Partial<Pick<MenuTriggerProps, 'onOpenMenu'>>

function BottomNav({ items, isMenuOpen, onOpenMenu }: BottomNavProps) {
  return (
    <nav className="ec-bottomnav" aria-label={ptBR.nav.label}>
      {items.map((item) => (
        <NavLink key={item.icon} to={item.to} end={item.end}>
          <Icon name={item.icon} />
          <span>{item.shortLabel}</span>
        </NavLink>
      ))}
      {onOpenMenu && (
        <button
          className="app-bottomnav-button"
          type="button"
          {...menuTriggerAttributes(isMenuOpen)}
          onClick={(event) => onOpenMenu(event.currentTarget)}
        >
          <Icon name="menu" />
          <span>{ptBR.nav.menu}</span>
        </button>
      )}
    </nav>
  )
}
