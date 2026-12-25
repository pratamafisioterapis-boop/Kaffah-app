import React from 'react';
import { Plus, CalendarOff, FileWarning, Clock } from 'lucide-react';
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { formatTimeIndonesia } from '@/lib/utils';
import { cn } from "@/lib/utils";
import { 
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const TherapistCard = ({ 
  therapist, 
  appointments = [], 
  holds = [], 
  onHoldRelease, 
  scheduleSlots = [], // Raw slots with 'status'
  onSlotClick, 
  onManualBooking,
  onAppointmentClick,
  onPatientClick,
  onAppointmentPointerDown, // drag & drop reschedule
  dragActive = false,
  dragAppId = null,
  date,
  leaveStatus = 'aktif',
  leaveReason = '',
  swapPartner = null, // nama rekan tukar jadwal Minggu (jika hari ini hasil tukar jadwal)
  replacement = false, // hari libur mingguan yang diganti jadwal pengganti izin
  partialLeaves, // izin jam tertentu di hari ini: [{ start, end, label }]
  terang = false, // kepala kartu terang (kalender terapis)
  soapStatus = null // { unfilled_count, threshold_count, period_start, period_end, locked }
}) => {
  
  // Safety check for therapist data
  if (!therapist) {
      return (
          <Card className="border-slate-200 shadow-sm h-full flex items-center justify-center p-6 bg-slate-50">
              <p className="text-slate-500 text-sm">Data terapis tidak tersedia</p>
          </Card>
      );
  }

  const isLeave = ['cuti', 'non_active', 'libur_mingguan', 'terkunci'].includes(leaveStatus);
  const isSoapLocked = leaveStatus === 'terkunci';
  const isWeeklyOff = leaveStatus === 'libur_mingguan';
  const isNoSchedule = leaveStatus === 'tidak_ada_jadwal';
  const isFullBooked = leaveStatus === 'full_booked';
  const shouldGrayScale =
  (isLeave || isNoSchedule) && !isFullBooked;
  
  // Robust filtering of slots
  const availableSlots = isLeave
  ? []
  : (Array.isArray(scheduleSlots) ? scheduleSlots : [])
      .filter(s => s.status === 'aktif' || !s.status)
      .sort((a, b) => {
        const timeA = a.slot_start_time || "00:00";
        const timeB = b.slot_start_time || "00:00";
        return timeA.localeCompare(timeB);
      });
  // Sort appointments safely
  const sortedAppointments = Array.isArray(appointments) ? [...appointments].sort((a, b) => {
      const timeA = formatTimeIndonesia(a.appointment_date) || "00:00";
      const timeB = formatTimeIndonesia(b.appointment_date) || "00:00";
      return timeA.localeCompare(timeB);
  }) : [];
  const colorMap = {
    blue: "from-app-soft to-app-accent/15 border-app-accent/25",
    green: "from-green-50 to-green-100 border-green-200",
    purple: "from-purple-50 to-purple-100 border-purple-200",
    amber: "from-amber-50 to-amber-100 border-amber-200",
    pink: "from-pink-50 to-pink-100 border-pink-200",
    indigo: "from-indigo-50 to-indigo-100 border-indigo-200",
  };
  const headerColorMap = {
    blue: "from-app-accent-bright to-app-accent",
    green: "from-green-500 to-green-600",
    purple: "from-purple-500 to-purple-600",
    amber: "from-amber-500 to-amber-600",
    pink: "from-pink-500 to-pink-600",
    indigo: "from-indigo-500 to-indigo-600",
  };
  return (
    <TooltipProvider>
      <Card data-drop-card className={cn(
        "group relative h-full flex flex-col rounded-app-lg overflow-hidden",

        // Kartu terapis yang sedang dibidik saat drag
        "[&:has([data-drop-over='true'])]:ring-2 [&:has([data-drop-over='true'])]:ring-app-accent",

        // 🔥 PREMIUM BASE
        "bg-white/80 backdrop-blur-xl border border-white/40",

        // 🔥 FLOATING EFFECT
        "shadow-[0_10px_30px_rgba(0,0,0,0.08)]",
        "hover:shadow-[0_20px_60px_rgba(0,0,0,0.15)]",
        "[@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-1",

        // 🔥 SMOOTH TRANSITION
        "transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200 ease-out",

        // 🔥 SOFT GLOW BORDER
        "before:absolute before:inset-0 before:rounded-app-lg before:ring-1 before:ring-white/20 before:pointer-events-none",

        shouldGrayScale && "bg-slate-100",
        isWeeklyOff && "ring-2 ring-slate-300"
      )}>
        <CardHeader className={cn(
  "relative py-4 md:py-6 px-3 md:px-5 border-b",
  terang
    ? "bg-app-soft text-app-ink border-app-accent/10"
    : cn("text-white bg-gradient-to-br backdrop-blur-xl border-white/10", isWeeklyOff ? "from-slate-600/90 to-slate-700/90" : "from-slate-800/90 to-slate-900/90")
)}>

          {/* Manual Booking Button – Top Right */}
          <div className={cn("absolute right-3 md:right-5 z-20", terang ? "top-1/2 -translate-y-1/2" : "top-3 md:top-5")}>
            {isLeave ? (
              <Button aria-label="Tambah"
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-full bg-gray-200 text-gray-500 border-gray-300 cursor-not-allowed"
                disabled
              >
                <Plus className="h-3.5 w-3.5 md:h-4 md:w-4" />
              </Button>
            ) : (
              <Button
  variant="outline"
  size="icon"
  className={cn(
    "h-8 w-8 md:h-9 md:w-9 rounded-full transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200",
    "bg-white text-slate-800 border border-white shadow-xl",
    "hover:bg-slate-100 hover:text-black",
    "[@media(hover:hover)_and_(pointer:fine)]:hover:scale-105 active:scale-[0.97]",
    "relative z-30",

    // NORMAL
    "border-slate-300 hover:border-app-accent-bright hover:text-app-accent hover:bg-app-soft",

    // 🔥 HIGHLIGHT
    (isFullBooked || isNoSchedule) && 
    "border-app-accent-bright text-app-accent bg-app-soft shadow-md ring-2 ring-app-accent/25 animate-pulse"
  )}
  aria-label="Booking manual"
  onClick={() => onManualBooking(therapist)}
>
  <Plus className="h-3.5 w-3.5 md:h-4 md:w-4" />
</Button>
            )}
          </div>

  {/* Avatar + Info */}
  <div className="flex items-center gap-3 md:gap-5">

    <Avatar
  className={cn(
    "h-12 w-12 md:h-16 md:w-16 border border-white/20 shadow-xl",
    "ring-2 ring-white/10 backdrop-blur",
    shouldGrayScale && "opacity-50 grayscale"
  )}
>
      <AvatarImage src={therapist.avatar_url || ''} className="object-cover object-top" />
      <AvatarFallback className={cn("text-base font-bold", terang ? "bg-white text-app-accent" : "bg-slate-900 text-white")}>
        {therapist.name ? therapist.name.charAt(0) : 'T'}
      </AvatarFallback>
    </Avatar>

    <div className="flex flex-col min-w-0 pr-10 md:pr-12">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <CardTitle className={cn("text-sm min-[1280px]:text-base font-semibold leading-tight break-words pr-8", terang ? "text-app-ink" : "text-white")}>
          {therapist.name || 'Unnamed Therapist'}
        </CardTitle>

                {replacement && !isLeave && (
          <span className="px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wide border bg-blue-100 text-blue-700 border-blue-200">
            {swapPartner ? `Tukar jadwal Minggu dengan ${String(swapPartner).trim().split(/\s+/)[0]}` : 'Pengganti izin'}
          </span>
        )}

                {!isLeave && Array.isArray(partialLeaves) && partialLeaves.map((p) => (
          <span
            key={`${p.start}-${p.end}`}
            title={p.label}
            className="px-2 py-0.5 rounded text-xs font-semibold border whitespace-nowrap flex items-center gap-1 bg-amber-100 text-amber-800 border-amber-200"
          >
            <Clock className="w-3 h-3" />
            Izin {p.start} - {p.end}
          </span>
        ))}

                {(isLeave || isFullBooked) && (
          <span className={cn(
            "px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wide border flex items-center gap-1",
            isFullBooked
              ? "bg-red-100 text-red-700 border-red-200"
              : isSoapLocked
              ? "bg-red-100 text-red-700 border-red-200"
              : isWeeklyOff
              ? "bg-slate-200 text-slate-700 border-slate-300"
              : "bg-gray-200 text-gray-700 border-gray-300"
          )}>
            {isWeeklyOff && <CalendarOff className="w-3 h-3" />}
            {leaveStatus === 'non_active'
              ? 'NON-ACTIVE'
              : isSoapLocked
              ? '🔒 SOAP TERKUNCI'
              : isWeeklyOff
              ? (leaveReason || 'LIBUR MINGGUAN')
              : isLeave && leaveReason
              ? leaveReason.toUpperCase()
              : leaveStatus.toUpperCase().replace(/_/g, ' ')}
          </span>
        )}
      </div>

      <p className={cn("text-xs md:text-sm", terang ? "text-app-muted" : "text-white/80")}>
        {therapist.specialization || 'Fisioterapis'}
      </p>

      {soapStatus && soapStatus.unfilled_count > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <div className={cn(
              "flex items-center gap-1 mt-1.5 w-fit text-xs font-semibold px-2 py-0.5 rounded-full border",
              soapStatus.unfilled_count >= soapStatus.threshold_count
                ? (terang ? "bg-red-50 text-red-700 border-red-200" : "bg-red-500/20 text-red-100 border-red-400/40")
                : (terang ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-amber-500/20 text-amber-100 border-amber-400/40")
            )}>
              <FileWarning className="w-3 h-3 shrink-0" />
              {soapStatus.unfilled_count} SOAP belum diisi
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>
              {soapStatus.unfilled_count} SOAP kosong
              {soapStatus.period_start && soapStatus.period_end
                ? ` pada ${format(new Date(soapStatus.period_start), 'dd MMM')} - ${format(new Date(soapStatus.period_end), 'dd MMM')}`
                : ''}
              {soapStatus.unfilled_count >= soapStatus.threshold_count ? '. Jadwal terkunci' : ''}.
            </p>
          </TooltipContent>
        </Tooltip>
      )}
    </div>

  </div>

</CardHeader>
        
        <CardContent className="flex-1 flex flex-col gap-4 md:gap-8 pt-4 md:pt-6 px-3 md:px-5 pb-4 md:pb-6">
          {/* Available Slots Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
               <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <div className={cn("w-1.5 h-1.5 rounded-full", isLeave ? "bg-gray-400" : "bg-emerald-500")}></div>
                 Slot Kosong
               </h4>
              <span className="hidden md:block text-xs text-slate-500 font-medium">{isLeave ? 0 : availableSlots.length} tersedia</span>
            </div>
            
            <div className="grid grid-cols-2 gap-2">
              {availableSlots.length > 0 ? (
                availableSlots.map((slot, index) => {
                  const rawTime = slot.slot_start_time || "00:00";
                  const startTime = rawTime.slice(0, 5);
                  
                  // Calculate end time display
                  let endTime = "";
                  try {
                    const [h, m] = rawTime.split(':').map(Number);
                    const d = new Date(); 
                    d.setHours(h, m + (slot.duration_minutes || 60));
                    endTime = format(d, 'HH:mm');
                  } catch(e) {
                    endTime = "--:--";
                  }

                  return (
                    <button
                      key={`${slot.id || index}`}
                      onClick={() => onSlotClick(slot, therapist)}
                      data-drop-slot
                      data-drop-therapist={therapist.id}
                      data-drop-time={startTime}
                      data-drop-label={`${startTime} - ${endTime}`}
                      data-therapist-name={therapist.name}
                      className={cn(
  "w-full text-center px-2 py-2 rounded-app text-xs md:text-sm font-semibold",

                        // 🔥 BASE PREMIUM
                        "bg-emerald-500/90 text-white backdrop-blur",

                        // 🔥 SOFT GLOW
                        "shadow-[0_4px_14px_rgba(16,185,129,0.35)]",

                        // 🔥 HOVER EFFECT (HALUS, BUKAN NORAK)
                        "hover:bg-emerald-500",
                        "hover:shadow-[0_6px_20px_rgba(16,185,129,0.45)]",

                        // 🔥 MICRO INTERACTION
                        "hover:-translate-y-[1px] active:scale-[0.97]",

                        // 🔥 TRANSITION SMOOTH
                        "transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200",

                        // 🔥 DRAG & DROP: tandai slot yang bisa jadi tujuan
                        dragActive && "ring-2 ring-emerald-300/80 animate-pulse",
                        "data-[drop-over=true]:animate-none data-[drop-over=true]:scale-105 data-[drop-over=true]:bg-emerald-600 data-[drop-over=true]:ring-4 data-[drop-over=true]:ring-emerald-300"
                      )}
                    >
                      {startTime} - {endTime}
                    </button>
                  );
                })
              ) : (
                <div className="col-span-2 w-full py-4 text-center bg-slate-50 rounded-app-sm border border-dashed border-slate-200">
                   <span className="text-xs text-slate-500 italic">
                      {isSoapLocked && !isFullBooked && 'Terkunci: SOAP belum lengkap'}
                      {isLeave && !isSoapLocked && !isFullBooked && `Terapis sedang ${
                        isWeeklyOff
                          ? (leaveReason || 'libur')
                          : leaveStatus === 'non_active'
                          ? 'tidak aktif'
                          : (leaveReason || leaveStatus.replace(/_/g, ' '))
                      }`}
                      {isFullBooked && 'Slot penuh'}
                      {!isLeave && !isFullBooked && 'Tidak ada slot kosong'}
                      {replacement && !isLeave && availableSlots.length === 0 && !isFullBooked && (
                        <>
                          <br />
                          Jadwal pengganti izin sudah ada, slot dibuka otomatis mendekati tanggal ini
                        </>
                      )}
                   </span>
                {isFullBooked && (
       <p className="text-xs text-slate-500 mt-1">
         Slot penuh (booking manual tetap bisa)
       </p>
     )}
  </div>
)}
            </div>
          </div>

          {/* Booked Slots Section */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
               <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                 <div className="w-1.5 h-1.5 rounded-full bg-slate-400"></div>
                 Slot Terisi
               </h4>
               <span className="hidden md:block text-xs text-slate-500 font-medium">{sortedAppointments.length} terisi</span>
            </div>

            <div className="space-y-1.5">
              {holds.map((h) => (
                <div
                  key={`hold-${h.id}`}
                  className="flex items-center gap-2 md:gap-4 p-2 md:p-3 rounded-app border border-dashed border-amber-400 bg-amber-50"
                >
                  <div className="shrink-0 text-[13px] md:text-sm font-bold text-slate-800 bg-white/80 px-2.5 py-1 rounded-app-sm border border-white/40 shadow-sm">
                    {formatTimeIndonesia(h.hold_start) || "--:--"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800 break-words sm:truncate">
                      <span className="text-amber-700 mr-1">Ditahan</span>{h.patient_name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {h.hold_mode === 'until_reply'
                        ? 'sampai pasien membalas'
                        : `sampai ${formatTimeIndonesia(h.expires_at) || '--:--'}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onHoldRelease?.(h)}
                    className="shrink-0 text-xs font-semibold text-amber-800 hover:underline px-2 py-1"
                  >
                    Lepas
                  </button>
                </div>
              ))}
              {sortedAppointments.length > 0 ? (
                sortedAppointments.map((app) => {
                  const timeString = formatTimeIndonesia(app.appointment_date) || "--:--";
                  const isCancelled = app.status?.toLowerCase() === 'cancelled';

                  return (
                    <div
  key={app.id}
  className={cn(
  "group flex items-center gap-2 md:gap-4 p-2 md:p-3 rounded-app border",

  isCancelled
  ? "bg-red-100 border-red-400 cursor-not-allowed"

    : app.is_homecare
    ? "bg-app-accent/15 border-app-accent-bright cursor-grab active:cursor-grabbing"

    : "bg-white/70 backdrop-blur border-white/40 cursor-grab active:cursor-grabbing",

  // Drag & drop: cegah seleksi teks / menu tekan-lama, tandai kartu sumber
  !isCancelled && "select-none [-webkit-touch-callout:none]",
  dragAppId === app.id && "opacity-40 outline-dashed outline-2 -outline-offset-2 outline-app-accent",
  dragActive && dragAppId !== app.id && !isCancelled && "opacity-70",

  "shadow-sm transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200",
  !isCancelled && "[@media(hover:hover)_and_(pointer:fine)]:hover:shadow-md hover:-translate-y-[1px] hover:bg-white"
)}


                      onPointerDown={isCancelled ? undefined : (e) => onAppointmentPointerDown?.(e, app)}
                      onClick={isCancelled ? undefined : () => onAppointmentClick(app)}
                    >
                      <div className="shrink-0 text-[13px] md:text-sm font-bold text-slate-800 bg-white/80 px-2.5 py-1 rounded-app-sm border border-white/40 shadow-sm">
                          {timeString}
                       </div>
                       <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isCancelled ? (
                            <p className="text-sm font-semibold text-slate-800 break-words sm:truncate">
                              {app.patient?.full_name || app.guest_name || 'Tanpa Nama'}
                            </p>
                          ) : (
                            <button
  type="button"
  onClick={(e) => {
    e.stopPropagation();
    onPatientClick?.(app.patient?.id || app.patient_id, app.guest_name, app.guest_phone_is_booker ? null : app.guest_phone);
  }}
  className="text-sm font-semibold text-slate-800 break-words sm:truncate hover:text-app-accent transition-colors text-left"
>
                              {app.patient?.full_name || app.guest_name || 'Tanpa Nama'}
                            </button>
                          )}
                          {app.is_new_patient && (
                            <span className="shrink-0 text-xs font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200">
                              Baru
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500">
                          <span className="break-words sm:truncate">
                            {app.duration_minutes} menit • {({ confirmed: 'Terkonfirmasi', rescheduled: 'Dijadwal ulang', completed: 'Selesai', pending: 'Menunggu' })[app.status?.toLowerCase()] || app.status}
                          </span>
                          {app.is_homecare && !isCancelled && (
                            app.homecare_time_type === 'dalam' ? (
                              <span className="shrink-0 font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-700 border border-sky-200">
                                Dalam jam kerja
                              </span>
                            ) : app.homecare_time_type === 'luar' ? (
                              <span className="shrink-0 font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                Luar jam kerja
                              </span>
                            ) : (
                              <span className="shrink-0 font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                Jam kerja belum diisi
                              </span>
                            )
                          )}
                        </div>
                       </div>
                    </div>
                  );
                })
              ) : holds.length === 0 ? (
                <span className="text-xs text-slate-500 italic pl-1">Belum ada booking</span>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </TooltipProvider>
  );
};

export default TherapistCard;