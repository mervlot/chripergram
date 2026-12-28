import { Suspense, useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Hash,
  Bell,
  Mail,
  Bookmark,
  User,
  Settings,
  Plus,
  LogOut,
  MoreHorizontal,
  Search,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '../store/auth';
import { useRealtime } from '../store/realtime';
import { useT } from '../lib/i18n';
import { toast } from '../store/toast';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import { Dismiss } from './Dismiss';
import { PostComposer } from './PostComposer';
import { RightSidebar } from './RightSidebar';
import { ScrollToTop } from './ScrollToTop';
import { Spinner } from './Spinner';
import { RealtimeBridge } from './RealtimeBridge';
import { CallOverlay } from './CallOverlay';
import { QuickSearch } from './QuickSearch';
import { GlassNavigation, GlassPopover, MenuItem } from './ui';
import { ICON_SIZE, buttonClass, cn } from '../lib/ui';
import { useScrollRestoration } from '../hooks/useScrollRestoration';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Home;
  badge?: number;
}

export function Layout() {
  const t = useT();
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const location = useLocation();
  useScrollRestoration();
  const { notifUnread, dmUnread } = useRealtime();
  const [compose, setCompose] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [quickSearch, setQuickSearch] = useState(false);
  const closeCompose = useCallback(() => setCompose(false), []);
  const closeMobileMenu = useCallback(() => setMobileMenu(false), []);

  const isMessagesRoute = location.pathname.startsWith('/messages');
  const isPostRoute = /^\/post\/[^/]+$/.test(location.pathname);
  const isChatRoute = /^\/messages\/[^/]+/.test(location.pathname) || isPostRoute;
  const isHomeRoute = location.pathname === '/home';

  useEffect(() => {
    const openSearch = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuickSearch(true);
      } else if (!typing && event.key === '/') {
        event.preventDefault();
        setQuickSearch(true);
      }
    };

    window.addEventListener('keydown', openSearch);
    return () => window.removeEventListener('keydown', openSearch);
  }, []);

  useEffect(() => {
    const onNavigate = (event: Event) => {
      const path = (event as CustomEvent<string>).detail;
      if (typeof path === 'string') navigate(path);
    };

    const onMenu = () => setMobileMenu(true);
    const onCompose = () => setCompose(true);
    window.addEventListener('murmur:navigate', onNavigate);
    window.addEventListener('murmur:menu', onMenu);
    window.addEventListener('murmur:compose', onCompose);
    return () => {
      window.removeEventListener('murmur:navigate', onNavigate);
      window.removeEventListener('murmur:menu', onMenu);
      window.removeEventListener('murmur:compose', onCompose);
    };
  }, [navigate]);

  if (!user) return null;

  const items: NavItem[] = [
    { to: '/home', label: t('navHome'), icon: Home },
    { to: '/explore', label: t('navExplore'), icon: Hash },
    { to: '/notifications', label: t('navNotifications'), icon: Bell, badge: notifUnread },
    { to: '/messages', label: t('navMessages'), icon: Mail, badge: dmUnread },
    { to: `/${user.username}`, label: t('navProfile'), icon: User },
  ];

  const navItemCls = (active: boolean) =>
    cn(
      'group relative flex h-12 w-12 items-center justify-center rounded-xl transition-colors duration-150 [@media(max-height:560px)]:h-10 [@media(max-height:560px)]:w-10',
      active ? 'text-brand' : 'text-stone-400 hover:text-white',
    );

  return (
    <div className="flex min-h-dvh w-full items-start gap-2 px-2 2xl:mx-auto 2xl:max-w-[1440px]">
      <RealtimeBridge />
      <CallOverlay />

      {/* Desktop / tablet icon rail: every control shares one centre axis */}
      <header className="sticky top-0 z-30 hidden h-dvh w-14 shrink-0 flex-col items-center justify-between gap-2 py-4 md:flex">
        <NavLink
          to="/home"
          className="flex h-12 w-12 items-center justify-center rounded-full"
          aria-label={t('navHome')}
        >
          <img src="/icon.png" alt="" className="h-8 w-8 shrink-0 rounded-full bg-[#000000] object-contain" />
        </NavLink>

        <div className="flex flex-1 flex-col items-center justify-center">
          <nav aria-label="Main" className="flex flex-col items-center gap-1">
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                aria-label={item.label}
                className={({ isActive }) => navItemCls(isActive)}
              >
                {({ isActive }) => (
                  <>
                    <span className="relative shrink-0">
                      <item.icon size={25} strokeWidth={isActive ? 2.5 : 2} />
                      {!!item.badge && item.badge > 0 && (
                        <span className="absolute -right-2 -top-1.5 rounded-full px-1 text-center text-[10px] font-bold leading-[18px] text-brand">
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </span>
                    <RailTooltip label={item.label} />
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setCompose(true)}
            className={cn(
              buttonClass({ variant: 'primary', size: 'sm', pill: true }),
              'group relative mt-4 flex h-12 w-12 !min-h-0 items-center justify-center !px-0',
            )}
            aria-label={t('post')}
          >
            <Plus size={ICON_SIZE.md} />
            <RailTooltip label={t('post')} />
          </button>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu((open) => !open)}
            className="group relative flex h-12 w-12 items-center justify-center rounded-full p-1.5 transition-opacity hover:opacity-80"
            aria-label={`${t('navSettings')} — @${user.username}`}
            aria-expanded={menu}
          >
            <Avatar user={user} linkable={false} size="sm" />
            {!menu && <RailTooltip label={`@${user.username}`} />}
          </button>

          {menu && <Dismiss onDismiss={() => setMenu(false)} />}
          {menu && (
            <GlassPopover className="absolute bottom-0 left-full z-30 ml-3 w-64">
              <MenuItem icon={<Search size={ICON_SIZE.md} />} onClick={() => { setMenu(false); setQuickSearch(true); }}>
                {t('navSearch')}
              </MenuItem>
              <MenuItem icon={<Bookmark size={ICON_SIZE.md} />} onClick={() => { setMenu(false); navigate('/bookmarks'); }}>
                {t('navBookmarks')}
              </MenuItem>
              <MenuItem icon={<Settings size={ICON_SIZE.md} />} onClick={() => { setMenu(false); navigate('/settings'); }}>
                {t('navSettings')}
              </MenuItem>
              <MenuItem
                icon={<LogOut size={ICON_SIZE.md} />}
                onClick={async () => {
                  await logout();
                  toast('Signed out', 'info');
                  navigate('/login');
                }}
              >
                {t('logOut')} @{user.username}
              </MenuItem>
            </GlassPopover>
          )}
        </div>
      </header>

      <main
        className={`min-h-dvh w-full min-w-0 flex-1 ${
          isMessagesRoute ? 'max-w-[1040px]' : 'max-w-none'
        }`}
      >
        <div
          key={location.pathname}
          className={`min-w-0 animate-page-enter ${isChatRoute ? '' : 'mobile-content-pad md:pb-0'}`}
        >
          <Suspense fallback={<Spinner className="mt-24" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <RightSidebar />

      {/* Mobile tab bar: flush with the bottom edge, home-indicator safe */}
      {!isChatRoute && (
        <GlassNavigation aria-label="Primary" className="md:hidden">
          <div className="mx-auto grid h-14 w-full grid-cols-4 items-center">
            <MobileTab to="/home" label={t('navHome')} icon={Home} />
            <MobileTab to="/search" label={t('navSearch')} icon={Search} />
            <MobileTab to="/notifications" label={t('navNotifications')} icon={Bell} badge={notifUnread} />
            <MobileTab to="/messages" label={t('navMessages')} icon={MessageCircle} badge={dmUnread} />
          </div>
        </GlassNavigation>
      )}

      {!isChatRoute && <ScrollToTop home={isHomeRoute} />}

      <Modal open={compose} onClose={closeCompose} title="New post">
        <PostComposer autoFocus onPosted={closeCompose} />
      </Modal>

      <Modal open={mobileMenu} onClose={closeMobileMenu} title={t('yourMurmur')}>
        <div className="-mx-4 -mb-4">
          {[
            { to: `/${user.username}`, label: 'Profile', icon: User },
            { to: '/notifications', label: 'Notifications', icon: Bell },
            { to: '/messages', label: 'Messages', icon: Mail },
            { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
            { to: '/settings', label: 'Settings', icon: Settings },
          ].map((item) => (
            <MenuItem
              key={item.to}
              role={undefined}
              icon={<item.icon size={ICON_SIZE.md} />}
              onClick={() => {
                setMobileMenu(false);
                navigate(item.to);
              }}
              className="min-h-14 gap-3 border-t border-white/10 px-4 font-semibold"
            >
              {item.label}
            </MenuItem>
          ))}
        </div>
      </Modal>

      <QuickSearch open={quickSearch} onClose={() => setQuickSearch(false)} />
    </div>
  );
}

// Hover/focus label for the icon-only desktop rail. Shown to the right of the
// control so it never shifts the rail or overlaps neighbouring icons.
function RailTooltip({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-[#12161a] px-2.5 py-1.5 text-sm font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {label}
    </span>
  );
}

function MobileTab({
  to,
  label,
  icon: Icon,
  badge,
}: {
  to: string;
  label: string;
  icon: typeof Home;
  badge?: number;
}) {
  return (
    <NavLink
      to={to}
      aria-label={badge ? `${label}, ${badge} unread` : label}
      className={({ isActive }) =>
        `flex h-14 min-w-0 items-center justify-center transition-colors focus-visible:rounded-lg ${
          isActive ? 'text-brand' : 'text-stone-400 hover:text-white'
        }`
      }
    >
      {({ isActive }) => (
        <span className="relative flex h-11 w-11 items-center justify-center">
          <Icon size={28} strokeWidth={isActive ? 2.5 : 2} />
          {!!badge && badge > 0 && (
            <span className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold leading-none text-white shadow-sm">
              {badge > 99 ? '99+' : badge}
            </span>
          )}
        </span>
      )}
    </NavLink>
  );
}
