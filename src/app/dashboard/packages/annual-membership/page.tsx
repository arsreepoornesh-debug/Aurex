'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Crown, PlusCircle, X } from 'lucide-react';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Header } from '@/components/layout/Header';

export default function AnnualMembershipPage() {
  const [packages, setPackages] = useState<any[]>([]);
  const [clientPackages, setClientPackages] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    name: 'Annual Membership (12 Months)',
    serviceType: 'ANNUAL_MEMBERSHIP',
    sessionCount: 0,
    price: 17500,
    validityDays: 365,
  });

  async function loadPackages() {
    try {
      const res = await fetch('/api/packages');
      const data = await res.json();
      const allPkgs = data.packages || (Array.isArray(data) ? data : []);
      const allClientPkgs = data.clientPackages || [];
      setPackages(allPkgs.filter((p: any) => p.serviceType === 'ANNUAL_MEMBERSHIP'));
      setClientPackages(allClientPkgs.filter((cp: any) => cp.serviceType === 'ANNUAL_MEMBERSHIP'));
    } catch (err) {
      console.error(err);
    }
  }

  useEffect(() => {
    loadPackages();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setShowAddModal(false);
        loadPackages();
      } else {
        alert('Failed to create package');
      }
    } catch {
      alert('Error creating package');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        title="Annual Membership"
        subtitle="Master price book and active members for Annual Membership (₹17,500 • 12 Months Validity • GST Inclusive)"
      />

      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Crown className="w-5 h-5 text-emerald-600" />
              Master Catalog – Annual Membership (₹17,500 GST Incl.)
            </h2>
            <p className="text-xs text-slate-500">12-month comprehensive clinical exercise membership</p>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Add Membership Tier</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {packages.length === 0 ? (
            <div className="col-span-3 py-8 text-center text-slate-400 text-xs font-medium bg-white rounded-2xl border border-dashed border-slate-200">
              No annual membership tiers defined. Click + Add Membership Tier to create one.
            </div>
          ) : (
            packages.map((pkg) => (
              <div key={pkg.id} className="p-5 rounded-2xl border border-emerald-200 bg-white shadow-sm hover:shadow-md transition">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-extrabold text-slate-900 text-sm">{pkg.name}</h4>
                  <span className="text-xs font-mono font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                    {formatCurrency(pkg.price)}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 mt-3 font-medium">
                  <span>12 Months ({pkg.validityDays} Days)</span>
                  <span>•</span>
                  <span className="text-emerald-600 font-bold">GST Inclusive</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm">
          <div className="px-6 py-4 bg-emerald-50/40 border-b border-emerald-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-emerald-950">Active Annual Members</h3>
              <p className="text-xs text-emerald-700">Track 12-month membership validity and payment status</p>
            </div>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full">
              {clientPackages.length} Members
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Membership</th>
                  <th className="py-3 px-4 text-center">Visits Logged</th>
                  <th className="py-3 px-4 text-right">Amount (GST Incl.)</th>
                  <th className="py-3 px-4 text-right">Due Balance</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clientPackages.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No clients currently enrolled in Annual Membership.
                    </td>
                  </tr>
                ) : (
                  clientPackages.map((cp) => (
                    <tr key={cp.id} className="hover:bg-slate-50 transition">
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        <Link href={`/dashboard/clients/${cp.clientId}`} className="hover:text-emerald-600 transition">
                          {cp.client?.name}
                        </Link>
                        <span className="text-[10px] text-slate-400 font-mono block">{cp.client?.clientId}</span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800">{cp.name}</td>
                      <td className="py-3.5 px-4 text-center font-bold text-slate-700">{cp.sessionsUsed || 0} visits</td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-700">
                        {formatCurrency(cp.packageAmount || 17500)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold">
                        {cp.balanceRemaining > 0 ? (
                          <span className="text-rose-600 font-black">{formatCurrency(cp.balanceRemaining)}</span>
                        ) : (
                          <span className="text-emerald-600 font-semibold">₹0 (Paid)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{formatDate(cp.expiryDate)}</td>
                      <td className="py-3.5 px-4 text-center">
                        <Link
                          href="/dashboard/payments"
                          className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition"
                        >
                          View Billing
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <Crown className="w-4 h-4 text-emerald-600" />
                Add Annual Membership Tier
              </span>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Plan Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Price (₹ GST Incl.)</label>
                  <input
                    type="number"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-emerald-700 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Validity (Days)</label>
                  <input
                    type="number"
                    required
                    value={form.validityDays}
                    onChange={(e) => setForm({ ...form, validityDays: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 outline-none"
                  />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow"
                >
                  Save Package
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
