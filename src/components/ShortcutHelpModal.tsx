import React, { useRef } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { useFocusTrap } from './useFocusTrap';

interface ShortcutHelpModalProps {
  open: boolean;
  onClose: () => void;
  onOpenOnboarding: () => void;
}

const SHORTCUTS = [
  { key: '1', label: 'Approve — Izinkan pengunjung masuk ke kota' },
  { key: '2', label: 'Reject — Tolak dan lempar pengunjung keluar gerbang' },
  { key: '3', label: 'Penjara — Tangkap dan masukkan ke sel 3D' },
  { key: 'Spasi', label: 'Lewati animasi ketik dialog agar langsung tampil utuh' },
  { key: 'M', label: 'Buka atau tutup panel Menu utama' },
  { key: 'H', label: 'Buka atau tutup bilah kontrol kamera & simulasi' },
  { key: '?', label: 'Buka jendela bantuan pintasan keyboard ini' },
  { key: 'Esc', label: 'Tutup panel drawer atau jendela modal aktif' },
];

export const ShortcutHelpModal: React.FC<ShortcutHelpModalProps> = ({
  open,
  onClose,
  onOpenOnboarding,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(open, dialogRef, onClose);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcut-help-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-lg bg-[#141118] border border-[#e5a93c]/35 p-5 shadow-2xl text-[#f4ece0] space-y-4 outline-none"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#e5a93c]" />
            <h2
              id="shortcut-help-title"
              className="text-base font-semibold text-[#e5a93c]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Pintasan & Kontrol Cepat
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup bantuan pintasan"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-[#c9bfb2] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {SHORTCUTS.map((item) => (
            <div
              key={item.key}
              className="flex items-center gap-3 p-2.5 rounded-md bg-[#1d1923] border border-white/8"
            >
              <kbd className="min-w-[48px] px-2 py-1 rounded bg-[#110e15] border border-[#e5a93c]/40 text-center text-xs font-mono font-semibold text-[#e5a93c] shrink-0">
                {item.key}
              </kbd>
              <span className="text-xs sm:text-sm text-[#e8dfd1] leading-snug">
                {item.label}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenOnboarding();
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-md text-xs text-[#e5a93c] hover:bg-white/10 transition-colors"
          >
            Lihat Panduan Awal
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-1.5 rounded-md bg-[#e5a93c] text-[#141118] text-xs font-semibold hover:bg-[#f0bd5e] transition-colors"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
};
