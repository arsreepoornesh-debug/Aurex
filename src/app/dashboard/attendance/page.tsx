'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  Search,
  UserCheck,
  UserX,
  CheckCircle2,
  Clock,
  BarChart2,
  Activity,
  Check,
  AlertTriangle,
  Download,
  Users,
  Stethoscope,
  RefreshCw,
} from 'lucide-react';
import { formatDate } from '@/lib/utils';
import { getServiceDisplayName } from '@/lib/packages';

const HOURS = [
  { hr: 6, label: '6AM' },
  { hr: 7, label: '7AM' },
  { hr: 8, label: '8AM' },
  { hr: 9, label: '9AM' },
  { hr: 10, label: '10AM' },
  { hr: 11, label: '11AM' },
  { hr: 12, label: '12PM' },
  { hr: 13, label: '1PM' },
  { hr: 14, label: '2PM' },
  { hr: 15, label: '3PM' },
  { hr: 16, label: '4PM' },
  { hr: 17, label: '5PM' },
  { hr: 18, label: '6PM' },
  { hr: 19, label: '7PM' },
  { hr: 20, label: '8PM' },
  { hr: 21, label: '9PM' },
];

const STATUS_OPTIONS = [
  { key: 'PRESENT', label: 'Present', activeCls: 'bg-emerald-600 text-white shadow-xs', idleCls: 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700' },
  { key: 'LATE_ARRIVAL', label: 'Late', activeCls: 'bg-amber-500 text-white shadow-xs', idleCls: 'bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-700' },
  { key: 'ABSENT', label: 'Absent', activeCls: 'bg-rose-600 text-white shadow-xs', idleCls: 'bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-700' },
  { key: 'CANCELLED', label: 'Cancelled', activeCls: 'bg-slate-700 text-white shadow-xs', idleCls: 'bg-slate-100 text-slate-600 hover:bg-slate-200' },
  { key: 'RESCHEDULED', label: 'Resched.', activeCls: 'bg-blue-600 text-white shadow-xs', idleCls: 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-700' },
];

function statusBadge(status: string) {
  switch (status) {
    case 'PRESENT':
      return { label: 'Present', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    case 'LATE_ARRIVAL':
      return { label: 'Late Arrival', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    case 'ABSENT':
      return { label: 'Absent', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
    case 'CANCELLED':
      return { label: 'Cancelled', cls: 'bg-slate-200 text-slate-700 border-slate-300' };
    case 'RESCHEDULED':
      return { label: 'Rescheduled', cls: 'bg-blue-100 text-blue-800 border-blue-200' };
    case 'NO_SHOW':
      return { label: 'No-Show', cls: 'bg-orange-100 text-orange-800 border-orange-200' };
    default:
      return { label: 'Pending', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  }
}

export default function AttendancePage() {
  const todayStr = new Date().toISOString().split('T')[0];
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>('daily');
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [trainerFilter, setTrainerFilter] = useState('ALL');
  const [selectedClient, setSelectedClient] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const [attendanceData, setAttendanceData] = useState<any>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'warning' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        period,
        from: fromDate,
        to: toDate,
        specialistId: trainerFilter,
        serviceType: categoryFilter,
        clientId: selectedClient,
      });

      const [aRes, cRes] = await Promise.all([
        fetch(`/api/attendance?${qs.toString()}`),
        fetch('/api/clients'),
      ]);

      if (aRes.ok) {
        const aData = await aRes.json();
        setAttendanceData(aData);
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        setClients(Array.isArray(cData) ? cData : []);
      }
    } catch (err) {
      console.error('Error loading attendance dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, [period, fromDate, toDate, trainerFilter, categoryFilter, selectedClient]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleMarkAttendance(
    sessionId: string,
    clientId: string,
    clientName: string,
    status: string,
    specialistId?: string
  ) {
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, clientId, status, specialistId }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Failed to update attendance');
        return;
      }

      if (data.lowSessionAlert) {
        showToast(
          'warning',
          `Alert: ${clientName} marked ${status.replace('_', ' ')} — only ${data.lowSessionAlert.sessionsRemaining} session(s) remaining!`
        );
      } else if (data.deductionAction === 'DEDUCTED') {
        showToast('success', `${clientName}: Marked ${status.replace('_', ' ')} (1 session deducted)`);
      } else if (data.deductionAction === 'RESTORED') {
        showToast('success', `${clientName}: Updated to ${status.replace('_', ' ')} (1 session restored)`);
      } else {
        showToast('success', `${clientName}: Marked ${status.replace('_', ' ')}`);
      }

      loadData();
    } catch {
      showToast('error', 'Error updating attendance');
    }
  }

  async function handleChangeTrainer(sessionId: string, clientId: string, currentStatus: string, specialistId: string) {
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, clientId, status: currentStatus || 'PENDING', specialistId }),
      });
      if (res.ok) {
        showToast('success', 'Trainer assigned to session successfully');
        loadData();
      }
    } catch {
      showToast('error', 'Failed to update trainer');
    }
  }

  const exportAttendanceCSV = () => {
    const rows = filteredRecords.map((r: any) => [
      formatDate(r.sessionDate),
      `${r.startTime} - ${r.endTime}`,
      r.clientCode,
      r.clientName,
      r.categoryLabel,
      r.trainerName,
      statusBadge(r.status).label,
      r.sessionDeducted ? 'Yes' : 'No',
      r.packageName,
      r.totalSessions === 0 ? 'Annual' : `${r.sessionsUsed}/${r.totalSessions}`,
      r.totalSessions === 0 ? 'Annual' : r.sessionsRemaining,
    ]);
    const headers = [
      'Date',
      'Time Slot',
      'Client ID',
      'Client Name',
      'Category',
      'Trainer',
      'Attendance Status',
      'Session Deducted',
      'Package',
      'Completed/Total',
      'Remaining Sessions',
    ];
    const csv =
      'data:text/csv;charset=utf-8,' +
      [headers, ...rows].map((row) => row.map((v: any) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `AUREX_Attendance_Report_${period}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const summary = attendanceData?.summary || {};
  const morningVsEvening = attendanceData?.morningVsEvening || { morning: {}, evening: {} };
  const slotUtilization = attendanceData?.slotUtilization || [];
  const categoryUtilization = attendanceData?.categoryUtilization || [];
  const trainerReports = attendanceData?.trainerReports || [];
  const weeklyOverview = attendanceData?.weeklyOverview || [];
  const lowSessionAlerts = attendanceData?.lowSessionAlerts || [];
  const specialists = attendanceData?.specialists || [];
  const sessions = attendanceData?.sessions || [];
  const records = attendanceData?.records || [];

  const q = searchTerm.toLowerCase().trim();
  const filteredRecords = records.filter((r: any) => {
    if (!q) return true;
    return (
      r.clientName?.toLowerCase().includes(q) ||
      r.clientCode?.toLowerCase().includes(q) ||
      r.clientPhone?.includes(q) ||
      r.trainerName?.toLowerCase().includes(q) ||
      r.categoryLabel?.toLowerCase().includes(q)
    );
  });

  const filteredSessions = sessions.filter((s: any) => {
    if (!q) return true;
    return (
      s.title?.toLowerCase().includes(q) ||
      s.specialist?.name?.toLowerCase().includes(q) ||
      s.bookings?.some(
        (b: any) =>
          b.client?.name?.toLowerCase().includes(q) ||
          b.client?.clientId?.toLowerCase().includes(q) ||
          b.client?.phone?.includes(q)
      )
    );
  });

  return (
    <div className="p-6 space-y-5 max-w-7xl mx-auto">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl border text-xs font-bold shadow-xl flex items-center gap-2 ${
            toast.type === 'warning'
              ? 'bg-amber-950/95 border-amber-500 text-amber-200'
              : toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500 text-rose-200'
              : 'bg-emerald-950/95 border-emerald-500 text-emerald-200'
          }`}
        >
          {toast.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <Check className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Low Session Alert Banner for Reception */}
      {lowSessionAlerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <span className="font-black text-amber-950">
                Low Session Alert ({lowSessionAlerts.length} client{lowSessionAlerts.length === 1 ? '' : 's'} with ≤ 2 sessions left):
              </span>{' '}
              <span className="text-amber-800">
                {lowSessionAlerts
                  .slice(0, 4)
                  .map((a: any) => `${a.clientName} (${a.sessionsRemaining}/${a.totalSessions} left)`)
                  .join(' • ')}
              </span>
            </div>
          </div>
          <Link
            href="/dashboard/renewals"
            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 text-center"
          >
            View Renewals
          </Link>
        </div>
      )}

      {/* 1. ATTENDANCE SUMMARY KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Present</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1">{summary.totalAttended ?? 0}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {summary.totalPresent ?? 0} Present • {summary.totalLateArrival ?? 0} Late Arrival
          </p>
        </div>

        <div className="bg-white rounded-xl border border-rose-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Absent</span>
            <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
              <UserX className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-600 mt-1">{summary.totalAbsent ?? 0}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {summary.totalCancelled ?? 0} Cancelled • {summary.totalRescheduled ?? 0} Rescheduled
          </p>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Attendance %</span>
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{summary.attendancePercentage ?? 0}%</div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Across {summary.totalRecords ?? 0} scheduled entries
          </p>
        </div>

        <div className="bg-white rounded-xl border border-purple-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Sessions Completed</span>
            <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-700 mt-1">{summary.totalSessionsCompleted ?? 0}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {sessions.length} total slots in {period} view
          </p>
        </div>
      </div>

      {/* Top Search & Period Switcher */}
      <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          {(['daily', 'weekly', 'monthly', 'custom'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3 py-1 rounded text-xs font-bold capitalize transition ${
                period === p ? 'bg-[#1e3a8a] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="bg-slate-100 border border-slate-200 rounded px-2.5 py-1.5 text-xs text-slate-700 font-bold outline-none"
        >
          <option value="ALL">All Categories</option>
          <option value="ANNUAL_MEMBERSHIP">Annual Membership</option>
          <option value="SEMI_PRIVATE">Semi-Private Training</option>
          <option value="PREMIUM">One-on-One Personal Training</option>
          <option value="SENIOR_CITIZENS">Senior Citizens Group</option>
          <option value="WOMENS_GROUP">Women&apos;s Group Program</option>
        </select>

        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Search client name, ID, phone, or trainer..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2 pointer-events-none" />
        </div>

        <button
          type="button"
          onClick={exportAttendanceCSV}
          className="px-3.5 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          Export CSV / Excel
        </button>
      </div>

      {/* Filter Row (Dark Navy #1e3a8a) */}
      <div className="bg-[#1e3a8a] text-white p-3 rounded-lg shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center text-xs">
          <div className="flex items-center gap-1">
            <span className="text-slate-300 text-[11px]">From:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPeriod('custom');
              }}
              className="w-full bg-white/10 border border-white/20 rounded px-2 py-1 text-white text-xs outline-none"
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-slate-300 text-[11px]">To:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPeriod('custom');
              }}
              className="w-full bg-white/10 border border-white/20 rounded px-2 py-1 text-white text-xs outline-none"
            />
          </div>

          <select
            value={trainerFilter}
            onChange={(e) => setTrainerFilter(e.target.value)}
            className="w-full bg-white/10 border border-white/20 rounded px-2.5 py-1 text-white text-xs outline-none"
          >
            <option value="ALL" className="text-slate-900">—All Trainers—</option>
            {specialists.map((sp: any) => (
              <option key={sp.id} value={sp.id} className="text-slate-900">
                {sp.name}
              </option>
            ))}
          </select>

          <select
            value={selectedClient}
            onChange={(e) => setSelectedClient(e.target.value)}
            className="w-full bg-white/10 border border-white/20 rounded px-2.5 py-1 text-white text-xs outline-none truncate"
          >
            <option value="ALL" className="text-slate-900">—All Clients—</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id} className="text-slate-900">
                {c.name} ({c.clientId})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={loadData}
            className="w-full bg-[#3b82f6] hover:bg-blue-600 px-3 py-1 rounded text-white text-xs font-bold transition flex items-center justify-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Report</span>
          </button>
        </div>
      </div>

      {/* 2. LIVE SESSION ATTENDANCE ROSTER */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-emerald-600" />
            Live Session Attendance Roster ({period.toUpperCase()})
          </span>
          <span className="text-[11px] text-slate-500">
            Marking Present / Late auto-deducts 1 session (no duplicates). Corrections restore balance accurately.
          </span>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading sessions...</div>
        ) : filteredSessions.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No session slots found for the selected {period} filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSessions.map((s: any) => (
              <div key={s.id} className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-xs text-slate-900">
                      {formatDate(s.date)} • {s.startTime} – {s.endTime} ({getServiceDisplayName(s.serviceType)})
                    </span>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                      <Stethoscope className="w-3.5 h-3.5 text-slate-400" />
                      <span>Trainer:</span>
                      <select
                        value={s.specialistId}
                        onChange={(e) => {
                          const firstBooking = s.bookings?.[0];
                          if (firstBooking) {
                            const att = s.attendances?.find((a: any) => a.clientId === firstBooking.clientId);
                            handleChangeTrainer(s.id, firstBooking.clientId, att?.status || 'PENDING', e.target.value);
                          }
                        }}
                        className="bg-white border border-slate-200 rounded px-2 py-0.5 text-slate-800 font-semibold text-[11px]"
                      >
                        {specialists.map((sp: any) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200 self-start">
                    {s.bookings.length}/{s.maxCapacity} Occupied ({Math.max(0, s.maxCapacity - s.bookings.length)} Free)
                  </span>
                </div>

                {s.bookings.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">No bookings in this slot.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {s.bookings.map((b: any) => {
                      const att = s.attendances?.find((a: any) => a.clientId === b.clientId);
                      const status = att?.status || 'PENDING';
                      const badge = statusBadge(status);
                      const pkg = b.clientPackage || b.client?.packages?.[0];
                      const isLow = pkg && pkg.totalSessions > 0 && pkg.sessionsRemaining <= 2;

                      return (
                        <div
                          key={b.id}
                          className={`bg-white p-3 rounded-lg border flex flex-col gap-2 shadow-xs ${
                            isLow ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Link
                                href={`/dashboard/clients/${b.clientId}`}
                                className="font-bold text-xs text-[#3b82f6] hover:underline block"
                              >
                                {b.client?.name}
                              </Link>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {b.client?.clientId}
                              </span>
                            </div>

                            <div className="text-right">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                                {badge.label}
                              </span>
                              {pkg && (
                                <div className={`text-[10px] font-mono font-bold mt-1 ${isLow ? 'text-rose-600' : 'text-slate-600'}`}>
                                  {pkg.totalSessions === 0
                                    ? `Annual (${pkg.sessionsUsed || 0} visits)`
                                    : `${pkg.sessionsUsed}/${pkg.totalSessions} done • ${pkg.sessionsRemaining} left`}
                                </div>
                              )}
                            </div>
                          </div>

                          {isLow && (
                            <div className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              Only {pkg.sessionsRemaining} session(s) remaining — notify reception for renewal!
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1">
                            {STATUS_OPTIONS.map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() =>
                                  handleMarkAttendance(s.id, b.clientId, b.client?.name || 'Client', opt.key, s.specialistId)
                                }
                                className={`flex-1 min-w-[60px] py-1 px-1.5 rounded text-[10px] font-bold transition ${
                                  status === opt.key ? opt.activeCls : opt.idleCls
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. UTILIZATION OVERVIEW: MORNING/EVENING + CATEGORY + TIME SLOTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Morning vs Evening Utilization */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 pb-2 border-b border-slate-100">
            <Clock className="w-4 h-4 text-amber-500" />
            Morning vs Evening Utilization
          </div>
          {[
            { label: 'Morning (Before 12 PM)', data: morningVsEvening.morning, barCls: 'bg-amber-500' },
            { label: 'Afternoon / Evening (12 PM+)', data: morningVsEvening.evening, barCls: 'bg-blue-600' },
          ].map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700">{row.label}</span>
                <span className="font-mono font-bold text-slate-900">
                  {row.data?.occupied ?? 0}/{row.data?.capacity ?? 0} ({row.data?.rate ?? 0}%)
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${row.barCls}`}
                  style={{ width: `${Math.min(100, row.data?.rate ?? 0)}%` }}
                />
              </div>
              <div className="text-[10px] text-slate-400">
                {row.data?.sessions ?? 0} slots • {row.data?.available ?? 0} available seats
              </div>
            </div>
          ))}
        </div>

        {/* Category-wise Utilization */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 pb-2 border-b border-slate-100">
            <Users className="w-4 h-4 text-purple-600" />
            Category-wise Utilization
          </div>
          {categoryUtilization.map((cat: any) => (
            <div key={cat.category} className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-bold text-slate-700">{cat.label}</span>
                <span className="font-mono text-slate-600">
                  {cat.occupied}/{cat.capacity} ({cat.utilizationRate}%) • {cat.available} free
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full"
                  style={{ width: `${Math.min(100, cat.utilizationRate)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Time-Slot-wise Occupied vs Available */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 pb-2 border-b border-slate-100">
            <BarChart2 className="w-4 h-4 text-emerald-600" />
            Time-Slot Occupied vs Available
          </div>
          {slotUtilization.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No scheduled slots in this range.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {slotUtilization.map((sl: any) => (
                <div key={sl.slot} className="p-2 rounded bg-slate-50 border border-slate-200 text-[11px]">
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>{sl.slot}</span>
                    <span className="font-mono text-emerald-700">{sl.utilizationRate}%</span>
                  </div>
                  <div className="flex justify-between text-slate-500 mt-0.5">
                    <span>{sl.occupied} Occupied</span>
                    <span>{sl.available} Available (of {sl.capacity})</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4. WEEKLY ATTENDANCE HEATMAP (REAL DB DATA) */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600" />
            Weekly Attendance &amp; Slot Density Heatmap (6 AM – 9 PM)
          </span>
          <span className="text-[11px] text-slate-400">Live occupied / present counts per hour</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-center border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-600 font-bold">
                <th className="py-2 px-3 text-left w-36 border border-slate-200">Date</th>
                {HOURS.map((h) => (
                  <th key={h.hr} className="py-2 px-1 border border-slate-200 min-w-[36px]">
                    {h.label}
                  </th>
                ))}
                <th className="py-2 px-2 border border-slate-200">Total</th>
              </tr>
            </thead>
            <tbody>
              {weeklyOverview.map((row: any, idx: number) => (
                <tr key={idx}>
                  <td className="py-2 px-3 text-left font-bold text-slate-800 bg-slate-50 border border-slate-200 whitespace-nowrap">
                    {row.dateLabel}
                  </td>
                  {HOURS.map((h) => {
                    const cnt = row.counts?.[h.hr] || 0;
                    let bg = 'bg-slate-50 text-slate-300';
                    if (cnt === 1) bg = 'bg-emerald-100 text-emerald-800 font-bold';
                    if (cnt === 2) bg = 'bg-emerald-200 text-emerald-900 font-bold';
                    if (cnt === 3) bg = 'bg-emerald-400 text-white font-bold';
                    if (cnt >= 4) bg = 'bg-emerald-600 text-white font-black';
                    return (
                      <td key={h.hr} className={`py-2 px-1 border border-slate-200 ${bg}`}>
                        {cnt > 0 ? cnt : ''}
                      </td>
                    );
                  })}
                  <td className="py-2 px-2 border border-slate-200 font-mono font-bold text-slate-700 bg-slate-50">
                    {row.total}/{row.capacity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. TRAINER-WISE ATTENDANCE REPORT */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-emerald-600" />
            Trainer-wise Attendance Report ({period.toUpperCase()})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 text-[11px]">
                <th className="py-2.5 px-4">Trainer</th>
                <th className="py-2.5 px-4 text-center">Sessions</th>
                <th className="py-2.5 px-4 text-center">Present</th>
                <th className="py-2.5 px-4 text-center">Late</th>
                <th className="py-2.5 px-4 text-center">Absent</th>
                <th className="py-2.5 px-4 text-center">Cancelled</th>
                <th className="py-2.5 px-4 text-center">Rescheduled</th>
                <th className="py-2.5 px-4 text-right">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trainerReports.map((tr: any) => (
                <tr key={tr.specialistId} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: tr.colorCode || '#10B981' }} />
                    {tr.name}
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-bold">{tr.sessionsCount}</td>
                  <td className="py-3 px-4 text-center text-emerald-600 font-bold">{tr.presentCount}</td>
                  <td className="py-3 px-4 text-center text-amber-600 font-bold">{tr.lateCount}</td>
                  <td className="py-3 px-4 text-center text-rose-600 font-bold">{tr.absentCount}</td>
                  <td className="py-3 px-4 text-center text-slate-600">{tr.cancelledCount}</td>
                  <td className="py-3 px-4 text-center text-blue-600">{tr.rescheduledCount}</td>
                  <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                    {tr.attendancePercentage}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. DETAILED ATTENDANCE HISTORY LOG */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900">
            Attendance History &amp; Session Deduction Ledger ({filteredRecords.length} rows)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#1e40af] text-white font-bold uppercase tracking-wider text-[11px]">
                <th className="py-2.5 px-3">Date &amp; Slot</th>
                <th className="py-2.5 px-3">Client</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Trainer</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center">Deducted</th>
                <th className="py-2.5 px-3 text-right">Sessions (Done / Left)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No attendance records found for this filter.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r: any) => {
                  const badge = statusBadge(r.status);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-bold text-slate-800 block">{formatDate(r.sessionDate)}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {r.startTime} – {r.endTime}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <Link href={`/dashboard/clients/${r.clientId}`} className="font-bold text-[#3b82f6] hover:underline">
                          {r.clientName}
                        </Link>
                        <span className="block text-[10px] font-mono text-slate-400">{r.clientCode}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium">{r.categoryLabel}</td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium">{r.trainerName}</td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">
                        {r.sessionDeducted ? (
                          <span className="text-emerald-600">Yes (-1)</span>
                        ) : (
                          <span className="text-slate-400">No</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-700">
                        {r.totalSessions === 0
                          ? `Annual (${r.sessionsUsed} visits)`
                          : `${r.sessionsUsed}/${r.totalSessions} • ${r.sessionsRemaining} Left`}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
