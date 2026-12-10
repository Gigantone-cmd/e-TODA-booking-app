import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Banknote, CalendarDays, TrendingUp, Wallet } from 'lucide-react';
import type { EnrichedBooking } from '../../types/etoda';
import { useTheme } from '../common/ThemeContext';
import { formatCurrencyPeso } from '../common/StatusText';

interface DriverEarningsChartProps {
  bookings: EnrichedBooking[];
}

type Granularity = 'DAILY' | 'WEEKLY';

interface EarningsBucket {
  key: string;
  label: string;
  rangeLabel: string;
  collectedPeso: number;
  pendingPeso: number;
  totalPeso: number;
  paidTrips: number;
  unpaidTrips: number;
}

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getMondayStart(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = copy.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  copy.setDate(copy.getDate() + diffToMonday);
  return copy;
}

function parseBookingCollectionDate(booking: EnrichedBooking): Date {
  const raw =
    booking.paidAt ||
    booking.trip?.completedAt ||
    booking.scheduledAt ||
    booking.createdAt;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return new Date();
  }
  return parsed;
}

function formatShortDayLabel(date: Date): string {
  return date.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
  });
}

function formatFullDayLabel(date: Date): string {
  return date.toLocaleDateString('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatWeekRangeLabel(weekStart: Date): { shortLabel: string; fullLabel: string } {
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  const startMonth = weekStart.toLocaleDateString('en-PH', { month: 'short' });
  const endMonth = weekEnd.toLocaleDateString('en-PH', { month: 'short' });

  const shortLabel =
    startMonth === endMonth
      ? `${startMonth} ${weekStart.getDate()}–${weekEnd.getDate()}`
      : `${startMonth} ${weekStart.getDate()}–${endMonth} ${weekEnd.getDate()}`;

  const fullLabel = `${weekStart.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
  })} – ${weekEnd.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;

  return { shortLabel, fullLabel };
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: EarningsBucket;
  }>;
}

function EarningsTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const bucket = payload[0]?.payload;
  if (!bucket) return null;

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-lg rounded-lg px-3.5 py-2.5 text-xs">
      <div className="font-semibold text-zinc-900 dark:text-zinc-100 pb-1.5 mb-1.5 border-b border-zinc-100 dark:border-zinc-800">
        {bucket.rangeLabel}
      </div>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
            <span className="w-2 h-2 rounded-sm bg-ssu-maroon-700 dark:bg-rose-400" />
            <span>Collected (Paid)</span>
          </span>
          <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
            {formatCurrencyPeso(bucket.collectedPeso)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
            <span className="w-2 h-2 rounded-sm bg-amber-500" />
            <span>Pending (Unpaid)</span>
          </span>
          <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
            {formatCurrencyPeso(bucket.pendingPeso)}
          </span>
        </div>
        <div className="pt-1 mt-1 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-4 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>
            {bucket.paidTrips} paid · {bucket.unpaidTrips} unpaid
          </span>
          <span className="font-mono font-medium text-zinc-700 dark:text-zinc-200">
            Total {formatCurrencyPeso(bucket.totalPeso)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function DriverEarningsChart({ bookings }: DriverEarningsChartProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [granularity, setGranularity] = useState<Granularity>('DAILY');
  const [dailyDays, setDailyDays] = useState<7 | 14>(7);

  const earningsData = useMemo(() => {
    const now = new Date();
    const todayKey = toLocalDateKey(now);
    const currentWeekKey = toLocalDateKey(getMondayStart(now));

    const eligible = bookings.filter(
      (b) => b.status !== 'CANCELLED' && b.status !== 'REJECTED',
    );

    const paidBookings = eligible.filter((b) => b.paymentStatus === 'PAID');
    const unpaidCompletedBookings = eligible.filter(
      (b) => b.status === 'COMPLETED' && b.paymentStatus === 'UNPAID',
    );

    let todayCollected = 0;
    let todayPaidCount = 0;
    let weekCollected = 0;
    let weekPaidCount = 0;
    let totalCollected = 0;

    for (const b of paidBookings) {
      const date = parseBookingCollectionDate(b);
      const dayKey = toLocalDateKey(date);
      const weekKey = toLocalDateKey(getMondayStart(date));
      const fare = Number(b.fareAmount) || 0;
      totalCollected += fare;
      if (dayKey === todayKey) {
        todayCollected += fare;
        todayPaidCount += 1;
      }
      if (weekKey === currentWeekKey) {
        weekCollected += fare;
        weekPaidCount += 1;
      }
    }

    const totalPending = unpaidCompletedBookings.reduce(
      (sum, b) => sum + (Number(b.fareAmount) || 0),
      0,
    );

    const avgFarePerPaidTrip =
      paidBookings.length > 0 ? Math.round(totalCollected / paidBookings.length) : 0;

    // Build daily buckets
    const dailyMap = new Map<string, EarningsBucket>();
    const dailyKeys: string[] = [];
    for (let i = dailyDays - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = toLocalDateKey(d);
      dailyKeys.push(key);
      dailyMap.set(key, {
        key,
        label: formatShortDayLabel(d),
        rangeLabel: formatFullDayLabel(d),
        collectedPeso: 0,
        pendingPeso: 0,
        totalPeso: 0,
        paidTrips: 0,
        unpaidTrips: 0,
      });
    }

    for (const b of paidBookings) {
      const key = toLocalDateKey(parseBookingCollectionDate(b));
      const bucket = dailyMap.get(key);
      if (bucket) {
        const fare = Number(b.fareAmount) || 0;
        bucket.collectedPeso += fare;
        bucket.totalPeso += fare;
        bucket.paidTrips += 1;
      }
    }
    for (const b of unpaidCompletedBookings) {
      const key = toLocalDateKey(parseBookingCollectionDate(b));
      const bucket = dailyMap.get(key);
      if (bucket) {
        const fare = Number(b.fareAmount) || 0;
        bucket.pendingPeso += fare;
        bucket.totalPeso += fare;
        bucket.unpaidTrips += 1;
      }
    }

    // Build weekly buckets (last 8 weeks)
    const weeklyMap = new Map<string, EarningsBucket>();
    const weeklyKeys: string[] = [];
    const thisMonday = getMondayStart(now);
    for (let w = 7; w >= 0; w -= 1) {
      const weekStart = new Date(
        thisMonday.getFullYear(),
        thisMonday.getMonth(),
        thisMonday.getDate() - w * 7,
      );
      const key = toLocalDateKey(weekStart);
      const { shortLabel, fullLabel } = formatWeekRangeLabel(weekStart);
      weeklyKeys.push(key);
      weeklyMap.set(key, {
        key,
        label: shortLabel,
        rangeLabel: `Week of ${fullLabel}`,
        collectedPeso: 0,
        pendingPeso: 0,
        totalPeso: 0,
        paidTrips: 0,
        unpaidTrips: 0,
      });
    }

    for (const b of paidBookings) {
      const key = toLocalDateKey(getMondayStart(parseBookingCollectionDate(b)));
      const bucket = weeklyMap.get(key);
      if (bucket) {
        const fare = Number(b.fareAmount) || 0;
        bucket.collectedPeso += fare;
        bucket.totalPeso += fare;
        bucket.paidTrips += 1;
      }
    }
    for (const b of unpaidCompletedBookings) {
      const key = toLocalDateKey(getMondayStart(parseBookingCollectionDate(b)));
      const bucket = weeklyMap.get(key);
      if (bucket) {
        const fare = Number(b.fareAmount) || 0;
        bucket.pendingPeso += fare;
        bucket.totalPeso += fare;
        bucket.unpaidTrips += 1;
      }
    }

    const dailyBuckets = dailyKeys.map((k) => dailyMap.get(k)!);
    const weeklyBuckets = weeklyKeys.map((k) => weeklyMap.get(k)!);

    return {
      todayCollected,
      todayPaidCount,
      weekCollected,
      weekPaidCount,
      totalCollected,
      paidCount: paidBookings.length,
      totalPending,
      unpaidCount: unpaidCompletedBookings.length,
      avgFarePerPaidTrip,
      dailyBuckets,
      weeklyBuckets,
    };
  }, [bookings, dailyDays]);

  const activeSeries =
    granularity === 'DAILY' ? earningsData.dailyBuckets : earningsData.weeklyBuckets;

  const periodCollectedTotal = activeSeries.reduce((s, b) => s + b.collectedPeso, 0);
  const periodPendingTotal = activeSeries.reduce((s, b) => s + b.pendingPeso, 0);
  const hasAnyChartData = periodCollectedTotal > 0 || periodPendingTotal > 0;

  const gridColor = isDark ? '#27272a' : '#e4e4e7';
  const axisColor = isDark ? '#a1a1aa' : '#52525b';
  const collectedColor = isDark ? '#fb7185' : '#800020';
  const pendingColor = isDark ? '#fbbf24' : '#d97706';

  return (
    <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp
              className="w-4 h-4 text-ssu-maroon-700 dark:text-rose-400 shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Tricycle Fare Collections &amp; Earnings Summary
            </h2>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Track daily and weekly paid tricycle fares alongside completed trips awaiting payment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
            <button
              type="button"
              onClick={() => setGranularity('DAILY')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                granularity === 'DAILY'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setGranularity('WEEKLY')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                granularity === 'WEEKLY'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Weekly
            </button>
          </div>

          {granularity === 'DAILY' && (
            <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() => setDailyDays(7)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums ${
                  dailyDays === 7
                    ? 'bg-white dark:bg-zinc-700 text-ssu-maroon-700 dark:text-rose-300 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                7D
              </button>
              <button
                type="button"
                onClick={() => setDailyDays(14)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums ${
                  dailyDays === 14
                    ? 'bg-white dark:bg-zinc-700 text-ssu-maroon-700 dark:text-rose-300 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                14D
              </button>
            </div>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40">
        <div className="px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            <Wallet className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400" aria-hidden="true" />
            <span>Today&apos;s Collections</span>
          </div>
          <div className="mt-1 font-mono text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
            {formatCurrencyPeso(earningsData.todayCollected)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
            {earningsData.todayPaidCount} paid trip{earningsData.todayPaidCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            <CalendarDays className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400" aria-hidden="true" />
            <span>This Week (Mon–Sun)</span>
          </div>
          <div className="mt-1 font-mono text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
            {formatCurrencyPeso(earningsData.weekCollected)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
            {earningsData.weekPaidCount} paid trip{earningsData.weekPaidCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            <Banknote className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Total Collected</span>
          </div>
          <div className="mt-1 font-mono text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatCurrencyPeso(earningsData.totalCollected)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
            {earningsData.paidCount} paid · Avg {formatCurrencyPeso(earningsData.avgFarePerPaidTrip)}/trip
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            <Banknote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Pending Collection</span>
          </div>
          <div className="mt-1 font-mono text-lg sm:text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {formatCurrencyPeso(earningsData.totalPending)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
            {earningsData.unpaidCount} completed unpaid trip{earningsData.unpaidCount === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Recharts Bar Chart */}
      <div className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs">
          <div className="font-medium text-zinc-700 dark:text-zinc-300">
            {granularity === 'DAILY'
              ? `Daily Fare Collections (Last ${dailyDays} Days)`
              : 'Weekly Fare Collections (Last 8 Weeks)'}
          </div>
          <div className="font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
            Period Collected:{' '}
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              {formatCurrencyPeso(periodCollectedTotal)}
            </span>
          </div>
        </div>

        <div className="w-full min-w-0 h-[260px] sm:h-[310px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={activeSeries}
              margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
              barGap={4}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
              <XAxis
                dataKey="label"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                interval={granularity === 'DAILY' && dailyDays === 14 ? 1 : 0}
              />
              <YAxis
                tickFormatter={(value) => `₱${value}`}
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={52}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' }}
                content={<EarningsTooltip />}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                iconType="square"
                iconSize={10}
              />
              <Bar
                dataKey="collectedPeso"
                name="Collected (Paid)"
                fill={collectedColor}
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
              />
              <Bar
                dataKey="pendingPeso"
                name="Pending (Completed Unpaid)"
                fill={pendingColor}
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {!hasAnyChartData && (
          <p className="mt-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No fare collections recorded in this period yet. Completed trips and paid bookings
            will automatically appear in the chart.
          </p>
        )}
      </div>
    </section>
  );
}
