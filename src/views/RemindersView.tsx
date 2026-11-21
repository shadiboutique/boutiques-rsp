import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Reminder, ReminderType } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { getKarachiDateString } from '../lib/dateUtils';
import {
  BellRing,
  Plus,
  CheckCircle,
  Clock,
  AlertTriangle,
  Calendar,
  Sparkles,
  Volume2,
  Trash2,
  X,
  Share2,
} from 'lucide-react';

export const RemindersView: React.FC = () => {
  const { reminders, addReminder, toggleReminder, deleteReminder, bookings, formatPKR, generateWhatsAppLink, language, settings } = useBoutique();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('pending');
  const [notificationStatus, setNotificationStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [reminderToDelete, setReminderToDelete] = useState<Reminder | null>(null);
  const [notifError, setNotifError] = useState<string | null>(null);

  const [newRem, setNewRem] = useState({
    title: '',
    description: '',
    type: 'delivery_prep' as ReminderType,
    dueDate: getKarachiDateString(),
    priority: 'high' as Reminder['priority'],
    customerName: '',
    customerPhone: '',
    dressName: '',
  });

  const requestNotificationPermission = async () => {
    setNotifError(null);
    if (typeof Notification === 'undefined') {
      setNotifError('Browser does not support desktop notifications in this view.');
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationStatus(permission);
    if (permission === 'granted') {
      new Notification(`${settings.businessName || 'BOUTIQUE RSP'} Reminders Active`, {
        body: 'Automatic smart alerts for dress handovers, returns, and payments are enabled.',
        icon: './pwa-192x192.png',
      });
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRem.title) return;

    await addReminder({
      title: newRem.title,
      description: newRem.description,
      type: newRem.type,
      dueDate: newRem.dueDate,
      priority: newRem.priority,
      customerName: newRem.customerName,
      customerPhone: newRem.customerPhone,
      dressName: newRem.dressName,
    });

    setNewRem({
      title: '',
      description: '',
      type: 'delivery_prep',
      dueDate: getKarachiDateString(),
      priority: 'high',
      customerName: '',
      customerPhone: '',
      dressName: '',
    });
    setIsAddModalOpen(false);
  };

  const filteredReminders = reminders.filter((r) => {
    if (filter === 'pending') return !r.isCompleted;
    if (filter === 'completed') return r.isCompleted;
    return true;
  });

  const getTypeBadge = (type: ReminderType) => {
    switch (type) {
      case 'delivery_prep':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300">1. Prepare Dress (Day Before)</span>;
      case 'delivery_day':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300">2. Deliver Dress (Today)</span>;
      case 'return_reminder':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300">3. Return Alert (Tomorrow)</span>;
      case 'return_day':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300">4. Check Return (Today)</span>;
      case 'overdue':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 animate-pulse">5. Overdue Alert</span>;
      case 'payment_pending':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300">6. Payment Pending</span>;
      case 'security_refund_pending':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300">7. Security Refund Pending</span>;
      case 'upcoming_event':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D4AF37]/20 text-[#F1D78A]">8. Wedding Event Day</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-300">{type}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Title & Notification Permission */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BellRing className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'خودکار یاد دہانیاں و اطلاعات' : 'Smart Automated Reminders'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Automated alerts for dress preparations, delivery days, return inspections, and pending payments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {notificationStatus !== 'granted' && (
            <button
              onClick={requestNotificationPermission}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 transition cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Enable Device Alerts</span>
            </button>
          )}

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Custom Reminder</span>
          </button>
        </div>
      </div>

      {notifError && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          {notifError}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex gap-2">
        {(['pending', 'completed', 'all'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition cursor-pointer ${
              filter === f
                ? 'bg-[#D4AF37] text-black'
                : 'bg-[#181818] border border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {f} Reminders
          </button>
        ))}
      </div>

      {/* Reminders List */}
      <div className="space-y-3">
        {filteredReminders.map((r) => (
          <div
            key={r.id}
            className={`p-4 rounded-2xl border transition shadow-lg flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 ${
              r.isCompleted
                ? 'border-zinc-800/60 bg-[#121212]/60 opacity-60'
                : r.priority === 'urgent'
                ? 'border-rose-500/40 bg-rose-500/5'
                : 'border-zinc-800 bg-[#141414] hover:border-[#D4AF37]/40'
            }`}
          >
            <div className="flex items-start gap-3">
              <button
                onClick={() => toggleReminder(r.id)}
                className={`w-6 h-6 rounded-lg border mt-0.5 flex items-center justify-center transition cursor-pointer ${
                  r.isCompleted
                    ? 'border-emerald-500 bg-emerald-500 text-black'
                    : 'border-zinc-700 bg-zinc-900 text-transparent hover:border-[#D4AF37]'
                }`}
              >
                <CheckCircle className="w-4 h-4" />
              </button>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className={`text-sm font-bold ${r.isCompleted ? 'line-through text-zinc-500' : 'text-white'}`}>
                    {r.title}
                  </h3>
                  {getTypeBadge(r.type)}
                </div>

                <p className="text-xs text-zinc-400">{r.description}</p>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 pt-1">
                  <span className="flex items-center gap-1 text-amber-300 font-mono">
                    <Calendar className="w-3.5 h-3.5" />
                    Due Date: {r.dueDate}
                  </span>
                  {r.customerName && <span>Client: <strong className="text-zinc-300">{r.customerName}</strong></span>}
                  {r.dressName && <span>Garment: <strong className="text-zinc-300">{r.dressName}</strong></span>}
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {r.customerPhone && (
                <a
                  href={generateWhatsAppLink(
                    r.customerPhone || '',
                    `Assalam-o-Alaikum ${r.customerName}! Friendly reminder from ${settings.businessName || 'BOUTIQUE RSP'}: ${r.title}. Please contact us if you need any assistance.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-medium hover:bg-emerald-500 hover:text-white transition cursor-pointer"
                  title="Send reminder via WhatsApp"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>WhatsApp Alert</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => setReminderToDelete(r)}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 transition cursor-pointer"
                title="Delete reminder"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}

        {filteredReminders.length === 0 && (
          <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-12 text-center text-zinc-400">
            <BellRing className="w-10 h-10 mx-auto text-zinc-600 mb-2" />
            <p className="text-sm">No reminders matching the selected filter.</p>
          </div>
        )}
      </div>

      {/* Add Custom Reminder Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#161616] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <h3 className="text-sm font-bold font-cinzel text-white">Create Custom Reminder</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateReminder} className="space-y-3 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Reminder Title *</label>
                <input
                  type="text"
                  required
                  value={newRem.title}
                  onChange={(e) => setNewRem({ ...newRem, title: e.target.value })}
                  placeholder="e.g. Inspect zardozi hem before handover"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Category</label>
                <select
                  value={newRem.type}
                  onChange={(e) => setNewRem({ ...newRem, type: e.target.value as any })}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                >
                  <option value="delivery_prep">1. Prepare Dress (Day Before)</option>
                  <option value="delivery_day">2. Deliver Dress (Today)</option>
                  <option value="return_reminder">3. Return Reminder</option>
                  <option value="return_day">4. Check Returned Dress</option>
                  <option value="overdue">5. Overdue Alert</option>
                  <option value="payment_pending">6. Pending Payment</option>
                  <option value="security_refund_pending">7. Security Refund Pending</option>
                  <option value="upcoming_event">8. Wedding Event Day</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={newRem.dueDate}
                    onChange={(e) => setNewRem({ ...newRem, dueDate: e.target.value })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Priority</label>
                  <select
                    value={newRem.priority}
                    onChange={(e) => setNewRem({ ...newRem, priority: e.target.value as any })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Details &amp; Instructions</label>
                <textarea
                  rows={2}
                  value={newRem.description}
                  onChange={(e) => setNewRem({ ...newRem, description: e.target.value })}
                  placeholder="Task instructions..."
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black font-bold"
                >
                  Save Reminder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(reminderToDelete)}
        title="Delete Reminder"
        itemName={reminderToDelete?.title}
        message="Are you sure you want to permanently remove this reminder?"
        confirmLabel="Delete Reminder"
        onCancel={() => setReminderToDelete(null)}
        onConfirm={async () => {
          if (reminderToDelete) {
            await deleteReminder(reminderToDelete.id);
            setReminderToDelete(null);
          }
        }}
      />
    </div>
  );
};
