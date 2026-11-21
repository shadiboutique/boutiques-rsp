import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Booking } from '../types';
import { InvoiceModal } from '../components/InvoiceModal';
import { getKarachiDateString } from '../lib/dateUtils';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Truck,
  RotateCcw,
  Sparkles,
  Phone,
  Eye,
} from 'lucide-react';

export const CalendarView: React.FC = () => {
  const { bookings, formatPKR, language } = useBoutique();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [showModal, setShowModal] = useState(false);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const todayStr = getKarachiDateString();

  // Helper to get bookings for a given calendar day
  const getDayBookings = (dayNum: number) => {
    const dayStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

    const pickups = bookings.filter((b) => b.deliveryDate === dayStr);
    const events = bookings.filter((b) => b.eventDate === dayStr);
    const returns = bookings.filter((b) => b.expectedReturnDate === dayStr);

    return { pickups, events, returns, dayStr };
  };

  return (
    <div className="space-y-6">
      {/* Title & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'بکنگ و شیڈول کیلنڈر' : 'Couture Booking Calendar'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Interactive schedule for client dress pickups, wedding events, and returns.
          </p>
        </div>

        {/* Month Navigation */}
        <div className="flex items-center gap-3 bg-[#161616] border border-zinc-800 rounded-xl px-3 py-1.5">
          <button onClick={prevMonth} className="p-1 text-zinc-400 hover:text-white cursor-pointer">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold font-cinzel text-[#F1D78A] min-w-[130px] text-center">
            {monthNames[month]} {year}
          </span>
          <button onClick={nextMonth} className="p-1 text-zinc-400 hover:text-white cursor-pointer">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs p-3 rounded-xl border border-zinc-800 bg-[#141414]">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
          <span className="text-zinc-300">Client Pickup / Delivery</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
          <span className="text-zinc-300">Wedding / Event Day</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          <span className="text-zinc-300">Expected Return</span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="rounded-2xl border border-zinc-800 bg-[#121212] overflow-x-auto shadow-2xl">
        <div className="min-w-[640px]">
          {/* Day Headers */}
          <div className="grid grid-cols-7 border-b border-zinc-800 bg-[#171717] text-center text-[11px] font-bold uppercase tracking-wider text-zinc-400 font-cinzel py-2.5">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Days Matrix */}
          <div className="grid grid-cols-7 divide-x divide-y divide-zinc-800/70 bg-[#0E0E0E]">
            {/* Empty cells before month start */}
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[100px] sm:min-h-[120px] bg-zinc-950/40 p-2" />
            ))}

            {/* Days of the month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const { pickups, events, returns, dayStr } = getDayBookings(dayNum);
              const isToday = dayStr === todayStr;

              return (
                <div
                  key={dayNum}
                  className={`min-h-[100px] sm:min-h-[120px] p-2 transition flex flex-col justify-between ${
                    isToday ? 'bg-[#D4AF37]/5 border-amber-500/30' : 'hover:bg-zinc-900/40'
                  }`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span
                      className={`text-xs font-bold font-mono ${
                        isToday
                          ? 'w-6 h-6 rounded-full bg-[#D4AF37] text-black flex items-center justify-center font-bold'
                          : 'text-zinc-400'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {(pickups.length > 0 || events.length > 0 || returns.length > 0) && (
                      <span className="text-[9px] text-zinc-500 font-mono">
                        {pickups.length + events.length + returns.length} events
                      </span>
                    )}
                  </div>

                  {/* Day events pills */}
                  <div className="space-y-1 overflow-y-auto max-h-[85px]">
                    {/* Pickups */}
                    {pickups.map((p) => (
                      <button
                        key={`p-${p.id}`}
                        onClick={() => {
                          setSelectedBooking(p);
                          setShowModal(true);
                        }}
                        className="w-full text-left truncate px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:brightness-120 cursor-pointer block"
                        title={`Pickup: ${p.customerName} - ${p.productName}`}
                      >
                        🚚 {p.customerName.split(' ')[0]}: {p.productName.slice(0, 16)}...
                      </button>
                    ))}

                    {/* Wedding Events */}
                    {events.map((e) => (
                      <button
                        key={`e-${e.id}`}
                        onClick={() => {
                          setSelectedBooking(e);
                          setShowModal(true);
                        }}
                        className="w-full text-left truncate px-1.5 py-0.5 rounded text-[10px] font-medium bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:brightness-120 cursor-pointer block"
                        title={`Wedding Day: ${e.customerName}`}
                      >
                        👑 Event: {e.customerName.split(' ')[0]}
                      </button>
                    ))}

                    {/* Returns */}
                    {returns.map((r) => (
                      <button
                        key={`r-${r.id}`}
                        onClick={() => {
                          setSelectedBooking(r);
                          setShowModal(true);
                        }}
                        className="w-full text-left truncate px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:brightness-120 cursor-pointer block"
                        title={`Return: ${r.customerName}`}
                      >
                        ↩ Return: {r.customerName.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Booking Quick Detail Modal */}
      {selectedBooking && (
        <InvoiceModal
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          docType="booking_confirmation"
          booking={selectedBooking}
        />
      )}
    </div>
  );
};
