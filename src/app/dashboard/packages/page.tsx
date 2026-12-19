'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  PlusCircle,
  Activity,
  Clock,
  X,
  Layers,
  Calendar,
  UserPlus,
  Search,
  ArrowUpDown,
  Crown,
  Sparkles,
  Users,
  HeartHandshake,
  RefreshCw,
  Edit3,
  ShieldCheck,
} from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { formatCurrency, formatDate } from '@/lib/utils';
import { canManageMasterPackages } from '@/lib/rbac';
import {
  PackageCategoryKey,
  getCategoryMeta,
  getPackageSessionLabel,
  getPackageValidityLabel,
  getServiceDisplayName,
} from '@/lib/packages';

type FilterCategory = 'ALL' | PackageCategoryKey;

export default function PackagesPage() {
  const { data: session } = useSession();
  const userRole = (session?.user as any)?.role || 'RECEPTIONIST';
  const canEdit = canManageMasterPackages(userRole);

  const [packages, setPackages] = useState<any[]>([]);
  const [clientPackages, setClientPackages] = useState<any[]>([]);
  const [allClients, setAllClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeCategory, setActiveCategory] = useState<FilterCategory>('ALL');
  const [enrolledSearch, setEnrolledSearch] = useState('');
  const [enrolledSort, setEnrolledSort] = useState<'name' | 'expiry' | 'sessions' | 'payment'>('name');
  const [enrolledSortDir, setEnrolledSortDir] = useState<'asc' | 'desc'>('asc');

  const [showCreatePackageModal, setShowCreatePackageModal] = useState(false);
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [isRenewalMode, setIsRenewalMode] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [packageForm, setPackageForm] = useState({
    name: '',
    serviceType: 'SEMI_PRIVATE' as PackageCategoryKey,
    sessionCount: 12,
    price: 8000,
    validityDays: 60,
  });

  const [assignForm, setAssignForm] = useState({
    clientId: '',
    packageId: '',
    name: 'Semi-Private Training (12 Sessions)',
    serviceType: 'SEMI_PRIVATE' as string,
    totalSessions: 12,
    packageAmount: 8000,
    pricePaid: 8000,
    balanceRemaining: 0,
    validityDays: 60,
    startDate: new Date().toISOString().split('T')[0],
    paymentMethod: 'UPI',
  });

  function showMsg(type: 'success' | 'error', message: string) {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  }

  async function loadData() {
    setLoading(true);
    try {
      const [pkgRes, clientRes] = await Promise.all([
        fetch('/api/packages'),
        fetch('/api/clients'),
      ]);
      const pkgData = await pkgRes.json();
      const clData = await clientRes.json();

      const pkgs = pkgData.packages || (Array.isArray(pkgData) ? pkgData : []);
      const clPkgs = pkgData.clientPackages || [];

      setPackages(pkgs);
      setClientPackages(clPkgs);
      setAllClients(Array.isArray(clData) ? clData : []);
    } catch (err) {
      console.error('Error loading package data:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const countsByCategory: Record<PackageCategoryKey, number> = {
    ANNUAL_MEMBERSHIP: clientPackages.filter((cp) => cp.serviceType === 'ANNUAL_MEMBERSHIP').length,
    SEMI_PRIVATE: clientPackages.filter((cp) => cp.serviceType === 'SEMI_PRIVATE').length,
    PREMIUM: clientPackages.filter((cp) => cp.serviceType === 'PREMIUM').length,
    SENIOR_CITIZENS: clientPackages.filter((cp) => cp.serviceType === 'SENIOR_CITIZENS').length,
    WOMENS_GROUP: clientPackages.filter((cp) => cp.serviceType === 'WOMENS_GROUP').length,
  };

  const filteredMasterPackages =
    activeCategory === 'ALL' ? packages : packages.filter((p) => p.serviceType === activeCategory);

  const enrolledBase =
    activeCategory === 'ALL'
      ? clientPackages
      : clientPackages.filter((cp) => cp.serviceType === activeCategory);

  const enrolledFiltered = enrolledBase.filter((cp) => {
    const q = enrolledSearch.toLowerCase();
    if (!q) return true;
    return (
      cp.client?.name?.toLowerCase().includes(q) ||
      cp.client?.clientId?.toLowerCase().includes(q) ||
      cp.client?.phone?.includes(q) ||
      cp.name?.toLowerCase().includes(q)
    );
  });

  const enrolledSorted = [...enrolledFiltered].sort((a, b) => {
    let va: any = '';
    let vb: any = '';
    if (enrolledSort === 'name') {
      va = a.client?.name || '';
      vb = b.client?.name || '';
    } else if (enrolledSort === 'expiry') {
      va = a.expiryDate || '';
      vb = b.expiryDate || '';
    } else if (enrolledSort === 'sessions') {
      va = a.sessionsRemaining;
      vb = b.sessionsRemaining;
    } else if (enrolledSort === 'payment') {
      va = a.balanceRemaining;
      vb = b.balanceRemaining;
    }
    if (typeof va === 'string') {
      return enrolledSortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
    }
    return enrolledSortDir === 'asc' ? va - vb : vb - va;
  });

  const handleSavePackageTier = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = editingPackageId ? 'PATCH' : 'POST';
    const payload = editingPackageId ? { id: editingPackageId, ...packageForm } : packageForm;
    const res = await fetch('/api/packages', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setShowCreatePackageModal(false);
      setEditingPackageId(null);
      loadData();
      showMsg('success', editingPackageId ? 'Master Package tier updated!' : 'Master Package tier created!');
    } else {
      const err = await res.json();
      showMsg('error', err.error || 'Failed to save tier');
    }
  };

  const applyCatalogSelectionToAssign = (pkg: any) => {
    if (!pkg) return;
    setAssignForm((f) => ({
      ...f,
      packageId: pkg.id,
      name: pkg.name,
      serviceType: pkg.serviceType,
      totalSessions: pkg.sessionCount,
      packageAmount: pkg.price,
      pricePaid: pkg.price,
      balanceRemaining: 0,
      validityDays: pkg.validityDays,
    }));
  };

  const handleAssignPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignForm.clientId) {
      showMsg('error', 'Please select a client.');
      return;
    }
    const res = await fetch('/api/packages/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(assignForm),
    });
    if (res.ok) {
      setShowAssignModal(false);
      setIsRenewalMode(false);
      loadData();
      showMsg('success', isRenewalMode ? 'Package renewed successfully!' : 'Client successfully enrolled in package!');
    } else {
      const err = await res.json();
      showMsg('error', err.error || 'Failed to assign package');
    }
  };

  const openAssignModal = (
    category: FilterCategory,
    clientIdOverride?: string,
    renewal = false,
    preferredPkgId?: string
  ) => {
    const catKey: PackageCategoryKey = category === 'ALL' ? 'SEMI_PRIVATE' : category;
    const matchingPkg =
      (preferredPkgId && packages.find((p) => p.id === preferredPkgId)) ||
      packages.find((p) => p.serviceType === catKey) ||
      packages[0];
    const meta = getCategoryMeta(matchingPkg?.serviceType || catKey);

    setIsRenewalMode(renewal);
    setAssignForm({
      clientId: clientIdOverride || allClients[0]?.id || '',
      packageId: matchingPkg?.id || '',
      name: matchingPkg?.name || meta.label,
      serviceType: matchingPkg?.serviceType || catKey,
      totalSessions: matchingPkg?.sessionCount ?? meta.defaultSessions,
      packageAmount: matchingPkg?.price ?? meta.defaultPrice,
      pricePaid: matchingPkg?.price ?? meta.defaultPrice,
      balanceRemaining: 0,
      validityDays: matchingPkg?.validityDays ?? meta.defaultValidityDays,
      startDate: new Date().toISOString().split('T')[0],
      paymentMethod: 'UPI',
    });
    setShowAssignModal(true);
  };

  const openCreateOrEditTierModal = (pkg?: any) => {
    if (pkg) {
      setEditingPackageId(pkg.id);
      setPackageForm({
        name: pkg.name,
        serviceType: pkg.serviceType as PackageCategoryKey,
        sessionCount: pkg.sessionCount,
        price: pkg.price,
        validityDays: pkg.validityDays,
      });
    } else {
      setEditingPackageId(null);
      const defaultCat: PackageCategoryKey = activeCategory === 'ALL' ? 'SEMI_PRIVATE' : activeCategory;
      const meta = getCategoryMeta(defaultCat);
      setPackageForm({
        name: '',
        serviceType: defaultCat,
        sessionCount: meta.defaultSessions,
        price: meta.defaultPrice,
        validityDays: meta.defaultValidityDays,
      });
    }
    setShowCreatePackageModal(true);
  };

  const toggleSort = (field: typeof enrolledSort) => {
    if (enrolledSort === field) setEnrolledSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setEnrolledSort(field);
      setEnrolledSortDir('asc');
    }
  };

  const calculatedExpiryPreview = (() => {
    const base = assignForm.startDate ? new Date(assignForm.startDate) : new Date();
    const exp = new Date(base.getTime() + (Number(assignForm.validityDays) || 60) * 24 * 60 * 60 * 1000);
    return formatDate(exp);
  })();

  const getCategoryBadgeClass = (serviceType: string) => {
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
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        title="Clinical Packages & Slot Roster"
        subtitle="Master pricing catalog (All prices GST-Inclusive), client enrollment, remaining sessions, expiry tracking & renewals"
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

        {/* Top Category Filter Selector Cards (All + 5 Commercial Categories) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {/* ALL Packages Card */}
          <button
            onClick={() => setActiveCategory('ALL')}
            className={`p-4 rounded-2xl border text-left transition-all shadow-sm ${
              activeCategory === 'ALL'
                ? 'bg-slate-900 text-white border-slate-950 shadow-md scale-[1.01]'
                : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[10px] font-black uppercase tracking-wider ${activeCategory === 'ALL' ? 'text-slate-300' : 'text-slate-500'}`}>
                All Packages
              </span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeCategory === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                <Activity className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black">{clientPackages.length} Enrolled</div>
            <p className={`text-[11px] mt-1 font-medium ${activeCategory === 'ALL' ? 'text-slate-300' : 'text-slate-400'}`}>
              {packages.length} Master Tiers • GST Incl.
            </p>
          </button>

          {/* 1. Annual Membership (₹17,500) */}
          <button
            onClick={() => setActiveCategory('ANNUAL_MEMBERSHIP')}
            className={`p-4 rounded-2xl border text-left transition-all shadow-sm ${
              activeCategory === 'ANNUAL_MEMBERSHIP'
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-md scale-[1.01]'
                : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[10px] font-black uppercase tracking-wider ${activeCategory === 'ANNUAL_MEMBERSHIP' ? 'text-emerald-100' : 'text-emerald-700'}`}>
                Annual Membership
              </span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeCategory === 'ANNUAL_MEMBERSHIP' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
                <Crown className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black">₹17,500</div>
            <p className={`text-[11px] mt-1 font-medium ${activeCategory === 'ANNUAL_MEMBERSHIP' ? 'text-emerald-100' : 'text-slate-500'}`}>
              12 Months • {countsByCategory.ANNUAL_MEMBERSHIP} Clients
            </p>
          </button>

          {/* 2. Semi-Private Training (₹8,000 / ₹12,000) */}
          <button
            onClick={() => setActiveCategory('SEMI_PRIVATE')}
            className={`p-4 rounded-2xl border text-left transition-all shadow-sm ${
              activeCategory === 'SEMI_PRIVATE'
                ? 'bg-purple-600 text-white border-purple-700 shadow-md scale-[1.01]'
                : 'bg-white text-slate-800 border-slate-200 hover:border-purple-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[10px] font-black uppercase tracking-wider ${activeCategory === 'SEMI_PRIVATE' ? 'text-purple-100' : 'text-purple-700'}`}>
                Semi-Private (1:4)
              </span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeCategory === 'SEMI_PRIVATE' ? 'bg-white/20 text-white' : 'bg-purple-100 text-purple-700'}`}>
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black">₹8k / ₹12k</div>
            <p className={`text-[11px] mt-1 font-medium ${activeCategory === 'SEMI_PRIVATE' ? 'text-purple-100' : 'text-slate-500'}`}>
              12 &amp; 20 Sessions • {countsByCategory.SEMI_PRIVATE} Clients
            </p>
          </button>

          {/* 3. One-on-One Personal Training (₹12,000 / ₹18,000) */}
          <button
            onClick={() => setActiveCategory('PREMIUM')}
            className={`p-4 rounded-2xl border text-left transition-all shadow-sm ${
              activeCategory === 'PREMIUM'
                ? 'bg-amber-500 text-white border-amber-600 shadow-md scale-[1.01]'
                : 'bg-white text-slate-800 border-slate-200 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[10px] font-black uppercase tracking-wider ${activeCategory === 'PREMIUM' ? 'text-amber-100' : 'text-amber-700'}`}>
                One-on-One PT
              </span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeCategory === 'PREMIUM' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-700'}`}>
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black">₹12k / ₹18k</div>
            <p className={`text-[11px] mt-1 font-medium ${activeCategory === 'PREMIUM' ? 'text-amber-100' : 'text-slate-500'}`}>
              12 &amp; 20 Sessions • {countsByCategory.PREMIUM} Clients
            </p>
          </button>

          {/* 4. Senior Citizens Group Program (₹6,000) */}
          <button
            onClick={() => setActiveCategory('SENIOR_CITIZENS')}
            className={`p-4 rounded-2xl border text-left transition-all shadow-sm ${
              activeCategory === 'SENIOR_CITIZENS'
                ? 'bg-blue-600 text-white border-blue-700 shadow-md scale-[1.01]'
                : 'bg-white text-slate-800 border-slate-200 hover:border-blue-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[10px] font-black uppercase tracking-wider ${activeCategory === 'SENIOR_CITIZENS' ? 'text-blue-100' : 'text-blue-700'}`}>
                Senior Citizens
              </span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeCategory === 'SENIOR_CITIZENS' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-700'}`}>
                <HeartHandshake className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black">₹6,000</div>
            <p className={`text-[11px] mt-1 font-medium ${activeCategory === 'SENIOR_CITIZENS' ? 'text-blue-100' : 'text-slate-500'}`}>
              2 Sessions/Wk • {countsByCategory.SENIOR_CITIZENS} Clients
            </p>
          </button>

          {/* 5. Women's Group Program (₹7,500) */}
          <button
            onClick={() => setActiveCategory('WOMENS_GROUP')}
            className={`p-4 rounded-2xl border text-left transition-all shadow-sm ${
              activeCategory === 'WOMENS_GROUP'
                ? 'bg-pink-600 text-white border-pink-700 shadow-md scale-[1.01]'
                : 'bg-white text-slate-800 border-slate-200 hover:border-pink-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[10px] font-black uppercase tracking-wider ${activeCategory === 'WOMENS_GROUP' ? 'text-pink-100' : 'text-pink-700'}`}>
                Women&apos;s Group
              </span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeCategory === 'WOMENS_GROUP' ? 'bg-white/20 text-white' : 'bg-pink-100 text-pink-700'}`}>
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black">₹7,500</div>
            <p className={`text-[11px] mt-1 font-medium ${activeCategory === 'WOMENS_GROUP' ? 'text-pink-100' : 'text-slate-500'}`}>
              3 Sessions/Wk • {countsByCategory.WOMENS_GROUP} Clients
            </p>
          </button>
        </div>

        {/* Master Catalog Section */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Master Pricing Catalog ({filteredMasterPackages.length} Tiers)
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <ShieldCheck className="w-3 h-3" /> All Prices GST-Inclusive
                </span>
              </div>
              <p className="text-xs text-slate-400">Approved commercial price book, session allocations, and validity windows</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => openAssignModal(activeCategory)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ Enroll Client</span>
              </button>
              {canEdit && (
                <button
                  onClick={() => openCreateOrEditTierModal()}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition flex items-center gap-1.5"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-slate-500" />
                  <span>+ Create Tier</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMasterPackages.length === 0 ? (
              <div className="col-span-3 py-8 text-center text-slate-400 text-xs font-medium bg-slate-50 rounded-xl border border-dashed border-slate-200">
                No packages defined in this view.
              </div>
            ) : (
              filteredMasterPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-emerald-300 transition shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-1.5">
                      <div>
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold mb-1 ${getCategoryBadgeClass(pkg.serviceType)}`}>
                          {getServiceDisplayName(pkg.serviceType)}
                        </span>
                        <h4 className="font-extrabold text-slate-900 text-xs leading-snug">{pkg.name}</h4>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-mono font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 block">
                          {formatCurrency(pkg.price)}
                        </span>
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">GST Incl.</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-2 font-medium">
                      <span className="flex items-center gap-1">
                        <Activity className="w-3 h-3 text-slate-400" />
                        {getPackageSessionLabel(pkg.serviceType, pkg.sessionCount)}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {getPackageValidityLabel(pkg.serviceType, pkg.validityDays)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      onClick={() => openAssignModal(pkg.serviceType as FilterCategory, undefined, false, pkg.id)}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-sm"
                    >
                      Enroll Client in This Tier
                    </button>
                    {canEdit && (
                      <button
                        onClick={() => openCreateOrEditTierModal(pkg)}
                        title="Edit Package Tier"
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Enrolled Clients Roster Table */}
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Client Package Roster {activeCategory !== 'ALL' && `– ${getServiceDisplayName(activeCategory)}`}
              </h3>
              <p className="text-xs text-slate-400">
                Tracking remaining sessions, membership expiry, payment status &amp; renewals ({enrolledSorted.length} records)
              </p>
            </div>
            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search client, phone, ID..."
                  value={enrolledSearch}
                  onChange={(e) => setEnrolledSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs text-slate-800 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-2 rounded-xl whitespace-nowrap">
                {enrolledBase.length} Total
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 text-[11px]">
                  <th className="py-3 px-4">
                    <button className="flex items-center gap-1 hover:text-slate-800" onClick={() => toggleSort('name')}>
                      Client <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Package Enrolled</th>
                  <th className="py-3 px-4">
                    <button className="flex items-center gap-1 hover:text-slate-800" onClick={() => toggleSort('sessions')}>
                      Remaining Sessions <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button className="flex items-center gap-1 hover:text-slate-800" onClick={() => toggleSort('expiry')}>
                      Membership Expiry <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button className="flex items-center gap-1 hover:text-slate-800 ml-auto" onClick={() => toggleSort('payment')}>
                      Payment Status <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Loading package records...
                    </td>
                  </tr>
                ) : enrolledSorted.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      {enrolledSearch
                        ? `No clients found matching "${enrolledSearch}"`
                        : 'No clients currently enrolled in this tier.'}
                    </td>
                  </tr>
                ) : (
                  enrolledSorted.map((cp) => {
                    const isAnnual = cp.serviceType === 'ANNUAL_MEMBERSHIP' && cp.totalSessions === 0;
                    const pct =
                      cp.totalSessions > 0 ? Math.round((cp.sessionsUsed / cp.totalSessions) * 100) : 0;
                    const isDue = (cp.balanceRemaining || 0) > 0;
                    const expDate = cp.expiryDate ? new Date(cp.expiryDate) : null;
                    const daysLeft = expDate
                      ? Math.ceil((expDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                      : null;
                    const needsRenewal =
                      cp.status === 'COMPLETED' ||
                      cp.status === 'EXPIRED' ||
                      (daysLeft !== null && daysLeft <= 7) ||
                      (!isAnnual && cp.sessionsRemaining <= 2);

                    return (
                      <tr key={cp.id} className="hover:bg-slate-50 transition">
                        <td className="py-3.5 px-4">
                          <Link
                            href={`/dashboard/clients/${cp.client?.id || cp.clientId}`}
                            className="font-extrabold text-slate-900 hover:text-emerald-600 block"
                          >
                            {cp.client?.name}
                          </Link>
                          <span className="text-[10px] font-mono text-slate-400">
                            {cp.client?.clientId} • {cp.client?.phone}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold mr-1.5 ${getCategoryBadgeClass(
                              cp.serviceType
                            )}`}
                          >
                            {getServiceDisplayName(cp.serviceType)}
                          </span>
                          <div className="mt-0.5 text-xs text-slate-800">{cp.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {formatCurrency(cp.packageAmount || cp.pricePaid || 0)} (GST Incl.)
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {isAnnual ? (
                            <div>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Annual Access (12 Mo)
                              </span>
                              <span className="block text-[10px] text-slate-400 mt-0.5">
                                {cp.sessionsUsed || 0} visits logged
                              </span>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-1 w-32">
                                <span>{cp.sessionsRemaining} left</span>
                                <span className="text-slate-400">
                                  {cp.sessionsUsed}/{cp.totalSessions}
                                </span>
                              </div>
                              <div className="w-32 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full"
                                  style={{ width: `${Math.max(0, 100 - pct)}%` }}
                                />
                              </div>
                            </>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 font-medium">
                          <div>{formatDate(cp.expiryDate)}</div>
                          {daysLeft !== null && (
                            <span
                              className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                daysLeft < 0
                                  ? 'bg-rose-100 text-rose-700'
                                  : daysLeft <= 7
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {daysLeft < 0
                                ? `Expired ${Math.abs(daysLeft)}d ago`
                                : daysLeft === 0
                                ? 'Expires Today'
                                : `${daysLeft}d remaining`}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold">
                          {isDue ? (
                            <div>
                              <span className="text-rose-600 font-black block">
                                Due: {formatCurrency(cp.balanceRemaining)}
                              </span>
                              <span className="text-[10px] text-slate-400 font-normal">
                                Paid: {formatCurrency(cp.amountPaid || cp.pricePaid || 0)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-emerald-600 font-semibold">✓ Paid (GST Incl.)</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              cp.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : cp.status === 'EXPIRED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {cp.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/dashboard/slot-booking?category=${cp.serviceType}&client=${cp.client?.id || cp.clientId}`}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition flex items-center gap-1"
                            >
                              <Calendar className="w-3 h-3" />
                              Book
                            </Link>
                            <button
                              type="button"
                              onClick={() =>
                                openAssignModal(
                                  cp.serviceType as FilterCategory,
                                  cp.client?.id || cp.clientId,
                                  true,
                                  cp.packageId || undefined
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 ${
                                needsRenewal
                                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              }`}
                            >
                              <RefreshCw className="w-3 h-3" />
                              Renew
                            </button>
                            {isDue && (
                              <Link
                                href={`/dashboard/payments`}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold transition flex items-center gap-1"
                              >
                                Collect
                              </Link>
                            )}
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

        {/* Modal: Create / Edit Master Package Tier */}
        {showCreatePackageModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-emerald-600" />
                  {editingPackageId ? 'Edit Master Package Tier' : 'Create Master Package Tier'}
                </span>
                <button
                  onClick={() => {
                    setShowCreatePackageModal(false);
                    setEditingPackageId(null);
                  }}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSavePackageTier} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Package Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Semi-Private Training (12 Sessions)"
                    value={packageForm.name}
                    onChange={(e) => setPackageForm({ ...packageForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Category
                    </label>
                    <select
                      value={packageForm.serviceType}
                      onChange={(e) => {
                        const cat = e.target.value as PackageCategoryKey;
                        const meta = getCategoryMeta(cat);
                        setPackageForm({
                          ...packageForm,
                          serviceType: cat,
                          sessionCount: meta.defaultSessions,
                          price: meta.defaultPrice,
                          validityDays: meta.defaultValidityDays,
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                    >
                      <option value="ANNUAL_MEMBERSHIP">Annual Membership</option>
                      <option value="SEMI_PRIVATE">Semi-Private Training</option>
                      <option value="PREMIUM">One-on-One Personal Training</option>
                      <option value="SENIOR_CITIZENS">Senior Citizens Group</option>
                      <option value="WOMENS_GROUP">Women&apos;s Group Program</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Session Count (0 = Annual)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={packageForm.sessionCount}
                      onChange={(e) => setPackageForm({ ...packageForm, sessionCount: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Price (₹ GST Incl.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={packageForm.price}
                      onChange={(e) => setPackageForm({ ...packageForm, price: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-emerald-600 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Validity (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={packageForm.validityDays}
                      onChange={(e) => setPackageForm({ ...packageForm, validityDays: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreatePackageModal(false);
                      setEditingPackageId(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md"
                  >
                    {editingPackageId ? 'Update Package Tier' : 'Save Package Tier'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Enroll / Renew Client Package */}
        {showAssignModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 animate-in fade-in zoom-in-95 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                  {isRenewalMode ? (
                    <RefreshCw className="w-4 h-4 text-amber-500" />
                  ) : (
                    <UserPlus className="w-4 h-4 text-emerald-600" />
                  )}
                  {isRenewalMode ? 'Renew Client Package' : 'Enroll Client in Package'}
                </span>
                <button onClick={() => setShowAssignModal(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAssignPackage} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Select Client *
                  </label>
                  <select
                    value={assignForm.clientId}
                    onChange={(e) => setAssignForm({ ...assignForm, clientId: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                    required
                  >
                    <option value="">-- Select Client --</option>
                    {allClients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.clientId}) – {c.phone}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Select Master Package (Auto-fills Pricing &amp; Validity) *
                  </label>
                  <select
                    value={assignForm.packageId}
                    onChange={(e) => {
                      const selected = packages.find((p) => p.id === e.target.value);
                      if (selected) applyCatalogSelectionToAssign(selected);
                    }}
                    className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none"
                  >
                    <option value="">-- Custom / Select from Catalog --</option>
                    {packages.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.name} — {formatCurrency(pkg.price)} (GST Incl. · {getPackageValidityLabel(pkg.serviceType, pkg.validityDays)})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Auto-Populated Package Summary Card */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">Selected Plan:</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getCategoryBadgeClass(assignForm.serviceType)}`}>
                      {getServiceDisplayName(assignForm.serviceType)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Session Allocation:</span>
                    <span className="font-bold text-slate-900">
                      {getPackageSessionLabel(assignForm.serviceType, assignForm.totalSessions)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Validity &amp; Expiry:</span>
                    <span className="font-bold text-slate-900">
                      {getPackageValidityLabel(assignForm.serviceType, assignForm.validityDays)} (Exp: {calculatedExpiryPreview})
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                    <span className="font-bold text-slate-700">Total Package Price (GST Inclusive):</span>
                    <span className="font-mono font-black text-emerald-700 text-sm">
                      {formatCurrency(assignForm.packageAmount)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={assignForm.startDate}
                      onChange={(e) => setAssignForm({ ...assignForm, startDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Sessions
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={assignForm.totalSessions}
                      onChange={(e) => setAssignForm({ ...assignForm, totalSessions: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Validity (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={assignForm.validityDays}
                      onChange={(e) => setAssignForm({ ...assignForm, validityDays: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Package Price (₹)
                    </label>
                    <input
                      type="number"
                      value={assignForm.packageAmount}
                      onChange={(e) => {
                        const pkgAmt = Number(e.target.value);
                        setAssignForm({
                          ...assignForm,
                          packageAmount: pkgAmt,
                          balanceRemaining: Math.max(0, pkgAmt - assignForm.pricePaid),
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Amount Paid (₹)
                    </label>
                    <input
                      type="number"
                      value={assignForm.pricePaid}
                      onChange={(e) => {
                        const paid = Number(e.target.value);
                        setAssignForm({
                          ...assignForm,
                          pricePaid: paid,
                          balanceRemaining: Math.max(0, assignForm.packageAmount - paid),
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-emerald-600 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Due Balance (₹)
                    </label>
                    <input
                      type="number"
                      value={assignForm.balanceRemaining}
                      onChange={(e) => setAssignForm({ ...assignForm, balanceRemaining: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-rose-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Method
                  </label>
                  <select
                    value={assignForm.paymentMethod}
                    onChange={(e) => setAssignForm({ ...assignForm, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none"
                  >
                    <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                    <option value="CARD">Credit / Debit Card</option>
                    <option value="BANK_TRANSFER">Bank Transfer / NEFT / IMPS</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAssignModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md"
                  >
                    {isRenewalMode ? 'Confirm Renewal' : 'Confirm Enrollment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
