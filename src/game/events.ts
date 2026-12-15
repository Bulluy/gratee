import { ActiveKingdomEvent, KingdomEventId } from './types';

export const KINGDOM_EVENT_TEMPLATES: Record<
  KingdomEventId,
  Omit<ActiveKingdomEvent, 'remainingVisitors'>
> = {
  inspeksi_raja: {
    id: 'inspeksi_raja',
    title: 'Inspeksi Raja',
    description:
      'Utusan istana mengawasi gerbang! Salah meloloskan pelanggar kena penalti Keamanan lebih berat, tangkapan tepat beri bonus.',
  },
  kabut_tebal: {
    id: 'kabut_tebal',
    title: 'Kabut Tebal',
    description:
      'Kabut pekat turun di sekitar tembok kota. Perhatikan alasan dan gerak-gerik pengunjung dengan cermat!',
  },
  festival_kerajaan: {
    id: 'festival_kerajaan',
    title: 'Festival Kerajaan',
    description:
      'Kerajaan merayakan festival panen! Keputusan adil menaikkan Kepercayaan Rakyat lebih cepat.',
  },
  serangan_bandit: {
    id: 'serangan_bandit',
    title: 'Siaga Bandit',
    description:
      'Kawanan bandit mengintai di luar tembok! Menangkap pelanggar memberi bonus Keamanan +4, meloloskan mereka kena penalti -5.',
  },
  kunjungan_pedagang_kaya: {
    id: 'kunjungan_pedagang_kaya',
    title: 'Kafilah Pedagang',
    description:
      'Rombongan pedagang raya menuju pasar kota. Meloloskan warga jujur memberi bonus Kepercayaan +3, salah tolak merugi -4.',
  },
  malam_tanpa_bulan: {
    id: 'malam_tanpa_bulan',
    title: 'Malam Tanpa Bulan',
    description:
      'Langit gelap menyelimuti gerbang dan obor menyala terang. Penangkapan tepat di pos jaga memberi bonus Keamanan +3 & Kepercayaan +2.',
  },
};

export function rollRandomKingdomEvent(excludeId?: KingdomEventId): ActiveKingdomEvent {
  const keys = (Object.keys(KINGDOM_EVENT_TEMPLATES) as KingdomEventId[]).filter(
    (k) => k !== excludeId,
  );
  const chosenKey = keys[Math.floor(Math.random() * keys.length)];
  return {
    ...KINGDOM_EVENT_TEMPLATES[chosenKey],
    remainingVisitors: 3,
  };
}
