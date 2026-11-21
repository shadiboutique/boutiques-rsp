import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { TrialAppointment, WorkshopTask } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { addDaysToDateStr, getKarachiDateString } from '../lib/dateUtils';
import {
  Sparkles,
  Calendar,
  Clock,
  CheckCircle2,
  Plus,
  Trash2,
  Share2,
  Wrench,
  Shirt,
  User,
  Phone,
  X,
  Check,
} from 'lucide-react';

export const WorkshopAndTrialsView: React.FC = () => {
  const {
    trials,
    workshopTasks,
    customers,
    products,
    staffMembers,
    settings,
    addTrial,
    updateTrial,
    deleteTrial,
    addWorkshopTask,
    completeWorkshopTask,
    deleteWorkshopTask,
    formatPKR,
    generateWhatsAppLink,
    language,
  } = useBoutique();

  const [activeSubTab, setActiveSubTab] = useState<'trials' | 'workshop'>('trials');

  // Trial Appointment Modal State
  const [isTrialModalOpen, setIsTrialModalOpen] = useState(false);
  const [trialCustomerId, setTrialCustomerId] = useState('');
  const [trialCustomerName, setTrialCustomerName] = useState('');
  const [trialCustomerPhone, setTrialCustomerPhone] = useState('');
  const [trialProductId, setTrialProductId] = useState('');
  const [trialDressName, setTrialDressName] = useState('');
  const [trialDate, setTrialDate] = useState(getKarachiDateString());
  const [trialTime, setTrialTime] = useState('16:00');
  const [trialPurpose, setTrialPurpose] = useState<TrialAppointment['purpose']>('bridal_trial');
  const [trialStaff, setTrialStaff] = useState(staffMembers[0]?.name || '');
  const [trialNotes, setTrialNotes] = useState('');
  const [trialToDelete, setTrialToDelete] = useState<TrialAppointment | null>(null);

  // Workshop Task Modal State
  const [isWorkshopModalOpen, setIsWorkshopModalOpen] = useState(false);
  const [taskProductId, setTaskProductId] = useState('');
  const [taskDressName, setTaskDressName] = useState('');
  const [taskType, setTaskType] = useState<WorkshopTask['taskType']>('dry_cleaning');
  const [taskVendor, setTaskVendor] = useState('Royal Dry Cleaners');
  const [taskSentDate, setTaskSentDate] = useState(getKarachiDateString());
  const [taskDueDate, setTaskDueDate] = useState(
    addDaysToDateStr(getKarachiDateString(), 2)
  );
  const [taskCost, setTaskCost] = useState<number>(2500);
  const [taskNotes, setTaskNotes] = useState('');
  const [taskToDelete, setTaskToDelete] = useState<WorkshopTask | null>(null);

  const handleSelectTrialCustomer = (id: string) => {
    setTrialCustomerId(id);
    const cust = customers.find((c) => c.id === id);
    if (cust) {
      setTrialCustomerName(cust.name);
      setTrialCustomerPhone(cust.phone);
    }
  };

  const handleSelectTrialProduct = (id: string) => {
    setTrialProductId(id);
    const prod = products.find((p) => p.id === id);
    if (prod) {
      setTrialDressName(prod.name);
    }
  };

  const handleSelectTaskProduct = (id: string) => {
    setTaskProductId(id);
    const prod = products.find((p) => p.id === id);
    if (prod) {
      setTaskDressName(prod.name);
    }
  };

  const handleCreateTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trialCustomerName.trim() || !trialDressName.trim()) return;
    await addTrial({
      customerId: trialCustomerId || undefined,
      customerName: trialCustomerName.trim(),
      customerPhone: trialCustomerPhone.trim(),
      productId: trialProductId || undefined,
      dressName: trialDressName.trim(),
      appointmentDate: trialDate,
      appointmentTime: trialTime,
      purpose: trialPurpose,
      status: 'scheduled',
      assignedStaff: trialStaff,
      notes: trialNotes.trim() || undefined,
    });
    setIsTrialModalOpen(false);
    setTrialCustomerId('');
    setTrialCustomerName('');
    setTrialCustomerPhone('');
    setTrialProductId('');
    setTrialDressName('');
    setTrialNotes('');
  };

  const handleCreateWorkshopTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskDressName.trim() || !taskVendor.trim()) return;
    await addWorkshopTask({
      productId: taskProductId || undefined,
      dressName: taskDressName.trim(),
      taskType,
      vendorOrKarigar: taskVendor.trim(),
      sentDate: taskSentDate,
      dueDate: taskDueDate,
      cost: Number(taskCost) || 0,
      status: 'in_progress',
      notes: taskNotes.trim() || undefined,
    });
    setIsWorkshopModalOpen(false);
    setTaskProductId('');
    setTaskDressName('');
    setTaskNotes('');
  };

  const upcomingTrialsCount = trials.filter((t) => t.status === 'scheduled' || t.status === 'rescheduled').length;
  const activeWorkshopCount = workshopTasks.filter((w) => w.status !== 'completed').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <h2 className="text-xl font-bold font-cinzel text-gold-gradient flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#C5A85C]" />
            <span>
              {language === 'ur'
                ? 'ٹرائلز، فٹنگز و ورکشاپ کیو'
                : 'Bridal Trials, Dry-Clean & Karigar Workshop'}
            </span>
          </h2>
          <p className="text-xs text-zinc-400">
            Schedule bridal measurement &amp; fitting trials, and track dresses at dry-cleaners, steam-press, or zardozi repair karigars.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeSubTab === 'trials' ? (
            <button
              type="button"
              onClick={() => setIsTrialModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Schedule Fitting / Trial</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsWorkshopModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Send Dress to Dry-Clean / Karigar</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 bg-[#121316] p-1.5 rounded-2xl border border-zinc-800 w-fit">
        <button
          type="button"
          onClick={() => setActiveSubTab('trials')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'trials'
              ? 'bg-[#C5A85C] text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Bridal Trials &amp; Fittings ({upcomingTrialsCount} Upcoming)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('workshop')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeSubTab === 'workshop'
              ? 'bg-[#C5A85C] text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Dry-Clean &amp; Karigar Queue ({activeWorkshopCount} Active)</span>
        </button>
      </div>

      {/* TAB 1: BRIDAL TRIALS & FITTINGS */}
      {activeSubTab === 'trials' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {trials.map((trl) => {
            const waMsg = `Assalam-o-Alaikum ${trl.customerName}! This is a courteous reminder from ${settings.businessName} regarding your ${trl.purpose.replace('_', ' ')} for "${trl.dressName}" on ${trl.appointmentDate} at ${trl.appointmentTime}. Looking forward to welcoming you!`;
            const waHref = generateWhatsAppLink(trl.customerPhone || settings.whatsapp, waMsg);

            return (
              <div
                key={trl.id}
                className="rounded-2xl border border-zinc-800 bg-[#111216] p-5 space-y-3 hover:border-[#C5A85C]/40 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#C5A85C] font-cinzel">
                      {trl.purpose.replace('_', ' ')}
                    </span>
                    <h3 className="text-sm font-bold text-white font-cinzel">{trl.customerName}</h3>
                    <p className="text-xs text-zinc-400 font-mono flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-[#C5A85C]" />
                      <span>{trl.customerPhone || 'No phone provided'}</span>
                    </p>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      trl.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : trl.status === 'scheduled'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : trl.status === 'rescheduled'
                        ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                        : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    {trl.status}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-[#16171B] border border-zinc-800/80 space-y-1 text-xs">
                  <p className="font-semibold text-[#DFCA95] flex items-center gap-1.5">
                    <Shirt className="w-3.5 h-3.5 text-[#C5A85C]" />
                    <span>{trl.dressName}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-300 pt-1">
                    <span className="flex items-center gap-1 font-mono">
                      <Calendar className="w-3.5 h-3.5 text-[#C5A85C]" />
                      {trl.appointmentDate}
                    </span>
                    <span className="flex items-center gap-1 font-mono">
                      <Clock className="w-3.5 h-3.5 text-[#C5A85C]" />
                      {trl.appointmentTime}
                    </span>
                    {trl.assignedStaff && (
                      <span className="flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-zinc-400" />
                        {trl.assignedStaff}
                      </span>
                    )}
                  </div>
                  {trl.notes && <p className="text-[11px] text-zinc-400 pt-1 italic">{trl.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    {trl.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => updateTrial(trl.id, { status: 'completed' })}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark Completed</span>
                      </button>
                    )}
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 text-[11px] font-semibold transition"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>WhatsApp Reminder</span>
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTrialToDelete(trl)}
                    className="p-1.5 rounded-lg border border-zinc-800 text-zinc-400 hover:text-rose-400 hover:border-rose-500 transition cursor-pointer"
                    title="Delete appointment"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {trials.length === 0 && (
            <div className="col-span-full rounded-2xl border border-zinc-800 bg-[#111216] p-12 text-center text-zinc-400 text-xs">
              No fitting trials scheduled yet. Click &ldquo;Schedule Fitting / Trial&rdquo; to book a bridal appointment.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DRY-CLEAN & KARIGAR WORKSHOP QUEUE */}
      {activeSubTab === 'workshop' && (
        <div className="space-y-3">
          {workshopTasks.map((task) => (
            <div
              key={task.id}
              className="rounded-2xl border border-zinc-800 bg-[#111216] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#C5A85C]/40 transition"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#C5A85C]/15 border border-[#C5A85C]/30 text-[#DFCA95] text-[10px] font-bold uppercase font-cinzel">
                    {task.taskType.replace('_', ' ')}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      task.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                    }`}
                  >
                    {task.status.replace('_', ' ')}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-white font-cinzel">{task.dressName}</h3>
                <p className="text-xs text-zinc-400">
                  Vendor / Karigar: <strong className="text-zinc-200">{task.vendorOrKarigar}</strong> • Sent:{' '}
                  <span className="font-mono">{task.sentDate}</span> • Expected Ready:{' '}
                  <span className="font-mono text-amber-300">{task.dueDate}</span>
                </p>
                {task.notes && <p className="text-[11px] text-zinc-500 italic">{task.notes}</p>}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <span className="text-[10px] text-zinc-500 block">Service Cost</span>
                  <span className="text-sm font-bold text-[#DFCA95] font-mono">{formatPKR(task.cost)}</span>
                </div>

                {task.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => completeWorkshopTask(task.id, true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Mark Ready &amp; Return to Rack</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setTaskToDelete(task)}
                  className="p-2 rounded-xl border border-zinc-800 text-zinc-400 hover:text-rose-400 hover:border-rose-500 transition cursor-pointer"
                  title="Remove workshop task"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {workshopTasks.length === 0 && (
            <div className="rounded-2xl border border-zinc-800 bg-[#111216] p-12 text-center text-zinc-400 text-xs">
              Dry-cleaning and karigar repair queue is empty.
            </div>
          )}
        </div>
      )}

      {/* Modal: Schedule Trial Appointment */}
      {isTrialModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-[#C5A85C]/40 bg-[#121316] p-5 sm:p-6 space-y-4 text-xs text-white my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold font-cinzel text-[#DFCA95]">Schedule Bridal Fitting / Trial</h3>
              <button
                type="button"
                onClick={() => setIsTrialModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTrial} className="space-y-3">
              <div>
                <label className="block text-zinc-400 mb-1">Existing Client (Optional)</label>
                <select
                  value={trialCustomerId}
                  onChange={(e) => handleSelectTrialCustomer(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                >
                  <option value="">-- Enter client below or select --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Client Name *</label>
                  <input
                    type="text"
                    required
                    value={trialCustomerName}
                    onChange={(e) => setTrialCustomerName(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Phone / WhatsApp *</label>
                  <input
                    type="text"
                    required
                    value={trialCustomerPhone}
                    onChange={(e) => setTrialCustomerPhone(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Select Dress from Catalog (Optional)</label>
                <select
                  value={trialProductId}
                  onChange={(e) => handleSelectTrialProduct(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                >
                  <option value="">-- Custom Dress / Type Below --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Dress Name *</label>
                <input
                  type="text"
                  required
                  value={trialDressName}
                  onChange={(e) => setTrialDressName(e.target.value)}
                  placeholder="e.g. Crimson Bridal Lehenga"
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={trialDate}
                    onChange={(e) => setTrialDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Time *</label>
                  <input
                    type="time"
                    required
                    value={trialTime}
                    onChange={(e) => setTrialTime(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Purpose</label>
                  <select
                    value={trialPurpose}
                    onChange={(e) => setTrialPurpose(e.target.value as TrialAppointment['purpose'])}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  >
                    <option value="bridal_trial">Bridal Trial</option>
                    <option value="measurement_session">Measurements</option>
                    <option value="final_fitting">Final Fitting</option>
                    <option value="alteration_pickup">Alteration Pickup</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Assigned Staff / Stylist</label>
                <input
                  type="text"
                  value={trialStaff}
                  onChange={(e) => setTrialStaff(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Fitting Notes</label>
                <textarea
                  rows={2}
                  value={trialNotes}
                  onChange={(e) => setTrialNotes(e.target.value)}
                  placeholder="Blouse pinning, hem adjustment, dupatta setting..."
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTrialModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold cursor-pointer"
                >
                  Save Trial Appointment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Dry-Clean / Karigar Task */}
      {isWorkshopModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-[#C5A85C]/40 bg-[#121316] p-5 sm:p-6 space-y-4 text-xs text-white my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold font-cinzel text-[#DFCA95]">
                Log Dry-Cleaning / Karigar Repair Task
              </h3>
              <button
                type="button"
                onClick={() => setIsWorkshopModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWorkshopTask} className="space-y-3">
              <div>
                <label className="block text-zinc-400 mb-1">Select Catalog Dress (Sets dress to Maintenance)</label>
                <select
                  value={taskProductId}
                  onChange={(e) => handleSelectTaskProduct(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                >
                  <option value="">-- Choose Dress or Type Custom Below --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Dress Name *</label>
                <input
                  type="text"
                  required
                  value={taskDressName}
                  onChange={(e) => setTaskDressName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Service Type *</label>
                  <select
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value as WorkshopTask['taskType'])}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  >
                    <option value="dry_cleaning">Dry Cleaning</option>
                    <option value="steam_press">Steam Press</option>
                    <option value="zardozi_repair">Zardozi / Embroidery Repair</option>
                    <option value="alteration">Alteration</option>
                    <option value="tailoring">Tailoring</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Dry Cleaner / Karigar *</label>
                  <input
                    type="text"
                    required
                    value={taskVendor}
                    onChange={(e) => setTaskVendor(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Sent Date</label>
                  <input
                    type="date"
                    value={taskSentDate}
                    onChange={(e) => setTaskSentDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Expected Ready Date</label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Service Cost (PKR)</label>
                  <input
                    type="number"
                    min="0"
                    value={taskCost}
                    onChange={(e) => setTaskCost(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-[#DFCA95] font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Instructions / Notes</label>
                <textarea
                  rows={2}
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsWorkshopModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold cursor-pointer"
                >
                  Send to Workshop
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(trialToDelete)}
        title="Remove Trial Appointment"
        itemName={trialToDelete ? `${trialToDelete.customerName} — ${trialToDelete.dressName}` : ''}
        message="Are you sure you want to remove this bridal fitting appointment?"
        confirmLabel="Remove Trial"
        onCancel={() => setTrialToDelete(null)}
        onConfirm={async () => {
          if (trialToDelete) {
            await deleteTrial(trialToDelete.id);
            setTrialToDelete(null);
          }
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(taskToDelete)}
        title="Remove Workshop Task"
        itemName={taskToDelete?.dressName}
        message="Are you sure you want to remove this dry-clean / karigar task?"
        confirmLabel="Remove Task"
        onCancel={() => setTaskToDelete(null)}
        onConfirm={async () => {
          if (taskToDelete) {
            await deleteWorkshopTask(taskToDelete.id);
            setTaskToDelete(null);
          }
        }}
      />
    </div>
  );
};
