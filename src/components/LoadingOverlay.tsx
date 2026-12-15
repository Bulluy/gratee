import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface LoadingOverlayProps {
  ready: boolean;
  progress: number;
  stage: string;
  webglError: string | null;
  contextLost: boolean;
  onRetryLowQuality: () => void;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  ready,
  progress,
  stage,
  webglError,
  contextLost,
  onRetryLowQuality,
}) => {
  if (webglError) {
    return (
      <div
        role="alert"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0c12]/96 p-6 text-center"
      >
        <div className="max-w-md w-full rounded-lg bg-[#16121c] border border-red-500/40 p-6 shadow-2xl space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-950/70 border border-red-500/40 flex items-center justify-center mx-auto text-red-300">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2
              className="text-lg font-bold text-[#e5a93c]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Grafis 3D Tidak Tersedia
            </h2>
            <p className="text-sm text-[#d4cbbd] leading-relaxed">{webglError}</p>
            <p className="text-xs text-[#a89e92] leading-relaxed">
              Pastikan akselerasi perangkat keras (Hardware Acceleration) aktif di browser
              atau tutup tab 3D berat lainnya, lalu muat ulang halaman.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2 rounded-md bg-[#e5a93c] text-[#141118] text-sm font-semibold hover:bg-[#f0bd5e] transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
            <button
              type="button"
              onClick={onRetryLowQuality}
              className="min-h-[44px] px-4 py-2 rounded-md bg-[#231e2b] border border-white/15 text-[#f4ece0] text-sm hover:bg-[#2f2839] transition-colors"
            >
              Mode Grafis Rendah
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (contextLost) {
    return (
      <div
        role="alert"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0c12]/94 p-6 text-center"
      >
        <div className="max-w-md w-full rounded-lg bg-[#16121c] border border-[#e5a93c]/35 p-6 space-y-3 shadow-2xl">
          <h2
            className="text-lg font-semibold text-[#e5a93c]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Koneksi Grafis 3D Terhenti
          </h2>
          <p className="text-sm text-[#d4cbbd] leading-relaxed">
            Driver grafis atau konteks WebGL baru saja disetel ulang oleh browser. Tunggu
            beberapa detik atau muat ulang jika gerbang tidak muncul kembali.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] px-4 py-2 rounded-md bg-[#e5a93c] text-[#141118] text-sm font-semibold hover:bg-[#f0bd5e] transition-colors inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  if (ready) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0c12]/96 p-6"
    >
      <div className="max-w-sm w-full rounded-lg bg-[#16121c] border border-[#e5a93c]/30 p-6 space-y-4 shadow-2xl text-center">
        <div
          className="text-xl font-bold tracking-[0.12em] text-[#e5a93c]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          THE GATEKEEPER
        </div>
        <p className="text-sm text-[#d4cbbd]">{stage}</p>
        <div
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progres memuat gerbang kerajaan"
          className="w-full h-2.5 rounded-full bg-[#241e2c] overflow-hidden border border-white/10"
        >
          <div
            className="h-full bg-[#e5a93c] transition-all duration-200"
            style={{ width: `${Math.min(100, Math.max(8, progress))}%` }}
          />
        </div>
        <div className="text-xs font-mono tabular-nums text-[#a89e92]">
          {Math.round(progress)}% · Menyiapkan Gerbang Kerajaan 3D
        </div>
      </div>
    </div>
  );
};
