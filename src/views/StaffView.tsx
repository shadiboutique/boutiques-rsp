import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { UserRole } from '../types';
import {
  UserCheck,
  Shield,
  Key,
  Clock,
  History,
  CheckCircle,
  XCircle,
  Crown,
  Users,
} from 'lucide-react';

export const StaffView: React.FC = () => {
  const {
    currentUser,
    setRole,
    staffMembers,
    switchStaffMember,
    auditLogs,
    language,
    firebaseUser,
    accountStatus,
    shopId,
  } = useBoutique();

  const isCloudAuthenticated = Boolean(firebaseUser && accountStatus === 'active');

  const [activeTab, setActiveTab] = useState<'roles' | 'audit'>('roles');

  const permissionsMatrix = [
    { feature: 'View Dashboard & Live KPIs', owner: true, manager: true, staff: true },
    { feature: 'Create New Rental Booking', owner: true, manager: true, staff: true },
    { feature: 'Negotiate Customer Price (Flexible Pricing)', owner: true, manager: true, staff: false },
    { feature: 'Execute Dress Handover Release', owner: true, manager: true, staff: false },
    { feature: 'Execute Return & Damage Deductions', owner: true, manager: true, staff: false },
    { feature: 'View Garment Purchase Costs & Confidential ROI', owner: true, manager: false, staff: false },
    { feature: 'Modify Inventory Catalog & Delete Products', owner: true, manager: false, staff: false },
    { feature: 'Log Expenses & Vouchers', owner: true, manager: true, staff: false },
    { feature: 'Access End of Day Cash Reconciliation & P&L', owner: true, manager: true, staff: false },
    { feature: 'Modify Store Policies & Late Fee Settings', owner: true, manager: false, staff: false },
  ];

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'عملہ، کردار و آڈٹ لاگ' : 'Staff, Roles & Security Audit Trail'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Role-based permissions (Owner, Manager, Staff) and verifiable tamper-proof staff activity logs.
          </p>
        </div>

        {/* Tab toggle */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#161616] border border-zinc-800 text-xs">
          <button
            onClick={() => setActiveTab('roles')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              activeTab === 'roles' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Staff &amp; Permissions
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              activeTab === 'audit' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Audit Log ({auditLogs.length})
          </button>
        </div>
      </div>

      {activeTab === 'roles' ? (
        <div className="space-y-6">
          {/* Active Session Banner */}
          <div className="p-4 rounded-xl border border-amber-500/30 bg-gradient-to-r from-[#1A1A1A] to-[#121212] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full border border-[#D4AF37] bg-black flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-zinc-400">Current Active Session Account:</p>
                <p className="text-sm font-bold text-[#F1D78A] font-cinzel truncate">
                  {currentUser.name} <span className="text-xs text-zinc-400 font-sans">({currentUser.role.toUpperCase()})</span>
                </p>
              </div>
            </div>

            {isCloudAuthenticated ? (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                  Cloud Session Verified • Shop: {shopId}
                </span>
                <span className="text-zinc-400">
                  Manage users &amp; custom flags in Boutique Settings
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-400 font-cinzel">Switch Role:</span>
                {(['owner', 'manager', 'staff'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setRole(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition cursor-pointer ${
                      currentUser.role === r
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black shadow-md'
                        : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Staff Members List */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {staffMembers.map((s) => {
              const isActiveUser = currentUser.uid === s.uid;
              const isDeactivated = s.status === 'deactivated';
              return (
                <div
                  key={s.uid}
                  className={`rounded-2xl border p-5 space-y-3 transition shadow-lg ${
                    isDeactivated
                      ? 'border-rose-500/30 bg-rose-950/10 opacity-75'
                      : isActiveUser
                      ? 'border-[#D4AF37] bg-[#D4AF37]/5'
                      : 'border-zinc-800 bg-[#141414] hover:border-[#D4AF37]/40'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-white font-cinzel truncate">{s.name}</h3>
                      <p className="text-[11px] text-[#F1D78A] truncate">
                        {s.title || (s.role === 'manager' ? 'Boutique Manager' : s.role === 'owner' ? 'Proprietor' : 'Boutique Staff')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                          isDeactivated
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {isDeactivated ? 'Deactivated' : 'Active'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-zinc-800 text-amber-300 border border-zinc-700">
                        {s.role}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-zinc-400 font-mono truncate">
                    {s.email || '—'} {s.phone ? `• ${s.phone}` : ''}
                  </p>
                  {s.createdAt && (
                    <p className="text-[10px] text-zinc-500 font-mono">
                      Created: {String(s.createdAt).slice(0, 10)}
                    </p>
                  )}
                  <div className="pt-2 border-t border-zinc-800 flex items-center justify-between gap-2">
                    <p className="text-xs text-zinc-400 line-clamp-2 flex-1">
                      {s.permissions || 'Standard boutique access'}
                    </p>
                    {!isCloudAuthenticated && (
                      <button
                        type="button"
                        onClick={() => switchStaffMember(s.uid)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase shrink-0 cursor-pointer transition ${
                          isActiveUser
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-zinc-800 text-zinc-200 hover:bg-[#D4AF37] hover:text-black'
                        }`}
                      >
                        {isActiveUser ? 'Current' : 'Switch'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Role Permissions Matrix */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-6 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel pb-2 border-b border-zinc-800">
              Role Access &amp; Privileges Matrix
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1A1A1A] text-[#F1D78A] uppercase font-cinzel text-[11px]">
                  <tr>
                    <th className="p-3">Operations &amp; Workflows</th>
                    <th className="p-3 text-center">Owner / Admin</th>
                    <th className="p-3 text-center">Manager</th>
                    <th className="p-3 text-center">Staff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {permissionsMatrix.map((item, idx) => (
                    <tr key={idx} className="hover:bg-[#1A1A1A]/40">
                      <td className="p-3 text-zinc-200 font-medium">{item.feature}</td>
                      <td className="p-3 text-center">
                        {item.owner ? (
                          <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" />
                        ) : (
                          <XCircle className="w-4 h-4 text-zinc-600 mx-auto" />
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {item.manager ? (
                          <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" />
                        ) : (
                          <XCircle className="w-4 h-4 text-zinc-600 mx-auto" />
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {item.staff ? (
                          <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" />
                        ) : (
                          <XCircle className="w-4 h-4 text-zinc-600 mx-auto" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Audit Trail Table */
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] overflow-hidden shadow-xl">
          <div className="p-4 border-b border-zinc-800 bg-[#171717] flex justify-between items-center">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
              Immutable Action Log &amp; Financial Modifications
            </h3>
            <span className="text-xs font-mono text-zinc-400">{auditLogs.length} Events</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1A1A1A] text-[#F1D78A] uppercase font-cinzel text-[11px] border-b border-zinc-800">
                <tr>
                  <th className="p-3">Timestamp (PKT)</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Staff Officer</th>
                  <th className="p-3">Audit Details</th>
                  <th className="p-3 text-right">Entity Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#1A1A1A]/50">
                    <td className="p-3 text-zinc-400 font-mono text-[11px] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })}
                    </td>
                    <td className="p-3 font-bold text-white whitespace-nowrap">{log.action}</td>
                    <td className="p-3 text-[#F1D78A] whitespace-nowrap">{log.staffName}</td>
                    <td className="p-3 text-zinc-300">{log.details}</td>
                    <td className="p-3 text-right font-mono text-zinc-500 whitespace-nowrap">
                      {log.entityId || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
