import { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus,
  ClipboardList,
  History,
  LayoutDashboard,
  MapPin,
  Navigation,
  Star,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { api } from './api/client';
import { LandingAuthView } from './components/auth/LandingAuthView';
import { BulanMapProvider } from './components/common/BulanMapContext';
import { NotificationsPanel } from './components/common/NotificationsPanel';
import { ProfileInformationPanel } from './components/common/ProfileInformationPanel';
import { TricycleIcon } from './components/common/TricycleIcon';
import { WorkspaceShell } from './components/common/WorkspaceShell';
import type { NavItem } from './components/common/WorkspaceShell';
import { DispatcherDashboard } from './components/dispatcher/DispatcherDashboard';
import { DriverDashboard } from './components/driver/DriverDashboard';
import { StudentDashboard } from './components/student/StudentDashboard';
import type {
  AuthSession,
  DriverQueueItem,
  EnrichedBooking,
  InAppNotification,
  UserRecordView,
} from './types/etoda';

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [activeNav, setActiveNav] = useState<string>('');
  const [bookings, setBookings] = useState<EnrichedBooking[]>([]);
  const [drivers, setDrivers] = useState<DriverQueueItem[]>([]);
  const [users, setUsers] = useState<UserRecordView[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mapsIssue, setMapsIssue] = useState<'quota' | 'referrer' | 'auth' | null>(null);

  useEffect(() => {
    const onQuotaExceeded = (event: Event) => {
      const detail = (event as CustomEvent<{ reason?: 'quota' | 'referrer' | 'auth' }>).detail;
      setMapsIssue(detail?.reason || 'quota');
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const loadWorkspaceData = useCallback(async (currentSession: AuthSession) => {
    setRefreshing(true);
    try {
      const [meRes, bookingsRes, notificationsRes] = await Promise.all([
        api.me(),
        api.listBookings(),
        api.listNotifications(),
      ]);
      setSession((prev) => ({
        ...prev,
        ...meRes,
      }));
      setBookings(bookingsRes);
      setNotifications(notificationsRes);

      if (currentSession.user.role === 'DISPATCHER') {
        const [driversRes, usersRes] = await Promise.all([
          api.listDispatchDrivers(),
          api.listUsers(),
        ]);
        setDrivers(driversRes);
        setUsers(usersRes);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await api.me();
        if (!active) return;
        setSession(me);
        if (me.user.role === 'STUDENT') setActiveNav('book');
        if (me.user.role === 'DISPATCHER') setActiveNav('queue');
        if (me.user.role === 'DRIVER') setActiveNav('assigned');
        await loadWorkspaceData(me);
      } catch {
        if (active) setSession(null);
      } finally {
        if (active) setBootstrapping(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  // Periodic background sync every 15 seconds while signed in
  useEffect(() => {
    if (!session) return;
    const interval = window.setInterval(() => {
      loadWorkspaceData(session).catch(() => undefined);
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [session, loadWorkspaceData]);

  async function handleAuthenticated(newSession: AuthSession) {
    setSession(newSession);
    if (newSession.user.role === 'STUDENT') setActiveNav('book');
    if (newSession.user.role === 'DISPATCHER') setActiveNav('queue');
    if (newSession.user.role === 'DRIVER') setActiveNav('assigned');
    await loadWorkspaceData(newSession);
  }

  async function handleLogout() {
    await api.logout();
    setSession(null);
    setBookings([]);
    setDrivers([]);
    setUsers([]);
    setNotifications([]);
    setNotificationsOpen(false);
  }

  function handleAccountDeleted() {
    setSession(null);
    setBookings([]);
    setDrivers([]);
    setUsers([]);
    setNotifications([]);
    setNotificationsOpen(false);
  }

  async function handleRefresh() {
    if (!session) return;
    await loadWorkspaceData(session);
  }

  async function handleMarkNotificationRead(id: number) {
    await api.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    );
  }

  async function handleMarkAllRead() {
    await api.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  const quotaBanner = mapsIssue ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3">
      <span className="text-center">
        {mapsIssue === 'referrer' ? (
          <>
            Google Maps API key is not authorized for{' '}
            <span className="font-mono font-semibold">{window.location.origin}</span>. Add this
            domain to HTTP referrers in{' '}
            <a
              href="https://console.cloud.google.com/google/maps-apis/credentials?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              Google Cloud Console
            </a>{' '}
            or configure a production Maps key.
          </>
        ) : mapsIssue === 'auth' ? (
          <>
            Google Maps failed to authenticate. Check your{' '}
            <span className="font-mono font-semibold">VITE_GOOGLE_MAPS_API_KEY</span> and enabled
            Maps APIs in{' '}
            <a
              href="https://console.cloud.google.com/google/maps-apis/credentials?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              Google Cloud Console
            </a>
            .
          </>
        ) : (
          <>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </>
        )}
      </span>
      <button
        type="button"
        onClick={() => setMapsIssue(null)}
        aria-label="Dismiss Google Maps notice"
        className="p-1 rounded hover:bg-amber-200/60 text-amber-900 shrink-0 transition-colors"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  ) : null;

  if (bootstrapping) {
    return (
      <BulanMapProvider>
        {quotaBanner}
        <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
          <div className="text-sm font-medium text-zinc-600">
            Loading e-TODA Bulan...
          </div>
        </div>
      </BulanMapProvider>
    );
  }

  if (!session) {
    return (
      <BulanMapProvider>
        {quotaBanner}
        <LandingAuthView onAuthenticated={handleAuthenticated} />
      </BulanMapProvider>
    );
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const pendingCount = bookings.filter((b) => !b.isArchived && b.status === 'PENDING').length;
  const activeDriverCount = bookings.filter(
    (b) => !b.isArchived && (b.status === 'ASSIGNED' || b.status === 'IN_PROGRESS'),
  ).length;

  let portalTitle = 'Student Portal';
  let navItems: NavItem[] = [];

  if (session.user.role === 'STUDENT') {
    portalTitle = 'Student / Boarder Portal';
    const pendingReviewCount = bookings.filter(
      (b) => b.status === 'COMPLETED' && Boolean(b.driverName) && !b.review,
    ).length;
    navItems = [
      {
        id: 'book',
        label: 'Book & My Rides',
        icon: <CalendarPlus className="w-4 h-4" aria-hidden="true" />,
        badgeCount: bookings.filter(
          (b) =>
            !b.isArchived &&
            (b.status === 'PENDING' ||
              b.status === 'ASSIGNED' ||
              b.status === 'IN_PROGRESS'),
        ).length,
      },
      {
        id: 'status',
        label: 'Booking History',
        icon: <ClipboardList className="w-4 h-4" aria-hidden="true" />,
      },
      {
        id: 'reviews',
        label: 'Ratings & Feedback',
        icon: <Star className="w-4 h-4" aria-hidden="true" />,
        badgeCount: pendingReviewCount,
      },
      {
        id: 'map',
        label: 'Bulan Map',
        icon: <MapPin className="w-4 h-4" aria-hidden="true" />,
      },
      {
        id: 'profile',
        label: 'Profile Information',
        icon: <UserCircle className="w-4 h-4" aria-hidden="true" />,
      },
    ];
  } else if (session.user.role === 'DISPATCHER') {
    portalTitle = 'TODA Dispatch Console';
    const totalReviewsCount = drivers.reduce((sum, d) => sum + d.reviewCount, 0);
    navItems = [
      {
        id: 'queue',
        label: 'Dispatch Queue',
        icon: <LayoutDashboard className="w-4 h-4" aria-hidden="true" />,
        badgeCount: pendingCount,
      },
      {
        id: 'transit',
        label: 'Live Transit',
        icon: <Navigation className="w-4 h-4" aria-hidden="true" />,
        badgeCount: activeDriverCount,
      },
      {
        id: 'drivers',
        label: 'Driver Queue',
        icon: <TricycleIcon className="w-4 h-4" aria-hidden="true" />,
        badgeCount: drivers.filter((d) => d.availability === 'AVAILABLE').length,
      },
      {
        id: 'reviews',
        label: 'Driver Feedback',
        icon: <Star className="w-4 h-4" aria-hidden="true" />,
        badgeCount: totalReviewsCount,
      },
      {
        id: 'users',
        label: 'Users & Drivers',
        icon: <Users className="w-4 h-4" aria-hidden="true" />,
      },
      {
        id: 'map',
        label: 'Bulan Map',
        icon: <MapPin className="w-4 h-4" aria-hidden="true" />,
      },
      {
        id: 'profile',
        label: 'Profile Information',
        icon: <UserCircle className="w-4 h-4" aria-hidden="true" />,
      },
    ];
  } else {
    portalTitle = 'Tricycle Driver Terminal';
    navItems = [
      {
        id: 'assigned',
        label: 'Assigned Trips',
        icon: <TricycleIcon className="w-4 h-4" aria-hidden="true" />,
        badgeCount: activeDriverCount,
      },
      {
        id: 'history',
        label: 'Completed History',
        icon: <History className="w-4 h-4" aria-hidden="true" />,
      },
      {
        id: 'reviews',
        label: 'Ratings & Feedback',
        icon: <Star className="w-4 h-4" aria-hidden="true" />,
      },
      {
        id: 'map',
        label: 'Bulan Map',
        icon: <MapPin className="w-4 h-4" aria-hidden="true" />,
      },
      {
        id: 'profile',
        label: 'Profile Information',
        icon: <UserCircle className="w-4 h-4" aria-hidden="true" />,
      },
    ];
  }

  return (
    <BulanMapProvider>
      {quotaBanner}
      <WorkspaceShell
        user={session.user}
        portalTitle={portalTitle}
        navItems={navItems}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        unreadNotifications={unreadCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
        onRefresh={handleRefresh}
        refreshing={refreshing}
        onLogout={handleLogout}
      >
        {activeNav === 'profile' ? (
          <ProfileInformationPanel
            session={session}
            onUpdated={async (updated) => {
              setSession((prev) => ({
                ...prev,
                ...updated,
              }));
              await loadWorkspaceData(updated);
            }}
            onAccountDeleted={handleAccountDeleted}
          />
        ) : (
          <>
            {session.user.role === 'STUDENT' && (
              <StudentDashboard
                activeTab={activeNav || 'book'}
                studentProfile={session.studentProfile}
                bookings={bookings}
                onRefresh={handleRefresh}
              />
            )}

            {session.user.role === 'DISPATCHER' && (
              <DispatcherDashboard
                activeTab={activeNav || 'queue'}
                currentUserId={session.user.id}
                bookings={bookings}
                drivers={drivers}
                users={users}
                onRefresh={handleRefresh}
                onNavigateTab={setActiveNav}
              />
            )}

            {session.user.role === 'DRIVER' && (
              <DriverDashboard
                activeTab={activeNav || 'assigned'}
                driver={session.driver}
                bookings={bookings}
                onRefresh={handleRefresh}
              />
            )}
          </>
        )}
      </WorkspaceShell>

      <NotificationsPanel
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        onMarkRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllRead}
      />
    </BulanMapProvider>
  );
}
