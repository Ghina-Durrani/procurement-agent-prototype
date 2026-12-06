import {
  ClipboardCheck,
  FileText,
  FlaskConical,
  LayoutDashboard,
  type LucideIcon,
  Menu,
  Plus,
  RotateCcw,
  ScrollText,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { toast } from 'sonner'
import { BrandMark } from '@/components/domain/BrandMark'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ROLE_LABEL, USERS } from '@/sim/company'
import { canAct } from '@/sim/workflow'
import { useStore } from '@/store'

type NavItem = { to: string; label: string; Icon: LucideIcon; active: (p: string) => boolean; count?: number }

/** Same layout as the real app (features/shell/AppShell), plus a prototype user switcher. */
export function AppShell() {
  const { user, setUserId, requests, reset } = useStore()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const waiting = requests.filter((r) => canAct(r, user.id)).length

  const items: NavItem[] = [
    { to: '/', label: 'Dashboard', Icon: LayoutDashboard, active: (p) => p === '/' },
    {
      to: '/requests',
      label: 'Requests',
      Icon: FileText,
      active: (p) => p === '/requests' || (p.startsWith('/requests/') && p !== '/requests/new'),
    },
    { to: '/requests/new', label: 'New request', Icon: Plus, active: (p) => p === '/requests/new' },
    { to: '/tasks', label: 'My tasks', Icon: ClipboardCheck, active: (p) => p === '/tasks', count: waiting },
    { to: '/audit', label: 'Audit log', Icon: ScrollText, active: (p) => p === '/audit' },
    { to: '/tests', label: 'Test scenarios', Icon: FlaskConical, active: (p) => p === '/tests' },
  ]

  const linkClass = (active: boolean) =>
    cn(
      'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
      active
        ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-sm ring-1 ring-sidebar-border'
        : 'text-sidebar-foreground/85 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
    )

  const initials = (name: string) =>
    name
      .split(' ')
      .map((p) => p.charAt(0))
      .join('')
      .slice(-2)
      .toUpperCase()

  return (
    <div className="min-h-svh bg-background md:grid md:grid-cols-[17rem_1fr]">
      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar px-4 py-3 md:hidden">
        <BrandMark />
        <Button
          variant="ghost"
          size="icon"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
          className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          {menuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
        </Button>
      </header>
      <aside
        className={cn(
          'flex-col gap-6 bg-sidebar p-4 text-sidebar-foreground md:sticky md:top-0 md:flex md:h-svh md:overflow-y-auto',
          menuOpen ? 'fixed inset-x-0 top-[60px] bottom-0 z-20 flex overflow-y-auto' : 'hidden',
        )}
      >
        <Link to="/" className="hidden rounded-lg px-2 py-2 md:block">
          <BrandMark />
        </Link>
        <div className="flex-1">
          <p className="mb-2 px-3 text-xs font-semibold tracking-wider text-sidebar-muted uppercase">Workspace</p>
          <nav aria-label="Main" className="flex flex-col gap-1">
            {items.map(({ to, label, Icon, active, count }) => (
              <Link
                key={to}
                to={to}
                aria-current={active(pathname) ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={linkClass(active(pathname))}
              >
                <Icon aria-hidden className={cn('size-4', active(pathname) ? 'text-sidebar-primary' : 'text-sidebar-muted')} />
                <span className="flex-1">{label}</span>
                {count !== undefined && count > 0 && (
                  <span className="rounded-full bg-sidebar-primary px-2 text-xs font-semibold text-sidebar-primary-foreground">
                    {count}
                  </span>
                )}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-1 border-t border-sidebar-border pt-4">
          <p className="mb-1 px-3 text-xs font-semibold tracking-wider text-sidebar-muted uppercase">
            Act as (prototype)
          </p>
          {USERS.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => {
                setUserId(u.id)
                setMenuOpen(false)
              }}
              aria-pressed={u.id === user.id}
              className={cn(linkClass(u.id === user.id), 'w-full py-1.5 text-left')}
            >
              <span
                aria-hidden
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                  u.id === user.id ? 'bg-sidebar-primary text-sidebar-primary-foreground' : 'bg-sidebar-accent text-sidebar-primary',
                )}
              >
                {initials(u.name)}
              </span>
              <span className="min-w-0">
                <span className="block truncate">{u.name.replace('Demo ', '')}</span>
                <span className="block truncate text-xs text-sidebar-muted">{ROLE_LABEL[u.role]}</span>
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              reset()
              toast.success('Demo data cleared.')
            }}
            className={cn(linkClass(false), 'mt-1 w-full')}
          >
            <RotateCcw aria-hidden className="size-4 text-sidebar-muted" />
            Reset demo
          </button>
        </div>
      </aside>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-10 md:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outcome-review/30 bg-outcome-review-bg px-3 py-2 text-sm text-outcome-review">
          <span>
            <strong>Prototype</strong> — AI agents are simulated with scripted outputs; the Policy Engine and workflow rules run for real in your browser.
          </span>
          <span className="font-medium">
            Signed in as {user.name} ({ROLE_LABEL[user.role]})
          </span>
        </div>
        <Outlet />
      </main>
    </div>
  )
}
