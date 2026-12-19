'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Calendar,
  Clock,
  Search,
  Users,
  Crown,
  Sparkles,
  Layers,
  ChevronLeft,
  ChevronRight,
  X,
  UserCheck,
  PlusCircle,
  Repeat,
  HeartHandshake,
  AlertTriangle,
  RefreshCw,
  Trash2,
  CalendarDays,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { formatDate } from '@/lib/utils';

type SlotCategoryKey = 'SEMI_PRIVATE' | 'PREMIUM' | 'SENIOR_CITIZENS' | 'WOMENS_GROUP';

const SLOT_CATEGORIES: Record<
  SlotCategoryKey,
  {
    label: string;
    price: string;
    subtitle: string;
    maxCapacity: number;
    color: string;
    bg: string;
    border: string;
    badgeCls: string;
    icon: React.ReactNode;
  }
> = {
  SEMI_PRIVATE: {
    label: 'Semi-Private',
    price: '₹8,000 / ₹12,000',
    subtitle: '12 Sessions (₹8k) • 20 Sessions (₹12k) • Max 6/slot',
    maxCapacity: 6,
    color: 'text-purple-700',
    bg: 'bg-purple-50',
    border: 'border-purple-300',
    badgeCls: 'bg-purple-100 text-purple-700',
    icon: <Layers className="w-4 h-4" />,
  },
  PREMIUM: {
    label: 'One-on-One',
    price: '₹12,000 / ₹18,000',
    subtitle: '12 Sessions (₹12k) • 20 Sessions (₹18k) • 1/slot',
    maxCapacity: 1,
    color: 'text-amber-700',
    bg: 'bg-amber-50',
    border: 'border-amber-300',
    badgeCls: 'bg-amber-100 text-amber-700',
    icon: <Sparkles className="w-4 h-4" />,
  },
  SENIOR_CITIZENS: {
    label: 'Senior Citizens Group',
    price: '₹6,000',
    subtitle: '2 sessions per week • GST Inclusive',
    maxCapacity: 8,
    color: 'text-blue-700',
    bg: 'bg-blue-50',
    border: 'border-blue-300',
    badgeCls: 'bg-blue-100 text-blue-700',
    icon: <HeartHandshake className="w-4 h-4" />,
  },
  WOMENS_GROUP: {
    label: "Women's Group",
    price: '₹7,500',
    subtitle: '3 sessions per week • GST Inclusive',
    maxCapacity: 8,
    color: 'text-pink-700',
    bg: 'bg-pink-50',
    border: 'border-pink-300',
    badgeCls: 'bg-pink-100 text-pink-700',
    icon: <Users className="w-4 h-4" />,
  },
};

function getMonday(dateStr: string) {
  const d = new Date(dateStr);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.getFullYear(), d.getMonth(), diff);
}

function SlotBookingContent() {
  const searchParams = useSearchParams();
  const rawCat = searchParams.get('category') || 'SEMI_PRIVATE';
  const initialCategory: SlotCategoryKey =
    rawCat in SLOT_CATEGORIES ? (rawCat as SlotCategoryKey) : 'SEMI_PRIVATE';
  const preSelectedClient = searchParams.get('client') || '';

  const todayStr = new Date().toISOString().split('T')[0];
  const [category, setCategory] = useState<SlotCategoryKey>(initialCategory);
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [sessions, setSessions] = useState<any[]>([]);
  const [allDaySessions, setAllDaySessions] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [specialists, setSpecialists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [selectedSession, setSelectedSession] = useState<any>(null);
  const [bookingClientId, setBookingClientId] = useState(preSelectedClient);
  const [isWaitlistMode, setIsWaitlistMode] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);

  const [showCreateSlotModal, setShowCreateSlotModal] = useState(false);
  const [slotForm, setSlotForm] = useState({
    title: '',
    date: todayStr,
    startTime: '08:00',
    endTime: '09:00',
    serviceType: initialCategory as SlotCategoryKey,
    specialistId: '',
    maxCapacity: SLOT_CATEGORIES[initialCategory].maxCapacity,
  });

  const [showRecurringModal, setShowRecurringModal] = useState(false);
  const [recurringForm, setRecurringForm] = useState({
    serviceType: 'SENIOR_CITIZENS' as SlotCategoryKey,
    frequency: '2X_WEEK' as '2X_WEEK' | '3X_WEEK',
    startTime: '07:00',
    endTime: '08:00',
    specialistId: '',
    weeks: 4,
  });

  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [rescheduleBooking, setRescheduleBooking] = useState<any>(null);
  const [rescheduleTargetId, setRescheduleTargetId] = useState('');

  const showMsg = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4500);
  };

  const weekStart = getMonday(selectedDate);
  const weekDays = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
    return {
      dateStr: d.toISOString().split('T')[0],
      dayShort: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: d.getDate(),
      monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
    };
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const from = weekDays[0].dateStr;
      const to = weekDays[5].dateStr;
      const sessUrl =
        viewMode === 'week'
          ? `/api/sessions?from=${from}&to=${to}&serviceType=${category}`
          : `/api/sessions?date=${selectedDate}&serviceType=${category}`;

      const [sessRes, allRes, cliRes, specRes] = await Promise.all([
        fetch(sessUrl),
        fetch(`/api/sessions?from=${from}&to=${to}`),
        fetch('/api/clients'),
        fetch('/api/specialists'),
      ]);

      const sessData = await sessRes.json();
      const allData = await allRes.json();
      const cliData = await cliRes.json();
      const specData = await specRes.json();

      setSessions(Array.isArray(sessData) ? sessData : []);
      setAllDaySessions(Array.isArray(allData) ? allData : []);
      setClients(Array.isArray(cliData) ? cliData : []);
      setSpecialists(Array.isArray(specData) ? specData : []);

      if (Array.isArray(specData) && specData.length > 0) {
        setSlotForm((f) => (f.specialistId ? f : { ...f, specialistId: specData[0].id }));
        setRecurringForm((f) => (f.specialistId ? f : { ...f, specialistId: specData[0].id }));
      }
    } catch (err) {
      console.error('Error loading slot booking data:', err);
    } finally {
      setLoading(false);
    }
  }, [category, selectedDate, viewMode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const meta = SLOT_CATEGORIES[category];

  const selectedClientObj = clients.find((c) => c.id === bookingClientId);
  const selectedClientPkg = selectedClientObj?.packages?.[0] || null;
  const pkgValidation = (() => {
    if (!bookingClientId) return { ok: false, reason: 'Select a client to verify package eligibility.' };
    if (!selectedClientPkg) return { ok: false, reason: 'Client has no enrolled package. Enroll them in Clinical Packages first.' };
    const isExpired =
      new Date(selectedClientPkg.expiryDate) < new Date() || selectedClientPkg.status === 'EXPIRED';
    if (isExpired) {
      return {
        ok: false,
        reason: `Package expired on ${formatDate(selectedClientPkg.expiryDate)}. Renew before booking.`,
      };
    }
    const isAnnual = selectedClientPkg.serviceType === 'ANNUAL_MEMBERSHIP' && selectedClientPkg.totalSessions === 0;
    if (!isAnnual && (selectedClientPkg.sessionsRemaining <= 0 || selectedClientPkg.status === 'COMPLETED')) {
      return {
        ok: false,
        reason: '0 sessions remaining in active package. Renew before booking.',
      };
    }
    return {
      ok: true,
      reason: isAnnual
        ? `Annual Membership active until ${formatDate(selectedClientPkg.expiryDate)}`
        : `${selectedClientPkg.sessionsRemaining}/${selectedClientPkg.totalSessions} sessions left • Exp ${formatDate(selectedClientPkg.expiryDate)}`,
    };
  })();

  const filteredSessions = sessions.filter((s) => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      s.title?.toLowerCase().includes(q) ||
      s.startTime?.includes(q) ||
      s.specialist?.name?.toLowerCase().includes(q)
    );
  });

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingClientId || !selectedSession) return;
    setBookingLoading(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: selectedSession.id,
          clientId: bookingClientId,
          clientPackageId: selectedClientPkg?.id,
          allowWaitlist: isWaitlistMode,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowBookingModal(false);
        loadData();
        showMsg(
          'success',
          data.waitlisted ? 'Client added to slot waitlist!' : 'Slot booked successfully!'
        );
      } else {
        showMsg('error', data.error || 'Failed to book slot');
      }
    } catch {
      showMsg('error', 'Error booking slot');
    } finally {
      setBookingLoading(false);
    }
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...slotForm,
          title:
            slotForm.title ||
            `${SLOT_CATEGORIES[slotForm.serviceType].label} (${slotForm.startTime}–${slotForm.endTime})`,
        }),
      });
      if (res.ok) {
        setShowCreateSlotModal(false);
        setCategory(slotForm.serviceType);
        setSelectedDate(slotForm.date);
        loadData();
        showMsg('success', 'New session slot created!');
      } else {
        const err = await res.json();
        showMsg('error', err.error || 'Failed to create slot');
      }
    } catch {
      showMsg('error', 'Error creating slot');
    }
  };

  const handleCreateRecurringGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const dayOffsets = recurringForm.frequency === '2X_WEEK' ? [0, 3] : [0, 2, 4]; // Mon/Thu or Mon/Wed/Fri
    const catMeta = SLOT_CATEGORIES[recurringForm.serviceType];
    try {
      const promises: Promise<Response>[] = [];
      for (let w = 0; w < recurringForm.weeks; w++) {
        for (const offset of dayOffsets) {
          const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + w * 7 + offset);
          promises.push(
            fetch('/api/sessions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: `${catMeta.label} (${recurringForm.frequency === '2X_WEEK' ? '2x/Wk' : '3x/Wk'})`,
                date: d.toISOString().split('T')[0],
                startTime: recurringForm.startTime,
                endTime: recurringForm.endTime,
                serviceType: recurringForm.serviceType,
                specialistId: recurringForm.specialistId,
                maxCapacity: catMeta.maxCapacity,
              }),
            })
          );
        }
      }
      await Promise.all(promises);
      setShowRecurringModal(false);
      setCategory(recurringForm.serviceType);
      setViewMode('week');
      loadData();
      showMsg('success', `Recurring ${catMeta.label} schedule created for ${recurringForm.weeks} weeks!`);
    } catch {
      showMsg('error', 'Failed to create recurring schedule');
    }
  };

  const handleCancelBooking = async (bookingId: string, clientName: string) => {
    if (!confirm(`Cancel booking for ${clientName}? If someone is waitlisted, they will be promoted automatically.`)) return;
    try {
      const res = await fetch(`/api/bookings?bookingId=${bookingId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        showMsg('success', data.message || 'Booking cancelled');
        loadData();
      } else {
        showMsg('error', data.error || 'Failed to cancel booking');
      }
    } catch {
      showMsg('error', 'Error cancelling booking');
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleBooking || !rescheduleTargetId) return;
    try {
      const res = await fetch('/api/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: rescheduleBooking.id,
          targetSessionId: rescheduleTargetId,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowRescheduleModal(false);
        setRescheduleBooking(null);
        setRescheduleTargetId('');
        showMsg('success', 'Booking rescheduled successfully!');
        loadData();
      } else {
        showMsg('error', data.error || 'Failed to reschedule');
      }
    } catch {
      showMsg('error', 'Error rescheduling booking');
    }
  };

  const shiftDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  const renderSlotCard = (s: any) => {
    const confirmed = s.confirmedBookings || s.bookings || [];
    const waitlisted = s.waitlistBookings || [];
    const occupied = confirmed.length;
    const max = s.maxCapacity || meta.maxCapacity;
    const available = Math.max(0, max - occupied);
    const full = occupied >= max;
    const pct = Math.min(100, Math.round((occupied / max) * 100));

    return (
      <div
        key={s.id}
        className={`bg-white rounded-2xl border shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between ${
          full ? 'border-rose-200' : 'border-slate-200 hover:border-emerald-300'
        }`}
      >
        <div>
          <div className={`px-4 py-3 border-b ${full ? 'bg-rose-50 border-rose-100' : 'bg-slate-50 border-slate-100'}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-extrabold text-slate-900 text-sm">{s.title}</div>
                <div className="text-[11px] text-slate-500 font-mono mt-0.5 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  {formatDate(s.date)} • {s.startTime} – {s.endTime}
                </div>
              </div>
              {full ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200 whitespace-nowrap">
                  FULL
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                  {available} FREE
                </span>
              )}
            </div>
          </div>

          <div className="p-4 space-y-3">
            {/* Trainer */}
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-semibold">{s.specialist?.name || 'Unassigned'}</span>
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.badgeCls}`}>
                {meta.label}
              </span>
            </div>

            {/* Occupied vs Available Seats */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-1.5">
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {occupied} Occupied / {max} Total
                </span>
                <span className={full ? 'text-rose-600' : 'text-emerald-600'}>
                  {available} Available
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    pct >= 100 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            {/* Confirmed Clients */}
            {confirmed.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Booked Clients ({confirmed.length})
                </div>
                {confirmed.map((b: any) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-xs bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5 gap-2"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/clients/${b.clientId}`}
                        className="font-semibold text-slate-800 hover:text-emerald-600 truncate block"
                      >
                        {b.client?.name}
                      </Link>
                      <span className="text-[10px] font-mono text-slate-400">
                        {b.clientPackage
                          ? b.clientPackage.totalSessions === 0
                            ? 'Annual'
                            : `${b.clientPackage.sessionsRemaining} left`
                          : b.client?.clientId}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleBooking(b);
                          setRescheduleTargetId('');
                          setShowRescheduleModal(true);
                        }}
                        className="p-1 rounded hover:bg-blue-100 text-blue-600"
                        title="Reschedule"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(b.id, b.client?.name || 'Client')}
                        className="p-1 rounded hover:bg-rose-100 text-rose-600"
                        title="Cancel Booking"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Waitlist */}
            {waitlisted.length > 0 && (
              <div className="space-y-1 pt-2 border-t border-amber-100">
                <div className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">
                  Waitlist ({waitlisted.length})
                </div>
                {waitlisted.map((b: any, idx: number) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-[11px] bg-amber-50 border border-amber-200 rounded px-2 py-1"
                  >
                    <span className="font-semibold text-amber-900">
                      #{idx + 1} {b.client?.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCancelBooking(b.id, b.client?.name || 'Client')}
                      className="text-rose-600 hover:underline text-[10px] font-bold"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 pb-4">
          <button
            type="button"
            onClick={() => {
              setSelectedSession(s);
              setIsWaitlistMode(full);
              setShowBookingModal(true);
            }}
            className={`w-full py-2 rounded-xl text-xs font-bold transition shadow-sm ${
              full
                ? 'bg-amber-500 hover:bg-amber-600 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {full ? '+ Add to Waitlist' : `Book ${meta.label} Slot`}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        title="Slot Booking & Group Scheduling"
        subtitle="GST-Inclusive booking categories • Semi-Private (Max 6), One-on-One (1), Senior Citizens & Women's Group"
      />

      <div className="p-6 space-y-5 max-w-7xl mx-auto">
        {notification && (
          <div
            className={`fixed top-4 right-4 z-50 p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 shadow-xl ${
              notification.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
                : 'bg-red-950/90 border-red-500/50 text-red-200'
            }`}
          >
            {notification.type === 'success' ? '✓' : '✗'} {notification.message}
          </div>
        )}

        {/* Top Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            All Prices GST-Inclusive • Connected to Attendance, Packages &amp; Trainers
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/bookings"
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <CalendarDays className="w-4 h-4 text-blue-600" />
              View Today&apos;s Schedule
            </Link>
            <button
              type="button"
              onClick={() => {
                setRecurringForm((f) => ({
                  ...f,
                  serviceType: category === 'PREMIUM' ? 'SENIOR_CITIZENS' : category,
                  frequency: category === 'WOMENS_GROUP' ? '3X_WEEK' : '2X_WEEK',
                }));
                setShowRecurringModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Repeat className="w-4 h-4" />
              Recurring Weekly Group
            </button>
            <button
              type="button"
              onClick={() => {
                setSlotForm((f) => ({
                  ...f,
                  date: selectedDate,
                  serviceType: category,
                  maxCapacity: SLOT_CATEGORIES[category].maxCapacity,
                }));
                setShowCreateSlotModal(true);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              Create New Slot
            </button>
          </div>
        </div>

        {/* 4 Training Slot Category Cards + Annual Membership Separate Card */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(Object.entries(SLOT_CATEGORIES) as [SlotCategoryKey, typeof meta][]).map(([key, m]) => {
            const active = category === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setCategory(key)}
                className={`p-4 rounded-2xl border-2 text-left transition-all ${
                  active
                    ? `${m.bg} ${m.border} ${m.color} shadow-md scale-[1.01]`
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider">{m.label}</span>
                  {m.icon}
                </div>
                <div className="text-sm font-black font-mono text-slate-900">{m.price}</div>
                <div className="text-[10px] text-slate-500 mt-1 font-medium">{m.subtitle}</div>
              </button>
            );
          })}

          {/* Annual Membership — Managed as Membership, NOT a training slot */}
          <Link
            href="/dashboard/packages/annual-membership"
            className="p-4 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 text-left transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-1.5 text-emerald-700">
                <span className="text-[11px] font-black uppercase tracking-wider">Annual Membership</span>
                <Crown className="w-4 h-4" />
              </div>
              <div className="text-sm font-black font-mono text-slate-900">₹17,500</div>
              <div className="text-[10px] text-slate-500 mt-1 font-medium">
                12-month validity • Membership only (not a slot)
              </div>
            </div>
            <span className="text-[10px] font-bold text-emerald-700 mt-2 flex items-center gap-1">
              Manage Membership <ArrowRight className="w-3 h-3" />
            </span>
          </Link>
        </div>

        {/* Date Navigator, View Toggle & Search */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftDate(viewMode === 'week' ? -7 : -1)}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm text-slate-800 bg-slate-50 outline-none font-mono"
            />
            <button
              type="button"
              onClick={() => shiftDate(viewMode === 'week' ? 7 : 1)}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="px-3 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg"
            >
              Today
            </button>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3 py-1 rounded text-xs font-bold transition ${
                viewMode === 'day' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Day View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1 rounded text-xs font-bold transition ${
                viewMode === 'week' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Weekly Calendar
            </button>
          </div>

          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search slots by title, time, or trainer..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 focus:bg-white outline-none"
            />
          </div>

          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${meta.bg} ${meta.border} border ${meta.color}`}>
            {meta.icon}
            <span>Max {meta.maxCapacity}/slot</span>
          </div>
        </div>

        {/* Slots Content: Day View or Weekly Calendar View */}
        {loading ? (
          <div className="text-center py-16 text-slate-400">Loading {meta.label} slots...</div>
        ) : viewMode === 'week' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {weekDays.map((day) => {
              const daySlots = filteredSessions.filter(
                (s) => new Date(s.date).toISOString().split('T')[0] === day.dateStr
              );
              const isToday = day.dateStr === todayStr;
              return (
                <div
                  key={day.dateStr}
                  className={`bg-white rounded-2xl border p-3 space-y-2.5 min-h-[260px] ${
                    isToday ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div>
                      <span className="text-[10px] font-black uppercase text-slate-400">{day.dayShort}</span>
                      <div className="text-sm font-black text-slate-900">
                        {day.dayNum} {day.monthShort}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {daySlots.length}
                    </span>
                  </div>

                  {daySlots.length === 0 ? (
                    <p className="text-[11px] text-slate-300 italic py-4 text-center">No slots</p>
                  ) : (
                    daySlots.map((s) => {
                      const occ = s.currentCapacity || 0;
                      const max = s.maxCapacity || meta.maxCapacity;
                      const full = occ >= max;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setSelectedSession(s);
                            setIsWaitlistMode(full);
                            setShowBookingModal(true);
                          }}
                          className={`w-full text-left p-2.5 rounded-xl border text-[11px] transition ${
                            full
                              ? 'bg-rose-50 border-rose-200 hover:border-rose-400'
                              : 'bg-slate-50 border-slate-200 hover:border-emerald-400'
                          }`}
                        >
                          <div className="font-mono font-bold text-slate-900">{s.startTime}–{s.endTime}</div>
                          <div className="text-slate-600 truncate font-medium">{s.specialist?.name}</div>
                          <div className={`font-bold mt-1 ${full ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {occ}/{max} {full ? '(Waitlist)' : 'Open'}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 font-bold text-sm">No {meta.label} slots scheduled for {formatDate(selectedDate)}.</p>
            <button
              type="button"
              onClick={() => setShowCreateSlotModal(true)}
              className="mt-3 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              + Create {meta.label} Slot
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredSessions.map(renderSlotCard)}
          </div>
        )}

        {/* MODAL: BOOK SLOT OR ADD TO WAITLIST */}
        {showBookingModal && selectedSession && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {isWaitlistMode ? 'Add Client to Waitlist' : `Book ${meta.label} Slot`}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {selectedSession.title} • {selectedSession.startTime}–{selectedSession.endTime}
                  </p>
                </div>
                <button onClick={() => setShowBookingModal(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleBookSlot} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Select Client *
                  </label>
                  <select
                    value={bookingClientId}
                    onChange={(e) => setBookingClientId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white outline-none"
                    required
                  >
                    <option value="">-- Select Client --</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.clientId})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Live Package Eligibility Check */}
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    pkgValidation.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {!pkgValidation.ok && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                  <div>
                    <div className="font-bold">
                      {selectedClientPkg ? selectedClientPkg.name : 'Package Check'}
                    </div>
                    <div className="text-[11px] mt-0.5">{pkgValidation.reason}</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBookingModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bookingLoading || !pkgValidation.ok}
                    className={`px-5 py-2 rounded-xl text-white text-xs font-bold shadow disabled:opacity-50 ${
                      isWaitlistMode ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    {bookingLoading
                      ? 'Saving...'
                      : isWaitlistMode
                      ? 'Confirm Waitlist'
                      : 'Confirm Booking'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: CREATE NEW SLOT */}
        {showCreateSlotModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-extrabold text-slate-900">Create New Training Slot</h3>
                <button onClick={() => setShowCreateSlotModal(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateSlot} className="mt-4 space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    value={slotForm.serviceType}
                    onChange={(e) => {
                      const cat = e.target.value as SlotCategoryKey;
                      setSlotForm({
                        ...slotForm,
                        serviceType: cat,
                        maxCapacity: SLOT_CATEGORIES[cat].maxCapacity,
                      });
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  >
                    <option value="SEMI_PRIVATE">Semi-Private (Max 6 • ₹8k/₹12k)</option>
                    <option value="PREMIUM">One-on-One (Max 1 • ₹12k/₹18k)</option>
                    <option value="SENIOR_CITIZENS">Senior Citizens Group (₹6,000 • 2/wk)</option>
                    <option value="WOMENS_GROUP">Women&apos;s Group (₹7,500 • 3/wk)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Slot Title</label>
                  <input
                    type="text"
                    placeholder="e.g. Morning Semi-Private Conditioning"
                    value={slotForm.title}
                    onChange={(e) => setSlotForm({ ...slotForm, title: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Date</label>
                    <input
                      type="date"
                      value={slotForm.date}
                      onChange={(e) => setSlotForm({ ...slotForm, date: e.target.value })}
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Start</label>
                    <input
                      type="time"
                      value={slotForm.startTime}
                      onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">End</label>
                    <input
                      type="time"
                      value={slotForm.endTime}
                      onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Trainer *</label>
                    <select
                      value={slotForm.specialistId}
                      onChange={(e) => setSlotForm({ ...slotForm, specialistId: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                      required
                    >
                      {specialists.map((sp) => (
                        <option key={sp.id} value={sp.id}>{sp.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Max Capacity</label>
                    <input
                      type="number"
                      min={1}
                      value={slotForm.maxCapacity}
                      onChange={(e) => setSlotForm({ ...slotForm, maxCapacity: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                      required
                    />
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowCreateSlotModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600">Cancel</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold">Create Slot</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: RECURRING WEEKLY GROUP SCHEDULE */}
        {showRecurringModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-extrabold text-slate-900">Create Recurring Weekly Group Schedule</h3>
                <button onClick={() => setShowRecurringModal(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateRecurringGroup} className="mt-4 space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Group Category</label>
                  <select
                    value={recurringForm.serviceType}
                    onChange={(e) => {
                      const cat = e.target.value as SlotCategoryKey;
                      setRecurringForm({
                        ...recurringForm,
                        serviceType: cat,
                        frequency: cat === 'WOMENS_GROUP' ? '3X_WEEK' : '2X_WEEK',
                      });
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  >
                    <option value="SENIOR_CITIZENS">Senior Citizens Group (₹6,000 • 2/week)</option>
                    <option value="WOMENS_GROUP">Women&apos;s Group (₹7,500 • 3/week)</option>
                    <option value="SEMI_PRIVATE">Semi-Private (Max 6 • ₹8k/₹12k)</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Weekly Frequency</label>
                    <select
                      value={recurringForm.frequency}
                      onChange={(e) => setRecurringForm({ ...recurringForm, frequency: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                    >
                      <option value="2X_WEEK">2 Sessions/Week (Mon &amp; Thu)</option>
                      <option value="3X_WEEK">3 Sessions/Week (Mon, Wed &amp; Fri)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Duration (Weeks)</label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={recurringForm.weeks}
                      onChange={(e) => setRecurringForm({ ...recurringForm, weeks: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Start Time</label>
                    <input
                      type="time"
                      value={recurringForm.startTime}
                      onChange={(e) => setRecurringForm({ ...recurringForm, startTime: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">End Time</label>
                    <input
                      type="time"
                      value={recurringForm.endTime}
                      onChange={(e) => setRecurringForm({ ...recurringForm, endTime: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Assigned Trainer</label>
                  <select
                    value={recurringForm.specialistId}
                    onChange={(e) => setRecurringForm({ ...recurringForm, specialistId: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  >
                    {specialists.map((sp) => (
                      <option key={sp.id} value={sp.id}>{sp.name}</option>
                    ))}
                  </select>
                </div>
                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowRecurringModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600">Cancel</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold">Generate Schedule</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: RESCHEDULE BOOKING */}
        {showRescheduleModal && rescheduleBooking && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-extrabold text-slate-900">
                  Reschedule {rescheduleBooking.client?.name}
                </h3>
                <button onClick={() => setShowRescheduleModal(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleRescheduleSubmit} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Select New Slot *</label>
                  <select
                    value={rescheduleTargetId}
                    onChange={(e) => setRescheduleTargetId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                    required
                  >
                    <option value="">-- Choose Target Slot --</option>
                    {allDaySessions
                      .filter((s) => s.id !== rescheduleBooking.sessionId && (s.currentCapacity || 0) < s.maxCapacity)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {formatDate(s.date)} {s.startTime}–{s.endTime} • {s.title} ({s.currentCapacity}/{s.maxCapacity})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowRescheduleModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600">Cancel</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold">Confirm Reschedule</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SlotBookingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-slate-400">Loading Slot Booking...</div>}>
      <SlotBookingContent />
    </Suspense>
  );
}
