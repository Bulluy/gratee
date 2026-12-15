import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useFocusTrap } from './useFocusTrap';

interface OnboardingModalProps {
  open: boolean;
  onClose: (dontShowAgain: boolean) => void;
}

const STEPS = [
  {
    title: '1. Komentar Penonton Jadi Pengunjung 3D',
    body: 'Setiap penonton TikTok LIVE yang berkomentar (atau skenario Demo) muncul sebagai karakter NPC di depan gerbang kerajaan. Antrean aktif tersimpan otomatis jika halaman di-refresh.',
  },
  {
    title: '2. Dengarkan Alasan Pengunjung',
    body: 'NPC menyampaikan alasannya lebih dulu, lalu Penjaga Gerbang langsung memberi reaksi informal sesuai isi komentar tersebut.',
  },
  {
    title: '3. Kamu Pemegang Keputusan (1 / 2 / 3)',
    body: 'Tekan Approve (1) untuk membukakan gerbang, Reject (2) untuk melempar keluar tembok, atau Penjara (3) untuk menyeret pelanggar ke sel 3D. Klik teks dialog atau Spasi untuk melewati animasi ketik.',
  },
  {
    title: '4. Mode OBS, Portrait 9:16 & Bantuan',
    body: 'Aktifkan Mode OBS di Pengaturan agar overlay antrean dan statistik tampil rapi di siaran. Tekan tanda (?) atau tombol ? di keyboard kapan saja untuk daftar pintasan.',
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ open, onClose }) => {
  const [step, setStep] = useState(0);
  const [dontShow, setDontShow] = useState(true);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(open, dialogRef, () => onClose(dontShow));

  if (!open) return null;

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(dontShow);
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-lg bg-[#141118] border border-[#e5a93c]/40 p-5 shadow-2xl text-[#f4ece0] space-y-4 outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-[#e5a93c] tabular-nums">
              Panduan Singkat · Langkah {step + 1} dari {STEPS.length}
            </div>
            <h2
              id="onboarding-title"
              className="text-base sm:text-lg font-semibold text-[#f4ece0] mt-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {current.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onClose(dontShow)}
            aria-label="Tutup panduan"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-[#c9bfb2] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#d4cbbd] leading-relaxed">{current.body}</p>

        {/* Step dots */}
        <div className="flex items-center gap-1.5 pt-1">
          {STEPS.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Ke langkah ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                idx === step ? 'w-7 bg-[#e5a93c]' : 'w-2 bg-white/20 hover:bg-white/40'
              }`}
            />
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs text-[#c9bfb2] cursor-pointer select-none pt-1">
          <input
            type="checkbox"
            checked={dontShow}
            onChange={(e) => setDontShow(e.target.checked)}
            className="w-4 h-4 accent-[#e5a93c]"
          />
          <span>Jangan tampilkan lagi saat membuka game</span>
        </label>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => onClose(dontShow)}
            className="min-h-[44px] px-3 py-2 rounded-md text-xs text-[#c9bfb2] hover:text-white hover:bg-white/10 transition-colors"
          >
            Lewati
          </button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="min-h-[44px] px-3.5 py-2 rounded-md bg-[#231e2b] border border-white/15 text-xs font-medium hover:bg-[#312a3b] transition-colors flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Kembali
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose(dontShow);
                } else {
                  setStep((s) => s + 1);
                }
              }}
              className="min-h-[44px] px-4 py-2 rounded-md bg-[#e5a93c] text-[#141118] text-xs font-semibold hover:bg-[#f0bd5e] transition-colors flex items-center gap-1"
            >
              {isLast ? 'Mulai Bermain' : 'Lanjut'}
              {!isLast && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
