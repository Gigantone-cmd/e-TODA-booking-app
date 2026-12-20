import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Calculator,
  CalendarPlus,
  ClipboardList,
  History,
  LayoutDashboard,
  MapPin,
  Navigation,
  Star,
  UserCircle,
  Users,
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
  SosAlertView,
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
  const [sosAlerts, setSosAlerts] = useState<SosAlertView[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadWorkspaceData = useCallback(async (currentSession: AuthSession) => {
    setRefreshing(true);
    try {
      const [meRes, bookingsRes, notificationsRes, sosAlertsRes] = await Promise.all([
        api.me(),
        api.listBookings(),
        api.listNotifications(),
        api.listSosAlerts().catch(() => [] as SosAlertView[]),
      ]);
      setSession((prev) => ({
        ...prev,
        ...meRes,
      }));
      setBookings(bookingsRes);
      setNotifications(notificationsRes);
      setSosAlerts(sosAlertsRes);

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
    setSosAlerts([]);
    setNotificationsOpen(false);
  }

  function handleAccountDeleted() {
    setSession(null);
    setBookings([]);
    setDrivers([]);
    setUsers([]);
    setNotifications([]);
    setSosAlerts([]);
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

  if (bootstrapping) {
    return (
      <BulanMapProvider>
        <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center">
          <div className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
            Loading e-TODA Bulan...
          </div>
        </div>
      </BulanMapProvider>
    );
  }

  if (!session) {
    return (
      <BulanMapProvider>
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
        id: 'fares',
        label: 'Fare Calculator',
        icon: <Calculator className="w-4 h-4" aria-hidden="true" />,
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
        id: 'earnings',
        label: 'Earnings Summary',
        icon: <BarChart3 className="w-4 h-4" aria-hidden="true" />,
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
                sosAlerts={sosAlerts}
                onRefresh={handleRefresh}
                onNavigateTab={setActiveNav}
              />
            )}

            {session.user.role === 'DISPATCHER' && (
              <DispatcherDashboard
                activeTab={activeNav || 'queue'}
                currentUserId={session.user.id}
                bookings={bookings}
                drivers={drivers}
                users={users}
                sosAlerts={sosAlerts}
                onRefresh={handleRefresh}
                onNavigateTab={setActiveNav}
              />
            )}

            {session.user.role === 'DRIVER' && (
              <DriverDashboard
                activeTab={activeNav || 'assigned'}
                driver={session.driver}
                bookings={bookings}
                sosAlerts={sosAlerts}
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
