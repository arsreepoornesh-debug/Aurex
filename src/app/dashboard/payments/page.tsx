'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  PlusCircle,
  Search,
  CreditCard,
  DollarSign,
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Layers,
  Printer,
  Crown,
  AlertTriangle,
  Phone,
  ArrowRight,
  Users,
  HeartHandshake,
  Download,
  Bell,
  History,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Lock,
} from 'lucide-react';
import { formatCurrency, formatDate } from '@/lib/utils';
import { canViewRevenue } from '@/lib/rbac';
import {
  getDefaultPackagePrice,
  getServiceDisplayName,
  PackageCategoryKey,
} from '@/lib/packages';
import { Header } from '@/components/layout/Header';

type PaymentTab =
  | 'DUE_PAYMENTS'
  | 'EXPIRING'
  | 'ANNUAL_MEMBERSHIP'
  | 'SEMI_PRIVATE'
  | 'PREMIUM'
  | 'SENIOR_CITIZENS'
  | 'WOMENS_GROUP'
  | 'ALL'
  | 'PAID';

function getPackagePaymentStatus(cp: any): 'PAID' | 'PARTIAL' | 'PENDING' {
  const bal = cp.balanceRemaining ?? 0;
  const paid = cp.amountPaid ?? cp.pricePaid ?? 0;
  if (bal <= 0) return 'PAID';
  if (paid > 0) return 'PARTIAL';
  return 'PENDING';
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'PAID':
      return {
        label: 'Paid',
        cls: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
      };
    case 'PARTIAL':
      return {
        label: 'Partially Paid',
        cls: 'bg-amber-100 text-amber-800 border border-amber-200',
      };
    case 'PENDING':
      return {
        label: 'Pending',
        cls: 'bg-rose-100 text-rose-800 border border-rose-200',
      };
    case 'REFUNDED':
      return {
        label: 'Refunded',
        cls: 'bg-slate-200 text-slate-700 border border-slate-300',
      };
    default:
      return {
        label: status,
        cls: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
  }
}

function getCategoryBadgeCls(serviceType: string) {
  switch (serviceType) {
    case 'ANNUAL_MEMBERSHIP':
      return 'bg-emerald-100 text-emerald-700';
    case 'SEMI_PRIVATE':
      return 'bg-purple-100 text-purple-700';
    case 'PREMIUM':
      return 'bg-amber-100 text-amber-700';
    case 'SENIOR_CITIZENS':
      return 'bg-blue-100 text-blue-700';
    case 'WOMENS_GROUP':
      return 'bg-pink-100 text-pink-700';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

function getPaymentMethodLabel(method: string) {
  switch (method) {
    case 'UPI':
      return 'UPI';
    case 'CARD':
      return 'Card';
    case 'BANK_TRANSFER':
      return 'Bank Transfer';
    case 'CASH':
      return 'Cash';
    default:
      return method;
  }
}

export default function PaymentsPage() {
  const { data: session } = useSession();
  const userRole = (session?.user as any)?.role || 'RECEPTIONIST';
  const showRevenue = canViewRevenue(userRole);

  const [payments, setPayments] = useState<any[]>([]);
  const [clientPackages, setClientPackages] = useState<any[]>([]);
  const [allClients, setAllClients] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'PARTIAL' | 'PENDING'>('ALL');
  const [methodFilter, setMethodFilter] = useState<'ALL' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CASH'>('ALL');
  const [activeTab, setActiveTab] = useState<PaymentTab>('DUE_PAYMENTS');

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [selectedPackageForPayment, setSelectedPackageForPayment] = useState<any | null>(null);
  const [receiptModalPayment, setReceiptModalPayment] = useState<any | null>(null);
  const [historyPackage, setHistoryPackage] = useState<any | null>(null);

  const [form, setForm] = useState({
    clientId: '',
    clientPackageId: '',
    amount: '',
    paymentMethod: 'UPI',
    notes: '',
    isRefund: false,
  });

  function showToast(type: 'success' | 'error', message: string) {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  }

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch('/api/payments');
      const data = await res.json();
      setPayments(data.payments || []);
      setClientPackages(data.clientPackages || []);
      setAllClients(data.clients || []);
      setSummary(data.summary || null);
    } catch (err) {
      console.error('Error loading payment data:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const now = new Date();

  const duePaymentPackages = clientPackages.filter((cp) => (cp.balanceRemaining || 0) > 0);
  const activePaidPackages = clientPackages.filter((cp) => (cp.balanceRemaining || 0) <= 0);

  const expiringPackages = [...clientPackages]
    .map((cp) => {
      const expDate = new Date(cp.expiryDate);
      const diffDays = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      const lowSessions = cp.totalSessions > 0 && cp.sessionsRemaining <= 2;
      let expiryStatus: 'EXPIRED' | 'CRITICAL' | 'EXPIRING_SOON' | 'HEALTHY' = 'HEALTHY';
      if (diffDays < 0 || cp.status === 'EXPIRED') expiryStatus = 'EXPIRED';
      else if (diffDays <= 5 || lowSessions) expiryStatus = 'CRITICAL';
      else if (diffDays <= 15) expiryStatus = 'EXPIRING_SOON';
      return { ...cp, diffDays, lowSessions, expiryStatus };
    })
    .sort((a, b) => a.diffDays - b.diffDays);

  const renewalDueList = expiringPackages.filter(
    (p) => p.expiryStatus === 'EXPIRED' || p.expiryStatus === 'CRITICAL' || p.expiryStatus === 'EXPIRING_SOON'
  );

  // Filtered client packages based on active tab + search + payment status
  const getDisplayClientPackages = () => {
    let list = clientPackages;
    if (activeTab === 'DUE_PAYMENTS') list = duePaymentPackages;
    else if (activeTab === 'PAID') list = activePaidPackages;
    else if (
      activeTab === 'ANNUAL_MEMBERSHIP' ||
      activeTab === 'SEMI_PRIVATE' ||
      activeTab === 'PREMIUM' ||
      activeTab === 'SENIOR_CITIZENS' ||
      activeTab === 'WOMENS_GROUP'
    ) {
      list = clientPackages.filter((cp) => cp.serviceType === activeTab);
    }

    if (statusFilter !== 'ALL') {
      list = list.filter((cp) => getPackagePaymentStatus(cp) === statusFilter);
    }

    const term = searchTerm.toLowerCase().trim();
    if (!term) return list;
    return list.filter(
      (cp) =>
        cp.client?.name?.toLowerCase().includes(term) ||
        cp.client?.clientId?.toLowerCase().includes(term) ||
        cp.client?.phone?.includes(term) ||
        cp.name?.toLowerCase().includes(term)
    );
  };

  // Filtered transactions for ALL tab
  const filteredPayments = payments.filter((p) => {
    const term = searchTerm.toLowerCase().trim();
    const matchesTerm =
      !term ||
      p.client?.name?.toLowerCase().includes(term) ||
      p.client?.clientId?.toLowerCase().includes(term) ||
      p.invoiceNumber?.toLowerCase().includes(term) ||
      p.clientPackage?.name?.toLowerCase().includes(term) ||
      p.paymentMethod?.toLowerCase().includes(term);

    const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
    const matchesMethod = methodFilter === 'ALL' || p.paymentMethod === methodFilter;
    return matchesTerm && matchesStatus && matchesMethod;
  });

  // Client packages for the currently selected client inside the Record Payment modal
  const selectedClientRecord = allClients.find((c) => c.id === form.clientId);
  const clientModalPackages = selectedClientRecord?.packages || [];
  const activeModalPackage =
    selectedPackageForPayment && selectedPackageForPayment.id === form.clientPackageId
      ? selectedPackageForPayment
      : clientModalPackages.find((p: any) => p.id === form.clientPackageId) || null;

  const modalTotalPrice = activeModalPackage
    ? activeModalPackage.packageAmount || getDefaultPackagePrice(activeModalPackage.serviceType)
    : 0;
  const modalAlreadyPaid = activeModalPackage ? activeModalPackage.amountPaid ?? activeModalPackage.pricePaid ?? 0 : 0;
  const modalCurrentBalance = activeModalPackage
    ? activeModalPackage.balanceRemaining ?? Math.max(0, modalTotalPrice - modalAlreadyPaid)
    : 0;
  const enteredNum = Number(form.amount) || 0;
  const modalNewBalance = activeModalPackage
    ? form.isRefund
      ? modalCurrentBalance + enteredNum
      : Math.max(0, modalCurrentBalance - enteredNum)
    : 0;
  const modalNewPaidTotal = activeModalPackage
    ? form.isRefund
      ? Math.max(0, modalAlreadyPaid - enteredNum)
      : modalAlreadyPaid + enteredNum
    : 0;
  const modalProjectedStatus = form.isRefund
    ? 'REFUNDED'
    : modalNewBalance <= 0
    ? 'PAID'
    : modalNewPaidTotal > 0
    ? 'PARTIAL'
    : 'PENDING';

  const handleOpenPaymentForClient = (pkg: any) => {
    setSelectedPackageForPayment(pkg);
    const due = pkg.balanceRemaining !== undefined && pkg.balanceRemaining > 0 ? pkg.balanceRemaining : '';
    setForm({
      clientId: pkg.clientId,
      clientPackageId: pkg.id,
      amount: String(due),
      paymentMethod: 'UPI',
      notes: `Installment payment (GST Inclusive) for ${pkg.name} (${pkg.client?.name})`,
      isRefund: false,
    });
    setShowRecordModal(true);
  };

  const handleOpenNewPaymentModal = () => {
    const firstClient = allClients.find((c) => c.packages && c.packages.length > 0) || allClients[0];
    const firstPkg = firstClient?.packages?.[0] || null;
    setSelectedPackageForPayment(firstPkg);
    setForm({
      clientId: firstClient?.id || '',
      clientPackageId: firstPkg?.id || '',
      amount: firstPkg && firstPkg.balanceRemaining > 0 ? String(firstPkg.balanceRemaining) : '',
      paymentMethod: 'UPI',
      notes: firstPkg ? `Payment (GST Inclusive) for ${firstPkg.name}` : '',
      isRefund: false,
    });
    setShowRecordModal(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.clientId || !form.clientPackageId || form.amount === '') {
      showToast('error', 'Please select a client, linked package, and payment amount.');
      return;
    }

    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
        }),
      });

      if (res.ok) {
        const saved = await res.json();
        setShowRecordModal(false);
        setSelectedPackageForPayment(null);
        loadData();
        setReceiptModalPayment(saved);
        showToast('success', `Invoice ${saved.invoiceNumber} generated successfully!`);
      } else {
        const err = await res.json();
        showToast('error', err.error || 'Failed to record payment');
      }
    } catch {
      showToast('error', 'Error recording payment');
    }
  };

  const handleSendReminder = async (cp: any) => {
    const expStr = formatDate(cp.expiryDate);
    const msg =
      cp.expiryStatus === 'EXPIRED'
        ? `Dear ${cp.client?.name}, your AUREX ${cp.name} expired on ${expStr}. Please renew to continue your sessions.`
        : `Dear ${cp.client?.name}, your AUREX ${cp.name} expires on ${expStr} (${cp.sessionsRemaining} sessions left). Renew now to keep your slot.`;

    try {
      const res = await fetch('/api/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: cp.clientId,
          clientPackageId: cp.id,
          channel: 'WHATSAPP',
          type: 'RENEWAL_REMINDER',
          message: msg,
        }),
      });
      if (res.ok) {
        showToast('success', `Renewal reminder logged for ${cp.client?.name}`);
      } else {
        showToast('error', 'Failed to log renewal reminder');
      }
    } catch {
      showToast('error', 'Error sending reminder');
    }
  };

  const downloadGSTInvoiceHTML = (payment: any) => {
    const paid = Number(payment.amountPaid ?? payment.amount ?? 0);
    const pkgTotal = Number(payment.packageAmount || payment.clientPackage?.packageAmount || paid);
    const balance = Number(payment.balanceRemaining ?? 0);
    // Informational GST breakup inside the GST-inclusive amount (18% GST included, never added on top)
    const taxableBase = Math.round((paid / 1.18) * 100) / 100;
    const gstTotal = Math.round((paid - taxableBase) * 100) / 100;
    const halfGst = Math.round((gstTotal / 2) * 100) / 100;
    const statusInfo = getStatusBadge(payment.status);

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>AUREX GST Invoice - ${payment.invoiceNumber}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 32px; background: #f8fafc; }
  .card { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 32px; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }
  .title { font-size: 22px; font-weight: 800; color: #0f172a; margin: 0; }
  .sub { font-size: 12px; color: #64748b; margin-top: 4px; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
  table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 13px; }
  th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; color: #475569; }
  .right { text-align: right; }
  .totals { margin-top: 16px; border-top: 2px solid #e2e8f0; padding-top: 12px; font-size: 13px; }
  .row { display: flex; justify-content: space-between; padding: 4px 0; }
  .grand { font-size: 16px; font-weight: 800; color: #047857; border-top: 1px solid #cbd5e1; margin-top: 8px; padding-top: 8px; }
  .note { margin-top: 20px; padding: 12px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 12px; color: #166534; }
</style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <h1 class="title">AUREX Clinical Exercise &amp; Medical Fitness</h1>
        <div class="sub">GST-Inclusive Clinical Tax Invoice • Official Payment Receipt</div>
      </div>
      <div style="text-align:right">
        <div style="font-family:monospace;font-weight:800;font-size:15px;">${payment.invoiceNumber}</div>
        <div class="sub">Date: ${formatDate(payment.paymentDate)}</div>
        <div style="margin-top:6px;"><span class="badge">${statusInfo.label.toUpperCase()}</span></div>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:18px;">
      <div>
        <strong>Billed To:</strong><br/>
        ${payment.client?.name || 'Valued Client'} (${payment.client?.clientId || ''})<br/>
        Phone: ${payment.client?.phone || '—'}<br/>
        ${payment.client?.email ? `Email: ${payment.client.email}` : ''}
      </div>
      <div style="text-align:right;">
        <strong>Payment Method:</strong> ${getPaymentMethodLabel(payment.paymentMethod)}<br/>
        <strong>Category:</strong> ${getServiceDisplayName(payment.clientPackage?.serviceType)}<br/>
        <strong>Validity Expiry:</strong> ${payment.clientPackage?.expiryDate ? formatDate(payment.clientPackage.expiryDate) : '—'}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Package / Service Description</th>
          <th>Sessions</th>
          <th class="right">Package Price (GST Incl.)</th>
          <th class="right">Paid This Receipt</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>${payment.clientPackage?.name || 'Clinical Package'}</strong><br/><span style="font-size:11px;color:#64748b;">${payment.notes || ''}</span></td>
          <td>${payment.clientPackage?.serviceType === 'ANNUAL_MEMBERSHIP' && payment.clientPackage?.totalSessions === 0 ? 'Annual (12 Months)' : `${payment.clientPackage?.sessionsRemaining ?? 0} / ${payment.clientPackage?.totalSessions ?? 0} Left`}</td>
          <td class="right">${formatCurrency(pkgTotal)}</td>
          <td class="right"><strong>${formatCurrency(paid)}</strong></td>
        </tr>
      </tbody>
    </table>

    <div class="totals">
      <div class="row"><span>Taxable Value (Base Portion):</span><span>${formatCurrency(taxableBase)}</span></div>
      <div class="row"><span>Included CGST (9%) + SGST (9%):</span><span>${formatCurrency(halfGst)} + ${formatCurrency(halfGst)}</span></div>
      <div class="row grand"><span>Total Paid (GST-Inclusive):</span><span>${formatCurrency(paid)}</span></div>
      <div class="row" style="color:${balance > 0 ? '#dc2626' : '#059669'};font-weight:700;margin-top:6px;">
        <span>Outstanding Balance Remaining:</span><span>${formatCurrency(balance)}</span>
      </div>
    </div>

    <div class="note">
      <strong>GST-Inclusive Notice:</strong> All AUREX package prices are inclusive of applicable GST. No additional GST is charged at checkout.
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payment.invoiceNumber}_AUREX_GST_Invoice.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportPaymentLedgerCSV = () => {
    const headers = [
      'Invoice Number',
      'Date',
      'Client ID',
      'Client Name',
      'Package',
      'Category',
      'Package Price (GST Incl.)',
      'Amount Paid',
      'Balance Remaining',
      'Method',
      'Status',
    ];
    const rows = filteredPayments.map((p) => [
      p.invoiceNumber,
      formatDate(p.paymentDate),
      p.client?.clientId || '',
      p.client?.name || '',
      p.clientPackage?.name || '',
      getServiceDisplayName(p.clientPackage?.serviceType),
      p.packageAmount || 0,
      p.amountPaid ?? p.amount ?? 0,
      p.balanceRemaining ?? 0,
      p.paymentMethod,
      getStatusBadge(p.status).label,
    ]);
    const csv =
      'data:text/csv;charset=utf-8,' +
      [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `AUREX_Payments_Ledger_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const pkgWise = summary?.packageWiseRevenue || [];

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        title="Billing, Payments & Clinical Financial Management"
        subtitle="GST-inclusive package billing, partial & installment tracking, outstanding balances, renewal alerts, and downloadable GST invoices"
      />

      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        {notification && (
          <div
            className={`fixed top-4 right-4 z-50 p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 shadow-xl ${
              notification.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
                : 'bg-red-950/90 border-red-500/50 text-red-200'
            }`}
          >
            {notification.type === 'success' ? '✓' : '✕'} {notification.message}
          </div>
        )}

        {/* Top 4 Executive Financial KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Total Revenue Collected */}
          <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Total Revenue Collected
              </span>
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                {showRevenue ? <DollarSign className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              </div>
            </div>
            <div className="text-2xl font-black text-emerald-600 tracking-tight font-mono">
              {showRevenue ? formatCurrency(summary?.totalRevenueCollected ?? 0) : 'Restricted'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 font-medium">
              {showRevenue
                ? `${payments.length} invoices • All prices GST-Inclusive`
                : 'Revenue totals visible to Owner/Manager'}
            </p>
          </div>

          {/* 2. Monthly Revenue */}
          <div className="bg-white rounded-2xl p-5 border border-blue-200 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">
                Monthly Revenue
              </span>
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                {showRevenue ? <TrendingUp className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              </div>
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight font-mono">
              {showRevenue ? formatCurrency(summary?.monthlyRevenue ?? 0) : 'Restricted'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 font-medium">
              {now.toLocaleString('en-US', { month: 'long', year: 'numeric' })} collections
            </p>
          </div>

          {/* 3. Pending Payments & Outstanding Amount */}
          <div className="bg-white rounded-2xl p-5 border-2 border-rose-200 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-black text-rose-700 uppercase tracking-wider">
                Outstanding Amount
              </span>
              <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertCircle className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-rose-600 tracking-tight font-mono">
              {formatCurrency(summary?.outstandingAmount ?? 0)}
            </div>
            <p className="text-[11px] text-slate-600 mt-1 font-semibold">
              {summary?.pendingPaymentsCount ?? duePaymentPackages.length} Pending Payments (
              {summary?.partiallyPaidCount ?? 0} Partially Paid)
            </p>
          </div>

          {/* 4. Renewal Due Clients */}
          <button
            type="button"
            onClick={() => setActiveTab('EXPIRING')}
            className="bg-white rounded-2xl p-5 border border-amber-200 shadow-sm text-left hover:border-amber-400 transition"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
                Renewal Due Clients
              </span>
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                <RefreshCw className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {renewalDueList.length} <span className="text-xs font-semibold text-slate-500">Clients</span>
            </div>
            <p className="text-[11px] text-amber-700 mt-1 font-semibold flex items-center gap-1">
              <span>Expiring ≤ 15d or ≤ 2 sessions</span>
              <ArrowRight className="w-3 h-3" />
            </p>
          </button>
        </div>

        {/* Package-Wise Revenue Cards (All 5 Commercial Categories) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Package-wise Revenue &amp; Receivables (All 5 Categories)
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="w-3 h-3" /> GST-Inclusive Pricing
              </span>
            </div>
            <span className="text-[11px] text-slate-400">Click any category card to filter roster</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {pkgWise.map((item: any) => {
              const isSelected = activeTab === item.category;
              const icon =
                item.category === 'ANNUAL_MEMBERSHIP' ? (
                  <Crown className="w-4 h-4 text-emerald-600" />
                ) : item.category === 'SEMI_PRIVATE' ? (
                  <Layers className="w-4 h-4 text-purple-600" />
                ) : item.category === 'PREMIUM' ? (
                  <Sparkles className="w-4 h-4 text-amber-600" />
                ) : item.category === 'SENIOR_CITIZENS' ? (
                  <HeartHandshake className="w-4 h-4 text-blue-600" />
                ) : (
                  <Users className="w-4 h-4 text-pink-600" />
                );

              return (
                <button
                  key={item.category}
                  type="button"
                  onClick={() => setActiveTab(item.category as PaymentTab)}
                  className={`p-3.5 rounded-xl border text-left transition ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-md'
                      : 'border-slate-200 bg-slate-50/60 hover:bg-white hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-[10px] font-black uppercase tracking-wider ${isSelected ? 'text-emerald-300' : 'text-slate-500'}`}>
                      {item.shortLabel}
                    </span>
                    {icon}
                  </div>
                  <div className={`text-xs font-extrabold ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                    {item.priceDisplay}
                  </div>
                  <div className={`text-sm font-black font-mono mt-1 ${isSelected ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    {showRevenue ? formatCurrency(item.collected ?? 0) : `${item.clientCount} Enrolled`}
                  </div>
                  <div className={`flex items-center justify-between text-[10px] mt-1 ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                    <span>{item.clientCount} Clients</span>
                    {item.outstanding > 0 && (
                      <span className={isSelected ? 'text-rose-300 font-bold' : 'text-rose-600 font-bold'}>
                        Due: {formatCurrency(item.outstanding)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Expiry & Renewal Alert Banner */}
        {renewalDueList.length > 0 && activeTab !== 'EXPIRING' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <span className="font-extrabold text-amber-950">
                  {renewalDueList.length} Package Expiry / Renewal Alert(s):
                </span>{' '}
                <span className="text-amber-800">
                  {renewalDueList
                    .slice(0, 3)
                    .map((r) => `${r.client?.name} (${r.diffDays < 0 ? 'Expired' : `${r.diffDays}d left`})`)
                    .join(' • ')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('EXPIRING')}
              className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition shrink-0"
            >
              Review Renewals &amp; Send Reminders
            </button>
          </div>
        )}

        {/* Action Bar: Tabs, Filters, Search & Actions */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            <button
              onClick={() => setActiveTab('DUE_PAYMENTS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'DUE_PAYMENTS'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-rose-700 hover:bg-rose-50'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              Pending / Due ({duePaymentPackages.length})
            </button>

            <button
              onClick={() => setActiveTab('EXPIRING')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'EXPIRING'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-amber-700 hover:bg-amber-50'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Renewal Due ({renewalDueList.length})
            </button>

            <button
              onClick={() => setActiveTab('ANNUAL_MEMBERSHIP')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'ANNUAL_MEMBERSHIP' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-emerald-700'
              }`}
            >
              Annual (₹17.5k)
            </button>

            <button
              onClick={() => setActiveTab('SEMI_PRIVATE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'SEMI_PRIVATE' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-600 hover:text-purple-700'
              }`}
            >
              Semi-Private (₹8k/12k)
            </button>

            <button
              onClick={() => setActiveTab('PREMIUM')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'PREMIUM' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:text-amber-700'
              }`}
            >
              One-on-One (₹12k/18k)
            </button>

            <button
              onClick={() => setActiveTab('SENIOR_CITIZENS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'SENIOR_CITIZENS' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-blue-700'
              }`}
            >
              Seniors (₹6k)
            </button>

            <button
              onClick={() => setActiveTab('WOMENS_GROUP')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'WOMENS_GROUP' ? 'bg-pink-600 text-white shadow-sm' : 'text-slate-600 hover:text-pink-700'
              }`}
            >
              Women&apos;s (₹7.5k)
            </button>

            <button
              onClick={() => setActiveTab('PAID')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'PAID' ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 hover:text-emerald-700'
              }`}
            >
              Paid ({activePaidPackages.length})
            </button>

            <button
              onClick={() => setActiveTab('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'ALL' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Payment History ({payments.length})
            </button>
          </div>

          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search client, ID, invoice, package..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="PAID">Paid</option>
                <option value="PARTIAL">Partially Paid</option>
                <option value="PENDING">Pending</option>
              </select>

              {activeTab === 'ALL' && (
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value as any)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="ALL">All Methods</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CASH">Cash</option>
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportPaymentLedgerCSV}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                Export Ledger CSV
              </button>

              <button
                type="button"
                onClick={handleOpenNewPaymentModal}
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-sm transition whitespace-nowrap"
              >
                <PlusCircle className="w-4 h-4" />
                + Record Payment
              </button>
            </div>
          </div>
        </div>

        {/* Main Table Area */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
            <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-xs font-bold uppercase tracking-wider">Loading Billing &amp; Payments Data...</p>
          </div>
        ) : activeTab === 'EXPIRING' ? (
          /* RENEWAL DUE & PACKAGE EXPIRY TRACKER */
          <div className="bg-white rounded-2xl border border-amber-200/80 overflow-hidden shadow-sm">
            <div className="px-6 py-4 bg-amber-50/50 border-b border-amber-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  Renewal Due Clients &amp; Package Expiry Notifications
                </h3>
                <p className="text-xs text-amber-800">
                  Track expiring/expired memberships, low sessions, and dispatch renewal reminders
                </p>
              </div>
              <Link
                href="/dashboard/packages"
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
              >
                Open Package Roster
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Linked Package</th>
                    <th className="py-3 px-4 text-center">Session Tracking</th>
                    <th className="py-3 px-4">Expiry Date</th>
                    <th className="py-3 px-4 text-center">Alert Status</th>
                    <th className="py-3 px-4 text-right">Due Balance</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expiringPackages.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        No packages recorded yet.
                      </td>
                    </tr>
                  ) : (
                    expiringPackages.map((cp) => (
                      <tr
                        key={cp.id}
                        className={`hover:bg-slate-50 transition ${
                          cp.expiryStatus === 'EXPIRED'
                            ? 'bg-red-50/40'
                            : cp.expiryStatus === 'CRITICAL'
                            ? 'bg-amber-50/30'
                            : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <Link
                            href={`/dashboard/clients/${cp.clientId}`}
                            className="font-extrabold text-slate-900 hover:text-emerald-600 transition block"
                          >
                            {cp.client?.name}
                          </Link>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {cp.client?.clientId} • {cp.client?.phone}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold mb-0.5 ${getCategoryBadgeCls(cp.serviceType)}`}>
                            {getServiceDisplayName(cp.serviceType)}
                          </span>
                          <div className="font-semibold text-slate-800">{cp.name}</div>
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-700">
                          {cp.serviceType === 'ANNUAL_MEMBERSHIP' && cp.totalSessions === 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-50 text-emerald-700">
                              Annual ({cp.sessionsUsed} visits)
                            </span>
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                                cp.sessionsRemaining <= 2 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {cp.sessionsRemaining} / {cp.totalSessions} Left
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-700">{formatDate(cp.expiryDate)}</td>
                        <td className="py-3.5 px-4 text-center">
                          {cp.expiryStatus === 'EXPIRED' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 font-black text-[10px] border border-red-200">
                              <AlertTriangle className="w-3 h-3 text-red-600" />
                              EXPIRED ({Math.abs(cp.diffDays)}d ago)
                            </span>
                          ) : cp.expiryStatus === 'CRITICAL' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-black text-[10px] border border-amber-200">
                              <Clock className="w-3 h-3 text-amber-600" />
                              {cp.diffDays <= 5 ? `Expires in ${cp.diffDays}d` : `${cp.sessionsRemaining} sessions left`}
                            </span>
                          ) : cp.expiryStatus === 'EXPIRING_SOON' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px]">
                              {cp.diffDays}d left
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold text-[10px]">
                              Active ({cp.diffDays}d left)
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold">
                          {cp.balanceRemaining > 0 ? (
                            <span className="text-rose-600 font-black">{formatCurrency(cp.balanceRemaining)}</span>
                          ) : (
                            <span className="text-emerald-600 text-[11px]">Paid</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSendReminder(cp)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] transition flex items-center gap-1"
                              title="Log Renewal Reminder"
                            >
                              <Bell className="w-3 h-3" />
                              Remind
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPaymentForClient(cp)}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] transition"
                            >
                              {cp.balanceRemaining > 0 ? 'Collect Due' : 'Pay / Add'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'ALL' ? (
          /* COMPLETE PAYMENT HISTORY & GST INVOICES */
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Complete Payment History &amp; GST Invoices
                </h3>
                <p className="text-xs text-slate-400">
                  Every installment and receipt linked to client &amp; enrolled package (GST-Inclusive)
                </p>
              </div>
              <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                {filteredPayments.length} Receipts
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4">Invoice No</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Linked Package</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount Paid</th>
                    <th className="py-3 px-4 text-right">Balance Left</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">GST Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        No transactions found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p) => {
                      const badge = getStatusBadge(p.status);
                      return (
                        <tr key={p.id} className="hover:bg-slate-50 transition">
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                            {p.invoiceNumber}
                          </td>
                          <td className="py-3.5 px-4">
                            <Link
                              href={`/dashboard/clients/${p.clientId}`}
                              className="font-bold text-slate-800 hover:text-emerald-600 block"
                            >
                              {p.client?.name || 'Client'}
                            </Link>
                            <span className="text-[10px] font-mono text-slate-400">{p.client?.clientId}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-semibold text-slate-800 block">
                              {p.clientPackage?.name || 'Package'}
                            </span>
                            {p.clientPackage?.serviceType && (
                              <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${getCategoryBadgeCls(p.clientPackage.serviceType)}`}>
                                {getServiceDisplayName(p.clientPackage.serviceType)}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{formatDate(p.paymentDate)}</td>
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                              {getPaymentMethodLabel(p.paymentMethod)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-black text-emerald-600 text-sm">
                            {formatCurrency(p.amountPaid ?? p.amount)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-slate-600">
                            {formatCurrency(p.balanceRemaining || 0)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => setReceiptModalPayment(p)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition"
                                title="View & Print GST Invoice"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadGSTInvoiceHTML(p)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition"
                                title="Download GST Invoice"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* PACKAGE-LINKED BILLING & INSTALLMENTS ROSTER */
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {activeTab === 'DUE_PAYMENTS'
                    ? 'Pending & Partially Paid Client Accounts'
                    : activeTab === 'PAID'
                    ? 'Fully Paid Client Accounts'
                    : `${getServiceDisplayName(activeTab)} — Billing & Sessions Roster`}
                </h3>
                <p className="text-xs text-slate-400">
                  Linked client enrollment, sessions tracked, GST-inclusive pricing, installments &amp; due balances
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
                {getDisplayClientPackages().length} Accounts
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Linked Package</th>
                    <th className="py-3 px-4 text-center">Sessions &amp; Expiry</th>
                    <th className="py-3 px-4 text-right">Total (GST Incl.)</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Outstanding</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {getDisplayClientPackages().length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                        <p className="font-bold text-slate-800">No matching billing records</p>
                      </td>
                    </tr>
                  ) : (
                    getDisplayClientPackages().map((cp) => {
                      const pkgStatus = getPackagePaymentStatus(cp);
                      const statusBadge = getStatusBadge(pkgStatus);
                      const totalAmt = cp.packageAmount || getDefaultPackagePrice(cp.serviceType);
                      const paidAmt = cp.amountPaid ?? cp.pricePaid ?? 0;
                      const balAmt = cp.balanceRemaining ?? 0;
                      const installmentsCount = cp.payments?.length || 0;

                      return (
                        <tr key={cp.id} className="hover:bg-slate-50 transition">
                          <td className="py-3.5 px-4">
                            <Link
                              href={`/dashboard/clients/${cp.clientId}`}
                              className="font-extrabold text-slate-900 hover:text-emerald-600 transition block"
                            >
                              {cp.client?.name}
                            </Link>
                            <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                              {cp.client?.clientId} • <Phone className="w-2.5 h-2.5" /> {cp.client?.phone}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${getCategoryBadgeCls(cp.serviceType)}`}>
                              {getServiceDisplayName(cp.serviceType)}
                            </span>
                            <div className="font-semibold text-slate-800 mt-0.5">{cp.name}</div>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <div className="font-bold text-slate-700">
                              {cp.serviceType === 'ANNUAL_MEMBERSHIP' && cp.totalSessions === 0
                                ? `Annual (${cp.sessionsUsed || 0} visits)`
                                : `${cp.sessionsRemaining} / ${cp.totalSessions} Left`}
                            </div>
                            <div className="text-[10px] text-slate-400">Exp: {formatDate(cp.expiryDate)}</div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-slate-700">
                            {formatCurrency(totalAmt)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-emerald-600">
                            {formatCurrency(paidAmt)}
                            <button
                              type="button"
                              onClick={() => setHistoryPackage(cp)}
                              className="block ml-auto text-[10px] text-blue-600 hover:underline font-semibold mt-0.5"
                            >
                              {installmentsCount} installment{installmentsCount === 1 ? '' : 's'}
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-right font-black">
                            {balAmt > 0 ? (
                              <span className="text-rose-600">{formatCurrency(balAmt)}</span>
                            ) : (
                              <span className="text-emerald-600">₹0.00</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge.cls}`}>
                              {statusBadge.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenPaymentForClient(cp)}
                                className={`px-3 py-1.5 rounded-lg text-white font-bold text-xs shadow-sm transition flex items-center gap-1 ${
                                  balAmt > 0
                                    ? 'bg-emerald-600 hover:bg-emerald-500'
                                    : 'bg-slate-800 hover:bg-slate-900'
                                }`}
                              >
                                <span>{balAmt > 0 ? 'Collect Installment' : 'Add Payment'}</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryPackage(cp)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                                title="View Installment History & Invoices"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal: Record / Collect Installment Payment */}
        {showRecordModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 text-sm">
                      {selectedPackageForPayment ? 'Collect Installment / Due Payment' : 'Record Linked Client Payment'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      GST-inclusive pricing • Auto-calculates outstanding balance &amp; GST invoice
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowRecordModal(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleRecordPayment} className="mt-4 space-y-3.5">
                {/* 1. Select Client */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Select Client *
                  </label>
                  <select
                    value={form.clientId}
                    onChange={(e) => {
                      const cId = e.target.value;
                      const clientObj = allClients.find((c) => c.id === cId);
                      const firstPkg = clientObj?.packages?.[0] || null;
                      setSelectedPackageForPayment(firstPkg);
                      setForm({
                        ...form,
                        clientId: cId,
                        clientPackageId: firstPkg?.id || '',
                        amount:
                          firstPkg && firstPkg.balanceRemaining > 0 ? String(firstPkg.balanceRemaining) : '',
                        notes: firstPkg ? `Installment payment (GST Inclusive) for ${firstPkg.name}` : '',
                      });
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none focus:border-emerald-500"
                    required
                  >
                    <option value="">-- Choose Client --</option>
                    {allClients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.clientId}) – {c.phone}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Linked Package Selector */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Linked Enrolled Package *
                  </label>
                  {clientModalPackages.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-2">
                      <span>This client has no enrolled package yet. Enroll them first to link billing.</span>
                      <Link
                        href="/dashboard/packages"
                        className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold shrink-0"
                      >
                        Enroll Now
                      </Link>
                    </div>
                  ) : (
                    <select
                      value={form.clientPackageId}
                      onChange={(e) => {
                        const pkg = clientModalPackages.find((p: any) => p.id === e.target.value) || null;
                        setSelectedPackageForPayment(pkg);
                        setForm({
                          ...form,
                          clientPackageId: e.target.value,
                          amount: pkg && pkg.balanceRemaining > 0 ? String(pkg.balanceRemaining) : '',
                          notes: pkg ? `Installment payment (GST Inclusive) for ${pkg.name}` : '',
                        });
                      }}
                      className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none"
                      required
                    >
                      <option value="">-- Select Linked Package --</option>
                      {clientModalPackages.map((p: any) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — Total {formatCurrency(p.packageAmount)} • Due {formatCurrency(p.balanceRemaining)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Live Balance Calculation Box */}
                {activeModalPackage && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Package Price (GST Inclusive — No extra GST):</span>
                      <span className="font-bold text-slate-900 font-mono">{formatCurrency(modalTotalPrice)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Previously Paid:</span>
                      <span className="font-bold text-emerald-700 font-mono">{formatCurrency(modalAlreadyPaid)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Current Outstanding Balance:</span>
                      <span className="font-black text-rose-600 font-mono">{formatCurrency(modalCurrentBalance)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-200">
                      <span className="font-bold text-slate-700">New Balance After Payment:</span>
                      <span className="font-black text-slate-900 font-mono">
                        {formatCurrency(modalNewBalance)}{' '}
                        <span className={`ml-1 px-2 py-0.5 rounded-full text-[10px] ${getStatusBadge(modalProjectedStatus).cls}`}>
                          {getStatusBadge(modalProjectedStatus).label}
                        </span>
                      </span>
                    </div>
                  </div>
                )}

                {/* 3. Amount + Quick Split Buttons */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Installment Amount (₹ GST Incl.) *
                    </label>
                    {activeModalPackage && modalCurrentBalance > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, amount: String(Math.round(modalCurrentBalance / 2)) })}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 hover:bg-amber-200"
                        >
                          50% Partial
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, amount: String(modalCurrentBalance) })}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                        >
                          Full Due ({formatCurrency(modalCurrentBalance)})
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">₹</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="e.g. 8000"
                      value={form.amount}
                      onChange={(e) => setForm({ ...form, amount: e.target.value })}
                      className="w-full pl-7 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-extrabold text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                </div>

                {/* 4. Payment Method & Refund toggle */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Payment Method
                    </label>
                    <select
                      value={form.paymentMethod}
                      onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                    >
                      <option value="UPI">UPI (GPay / PhonePe)</option>
                      <option value="CARD">Card (Credit / Debit)</option>
                      <option value="BANK_TRANSFER">Bank Transfer (NEFT / IMPS)</option>
                      <option value="CASH">Cash</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.isRefund}
                        onChange={(e) => setForm({ ...form, isRefund: e.target.checked })}
                        className="rounded border-slate-300 text-rose-600"
                      />
                      Record as Refund
                    </label>
                  </div>
                </div>

                {/* 5. Notes */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Reference / Installment Note
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Installment 1 via UPI Ref..."
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRecordModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!form.clientPackageId}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow-md transition"
                  >
                    Save &amp; Generate GST Invoice
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Package Installment History */}
        {historyPackage && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <History className="w-4 h-4 text-blue-600" />
                    Installment History — {historyPackage.client?.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {historyPackage.name} • Total: {formatCurrency(historyPackage.packageAmount)} (GST Incl.) • Due:{' '}
                    <strong className="text-rose-600">{formatCurrency(historyPackage.balanceRemaining)}</strong>
                  </p>
                </div>
                <button onClick={() => setHistoryPackage(null)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {!historyPackage.payments || historyPackage.payments.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No installment receipts logged for this package yet.
                  </p>
                ) : (
                  historyPackage.payments.map((pay: any) => {
                    const badge = getStatusBadge(pay.status);
                    return (
                      <div
                        key={pay.id}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">{pay.invoiceNumber}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
                              {getPaymentMethodLabel(pay.paymentMethod)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {formatDate(pay.paymentDate)} • {pay.notes || 'Installment receipt'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <div className="font-black text-emerald-600 font-mono">
                              {formatCurrency(pay.amountPaid ?? pay.amount)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Bal: {formatCurrency(pay.balanceRemaining || 0)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setReceiptModalPayment({
                                ...pay,
                                client: historyPackage.client,
                                clientPackage: historyPackage,
                              });
                            }}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 text-slate-600 hover:text-emerald-600"
                            title="View / Download GST Invoice"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => {
                    const target = historyPackage;
                    setHistoryPackage(null);
                    handleOpenPaymentForClient(target);
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  + Add Installment Payment
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryPackage(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Printable & Downloadable GST Invoice */}
        {receiptModalPayment && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
              <div className="text-center pb-4 border-b border-slate-100">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-2 font-black text-lg">
                  ✓
                </div>
                <h3 className="text-lg font-black text-slate-900">AUREX GST Tax Invoice</h3>
                <p className="text-xs text-slate-500">
                  AUREX Medical Fitness &amp; Clinical Rehab • All Prices GST-Inclusive
                </p>
              </div>

              {(() => {
                const paid = Number(receiptModalPayment.amountPaid ?? receiptModalPayment.amount ?? 0);
                const taxable = Math.round((paid / 1.18) * 100) / 100;
                const gst = Math.round((paid - taxable) * 100) / 100;
                const badge = getStatusBadge(receiptModalPayment.status);

                return (
                  <div className="my-4 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-400">Invoice Number:</span>
                      <span className="font-mono font-bold text-slate-900">{receiptModalPayment.invoiceNumber}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-400">Client:</span>
                      <span className="font-bold text-slate-900">
                        {receiptModalPayment.client?.name || 'Client'} ({receiptModalPayment.client?.clientId || ''})
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-400">Linked Package:</span>
                      <span className="font-semibold text-slate-800 text-right">
                        {receiptModalPayment.clientPackage?.name || 'Clinical Package'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-400">Taxable Base (Incl. in price):</span>
                      <span className="font-mono text-slate-600">{formatCurrency(taxable)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-400">Included GST (18% CGST+SGST):</span>
                      <span className="font-mono text-slate-600">{formatCurrency(gst)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-600 font-bold">Total Paid (GST-Inclusive):</span>
                      <span className="font-extrabold text-emerald-600 text-sm">{formatCurrency(paid)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-400">Payment Method &amp; Status:</span>
                      <span className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-700">
                          {getPaymentMethodLabel(receiptModalPayment.paymentMethod)}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-400">Payment Date:</span>
                      <span className="font-medium text-slate-700">
                        {formatDate(receiptModalPayment.paymentDate)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400">Remaining Balance:</span>
                      <span className="font-bold text-rose-600">
                        {formatCurrency(receiptModalPayment.balanceRemaining || 0)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => downloadGSTInvoiceHTML(receiptModalPayment)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download GST Invoice
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptModalPayment(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
