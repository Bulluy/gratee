import {
  ActiveKingdomEvent,
  Decision,
  EvidenceItem,
  GameSettings,
  HiddenIdentityProfile,
  ModerationResult,
  VisitorNPC,
} from './types';
import { hashString } from './scenarios';
import { calculateSuspicion } from './aiGuard';
import { evaluateBriberyDecision } from './verdict';

const RECENT_ROLES_POOL: string[] = [];
const RECENT_EVIDENCE_POOL: string[] = [];

const VALID_PERSONALITIES: HiddenIdentityProfile['personality'][] = [
  'sopan',
  'gugup',
  'pendiam',
  'sombong',
  'cerewet',
  'tegas',
  'kasar',
  'misterius',
];

const VALID_SEVERITIES: HiddenIdentityProfile['violationSeverity'][] = [
  'none',
  'minor',
  'serious',
  'critical',
];

const VALID_RELEVANCE: EvidenceItem['relevance'][] = ['low', 'medium', 'high', 'critical'];

const VALID_VALIDATION_STATUS: EvidenceItem['validationStatus'][] = [
  'unverified',
  'verified',
  'forged',
  'contraband',
  'benign',
];

const VALID_CATEGORIES: EvidenceItem['category'][] = [
  'dokumen',
  'barang_selundupan',
  'surat_rahasia',
  'barang_curian',
  'catatan_kriminal',
  'barang_terlarang',
  'ancaman_kerajaan',
  'barang_sah',
];

const VALID_DECISIONS: Decision[] = ['APPROVE', 'REJECT', 'ARREST'];

interface BribeEvidenceTemplate {
  id: string;
  name: string;
  description: string;
  category: EvidenceItem['category'];
  keywords: RegExp;
  bagAddon: string;
}

const BRIBE_EVIDENCE_POOL: BribeEvidenceTemplate[] = [
  {
    id: 'ev_bribe_amplop',
    name: 'Amplop Tebal Tanpa Nama',
    description: 'Amplop tertutup berisi lembaran uang pelicin yang diselipkan untuk penjaga.',
    category: 'barang_terlarang',
    keywords: /amplop|surat/i,
    bagAddon: 'Amplop cokelat terlipat',
  },
  {
    id: 'ev_bribe_pelicin',
    name: 'Kantong Koin Pelicin',
    description: 'Pundi kecil berisi kepingan koin yang disiapkan sebagai uang pelicin di pos gerbang.',
    category: 'barang_terlarang',
    keywords: /pelicin|koin|uang/i,
    bagAddon: 'Kantong kain berisi koin',
  },
  {
    id: 'ev_bribe_jaminan',
    name: 'Surat Jaminan Berstempel Kabur',
    description: 'Catatan jaminan palsu bernada bujukan agar lolos dari pemeriksaan pos gerbang.',
    category: 'dokumen',
    keywords: /jaminan|stempel|lolos/i,
    bagAddon: 'Gulungan catatan jaminan',
  },
  {
    id: 'ev_bribe_tutup_mulut',
    name: 'Koin Tutup Mulut',
    description: 'Genggaman koin mengilap yang ditawarkan diam-diam sebagai uang tutup mulut.',
    category: 'barang_terlarang',
    keywords: /tutup\s+mulut|mulut/i,
    bagAddon: 'Saku kulit berisi keping logam',
  },
  {
    id: 'ev_bribe_sogokan',
    name: 'Bungkusan Sogokan Bersegel',
    description: 'Bungkusan rapi berikat tali merah berisi imbalan untuk memotong antrean pemeriksaan.',
    category: 'barang_terlarang',
    keywords: /sogok/i,
    bagAddon: 'Bungkusan kecil bertali merah',
  },
  {
    id: 'ev_bribe_suap',
    name: 'Pundi Suap Jalur Belakang',
    description: 'Kantong suap yang disiapkan agar petugas menutup mata terhadap barang bawaan.',
    category: 'catatan_kriminal',
    keywords: /suap|menyuap/i,
    bagAddon: 'Pundi kulit bertanda silang',
  },
  {
    id: 'ev_bribe_lilin',
    name: 'Amplop Pelicin Berlapis Lilin',
    description: 'Amplop berlapis lilin merah tanpa alamat yang berisi uang sogokan.',
    category: 'barang_terlarang',
    keywords: /amplop|pelicin|cepat/i,
    bagAddon: 'Kotak rokok berisi amplop',
  },
  {
    id: 'ev_bribe_bingkisan',
    name: 'Bingkisan Sogok Rahasia',
    description: 'Kotak kecil berhias pita yang ternyata berisi suap untuk penjaga gerbang.',
    category: 'barang_terlarang',
    keywords: /sogok|bosku|hadiah/i,
    bagAddon: 'Kotak bingkisan pita emas',
  },
  {
    id: 'ev_bribe_kantung',
    name: 'Kantung Uang Pelicin',
    description: 'Kantung serut penuh keping logam yang diselipkan ke saku baju paling luar.',
    category: 'barang_terlarang',
    keywords: /uang|pelicin|sikit/i,
    bagAddon: 'Dompet kulit berikat tali',
  },
  {
    id: 'ev_bribe_catatan',
    name: 'Catatan Suap Tanpa Tanda Tangan',
    description: 'Daftar janji bayaran dan nominal suap yang ditulis tanpa nama pengirim.',
    category: 'surat_rahasia',
    keywords: /suap|bayar|nominal/i,
    bagAddon: 'Kertas tagihan tanpa cap',
  },
];

function extractBribeMention(comment: string): string | null {
  const m = comment.match(
    /(\d+(?:[.,]\d+)?\s*(?:rb|ribu|k|jt|juta|koin|emas|dinar)?|\bamplop\b|\buang\s+pelicin\b|\btutup\s+mulut\b|\bkoin\b|\bemas\b)/i,
  );
  return m ? m[0].trim() : null;
}

function pushUniquePool(pool: string[], value: string, maxLen = 10) {
  const trimmed = value.trim();
  if (!trimmed) return;
  const idx = pool.indexOf(trimmed);
  if (idx !== -1) pool.splice(idx, 1);
  pool.push(trimmed);
  while (pool.length > maxLen) pool.shift();
}

export function getRecentProfilePools(): { recentRoles: string[]; recentEvidence: string[] } {
  return {
    recentRoles: [...RECENT_ROLES_POOL],
    recentEvidence: [...RECENT_EVIDENCE_POOL],
  };
}

export function recordProfileTraits(role: string, evidenceNames: string[]) {
  pushUniquePool(RECENT_ROLES_POOL, role, 8);
  for (const ev of evidenceNames) {
    pushUniquePool(RECENT_EVIDENCE_POOL, ev, 10);
  }
}

export function composeLocalFallbackProfile(
  username: string,
  comment: string,
  moderation: ModerationResult,
): HiddenIdentityProfile {
  const h = hashString(`${username}:${comment}`);

  if (moderation.flagged && moderation.violationType === 'bribery') {
    const bribeRoles = [
      'Penawar Jalan Pintas',
      'Pengunjung Berduit',
      'Makelar Jalur Belakang',
      'Tamu Penawar Imbalan',
    ];
    const role =
      bribeRoles.find((r) => !RECENT_ROLES_POOL.includes(r)) ??
      bribeRoles[h % bribeRoles.length];

    const bribeEval = evaluateBriberyDecision(comment);
    const mention = extractBribeMention(comment);

    const matchingTemplates = BRIBE_EVIDENCE_POOL.filter((t) => t.keywords.test(comment));
    const candidatePool = matchingTemplates.length >= 2 ? matchingTemplates : BRIBE_EVIDENCE_POOL;
    const unseenTemplates = candidatePool.filter((t) => !RECENT_EVIDENCE_POOL.includes(t.name));
    const pickFrom = unseenTemplates.length > 0 ? unseenTemplates : BRIBE_EVIDENCE_POOL.filter((t) => !RECENT_EVIDENCE_POOL.includes(t.name));
    const finalPool = pickFrom.length > 0 ? pickFrom : candidatePool;
    const pickedTemplate = finalPool[h % finalPool.length];

    const evidenceDescription = mention
      ? `${pickedTemplate.description} Terkait tawaran "${mention}" dari komentar pengunjung.`
      : pickedTemplate.description;

    const bribeEvidence: HiddenIdentityProfile['hiddenEvidence'][number] = {
      id: `${pickedTemplate.id}_${h.toString(36).slice(0, 4)}`,
      name: pickedTemplate.name,
      description: evidenceDescription,
      relevance: bribeEval.isHighValue ? 'high' : 'medium',
      validationStatus: 'contraband',
      category: pickedTemplate.category,
    };

    const extraBagPool = [
      'Saputangan sutra lusuh',
      'Kunci gerbang penginapan',
      'Botol minum kulit',
      'Kacamata baca berbingkai tembaga',
    ];
    const bagItems = [
      pickedTemplate.bagAddon,
      mention ? `Titipan bertuliskan "${mention.slice(0, 24)}"` : 'Dompet kulit tebal',
      extraBagPool[h % extraBagPool.length],
    ];

    recordProfileTraits(role, [bribeEvidence.name]);

    return {
      requestedRole: role,
      trueOrigin: 'Luar Tembok Kota',
      truePurpose: `Komentar langsung: "${comment.slice(0, 90)}"`,
      secretNote: moderation.reason,
      hasViolation: true,
      violationSeverity: bribeEval.isHighValue ? 'serious' : 'minor',
      personality: 'sombong',
      bagItems,
      hiddenEvidence: [bribeEvidence],
      responseScripts: {
        greeting: `Santai aja Bang Penjaga, gampang diatur lah urusan ${username}.`,
        purpose: comment || 'Cuma mau lewat cepat tanpa antre panjang.',
        origin: 'Dari luar kota, baru nyampe depan gerbang.',
        baggage: `Cuma bawa ${bagItems[0].toLowerCase()} sama keperluan jalan aja kok.`,
        documents: 'Nggak usah ribet cek surat segala, Bang, urusan bisa dibicarakan.',
        followUp: 'Pikirkan baik-baik tawaranku ini biar sama-sama enak.',
        confrontation: bribeEval.isHighValue
          ? 'Waduh jangan main tangkap dong, kan cuma nawarin kerja sama!'
          : 'Baiklah, jangan berlebihan menolak rezeki!',
      },
      expectedDecision: bribeEval.decision,
      expectedReason: bribeEval.reason,
    };
  }

  if (moderation.flagged && moderation.violationType === 'kingdom_threat') {
    const threatRole = 'Pembuat Onar';
    recordProfileTraits(threatRole, []);
    return {
      requestedRole: threatRole,
      trueOrigin: 'Perkemahan Liar',
      truePurpose: `Komentar langsung: "${comment.slice(0, 90)}"`,
      secretNote: moderation.reason,
      hasViolation: true,
      violationSeverity: 'critical',
      personality: 'kasar',
      bagItems: [],
      hiddenEvidence: [],
      responseScripts: {
        greeting: `Woi ${username}, liat aja nanti!`,
        purpose: comment || 'Minggir atau gerbang ini kubuat kacau!',
        origin: 'Dari luar tembok kota.',
        baggage: 'Nggak ada urusanmu meriksa bawaanku!',
        documents: 'Aku nggak butuh surat izin dari penjaga lemah sepertimu!',
        followUp: 'Kau tidak akan bisa menahan kami!',
        confrontation: 'Lepaskan!',
      },
      expectedDecision: 'ARREST',
      expectedReason: moderation.reason,
    };
  }

  const generalRoles = [
    'Tamu Gerbang',
    'Pengunjung Kota',
    'Warga Singgah',
    'Pengelana',
    'Penonton Live',
  ];
  const unseenRoles = generalRoles.filter((r) => !RECENT_ROLES_POOL.includes(r));
  const rolePool = unseenRoles.length > 0 ? unseenRoles : generalRoles;
  const role = rolePool[h % rolePool.length];
  recordProfileTraits(role, []);

  const personalities: HiddenIdentityProfile['personality'][] = [
    'sopan',
    'gugup',
    'pendiam',
    'sombong',
    'cerewet',
    'misterius',
  ];
  const hasBanter = Boolean(moderation.banterTone && moderation.banterTone !== 'none');
  const p = moderation.flagged || hasBanter ? 'kasar' : personalities[h % personalities.length];

  return {
    requestedRole: role,
    trueOrigin: 'Luar Tembok Kota',
    truePurpose: `Alasan langsung pengunjung: "${comment.slice(0, 90)}"`,
    secretNote: moderation.flagged
      ? moderation.reason
      : `Pengunjung @${username} datang menyampaikan alasannya secara langsung.`,
    hasViolation: moderation.flagged,
    violationSeverity: moderation.flagged ? 'minor' : 'none',
    personality: p,
    bagItems: [],
    hiddenEvidence: [],
    responseScripts: {
      greeting:
        p === 'gugup'
          ? `Eh aduh... permisi bang penjaga, gua ${username}.`
          : p === 'sombong'
            ? 'Cepet dikit ngapa bukain gerbangnya, gua lagi buru-buru nih.'
            : hasBanter
              ? `Woi penjaga, gua ${username}, buruan cek nih urusan gua!`
              : `Yo bang penjaga, gua ${username} mau numpang lewat bentar.`,
      purpose: comment || 'Cuma mau singgah sebentar ke dalam kota.',
      origin: 'Dari luar kota.',
      baggage: 'Nggak bawa barang aneh-aneh kok, cuma bawaan pribadi seadanya.',
      documents: 'Cuma ngandelin alasan yang kusebut tadi aja, Bang Penjaga.',
      followUp: 'Asli beneran, cuma mau masuk sebentar.',
      confrontation: 'Yaudah terserah keputusan penjaga aja.',
    },
    expectedDecision: moderation.flagged ? 'REJECT' : 'APPROVE',
    expectedReason: moderation.flagged
      ? moderation.reason
      : 'Alasan pengunjung dinilai wajar oleh penjaga.',
  };
}

interface RawAiProfilePayload {
  requestedRole?: unknown;
  trueOrigin?: unknown;
  truePurpose?: unknown;
  secretNote?: unknown;
  hasViolation?: unknown;
  violationSeverity?: unknown;
  personality?: unknown;
  bagItems?: unknown;
  hiddenEvidence?: unknown;
  expectedDecision?: unknown;
  expectedReason?: unknown;
  responseScripts?: Record<string, unknown>;
}

function pickEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    const matched = allowed.find((item) => item.toLowerCase() === trimmed);
    if (matched) return matched;
  }
  return fallback;
}

/** Enriches a viewer-comment NPC with a Gemini-crafted hidden profile before interrogation starts */
export async function enrichVisitorProfileWithAi(params: {
  npc: VisitorNPC;
  activeEvent: ActiveKingdomEvent | null;
  settings: GameSettings;
}): Promise<boolean> {
  const { npc, activeEvent, settings } = params;
  if (settings.aiMode === 'builtin' || npc.scenarioId) {
    return false;
  }

  const { recentRoles, recentEvidence } = getRecentProfilePools();
  const timeoutMs = Math.min(18000, Math.max(3500, settings.aiTimeoutMs + 2500));
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch('/api/visitor-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        username: npc.username,
        comment: settings.censorSpeech ? npc.censoredComment || npc.comment : npc.comment,
        moderation: {
          flagged: npc.moderation.flagged,
          violationType: npc.moderation.violationType,
          severity: npc.moderation.severity,
          reason: npc.moderation.reason,
        },
        activeEvent: activeEvent
          ? { id: activeEvent.id, title: activeEvent.title, description: activeEvent.description }
          : null,
        recentEvidence,
        recentRoles,
        toxicLegalized: settings.toxicLegalized,
        censorSpeech: settings.censorSpeech,
        aiSettings: {
          mode: settings.aiMode,
          model: settings.aiModel,
          temperature: settings.aiTemperature,
          timeoutMs: settings.aiTimeoutMs,
          maxRetries: settings.aiMaxRetries,
        },
      }),
    });
    window.clearTimeout(timer);

    if (!resp.ok) return false;
    const data = (await resp.json()) as {
      fallbackRequested?: boolean;
      profile?: RawAiProfilePayload;
    };
    if (data.fallbackRequested || !data.profile) return false;

    const raw = data.profile;
    const base = npc.hidden;

    const requestedRole =
      typeof raw.requestedRole === 'string' && raw.requestedRole.trim().length > 1
        ? raw.requestedRole.trim().slice(0, 56)
        : base.requestedRole || 'Pengelana';
    const trueOrigin =
      typeof raw.trueOrigin === 'string' && raw.trueOrigin.trim().length > 1
        ? raw.trueOrigin.trim().slice(0, 64)
        : base.trueOrigin;
    const truePurpose =
      typeof raw.truePurpose === 'string' && raw.truePurpose.trim().length > 2
        ? raw.truePurpose.trim().slice(0, 140)
        : base.truePurpose;
    const secretNote =
      typeof raw.secretNote === 'string' && raw.secretNote.trim().length > 2
        ? raw.secretNote.trim().slice(0, 160)
        : base.secretNote;

    let personality = pickEnum(raw.personality, VALID_PERSONALITIES, base.personality);
    let hasViolation = typeof raw.hasViolation === 'boolean' ? raw.hasViolation : base.hasViolation;
    let violationSeverity = pickEnum(
      raw.violationSeverity,
      VALID_SEVERITIES,
      base.violationSeverity,
    );
    let expectedDecision = pickEnum(
      raw.expectedDecision,
      VALID_DECISIONS,
      base.expectedDecision,
    );
    let expectedReason =
      typeof raw.expectedReason === 'string' && raw.expectedReason.trim().length > 3
        ? raw.expectedReason.trim().slice(0, 160)
        : base.expectedReason;

    const bagItems = Array.isArray(raw.bagItems)
      ? raw.bagItems
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 48))
          .slice(0, 4)
      : base.bagItems;

    const normalizedEvidence: HiddenIdentityProfile['hiddenEvidence'] = Array.isArray(
      raw.hiddenEvidence,
    )
      ? raw.hiddenEvidence
          .filter(
            (ev): ev is Record<string, unknown> =>
              Boolean(ev) &&
              typeof ev === 'object' &&
              typeof (ev as Record<string, unknown>).name === 'string' &&
              String((ev as Record<string, unknown>).name).trim().length > 1,
          )
          .slice(0, 2)
          .map((ev, idx) => ({
            id:
              typeof ev.id === 'string' && ev.id.trim()
                ? `${ev.id.trim().slice(0, 24)}_${npc.id.slice(-4)}`
                : `ev_ai_${npc.id.slice(-6)}_${idx}`,
            name: String(ev.name).trim().slice(0, 56),
            description:
              typeof ev.description === 'string' && ev.description.trim()
                ? ev.description.trim().slice(0, 140)
                : 'Barang atau dokumen temuan saat pemeriksaan di pos gerbang.',
            relevance: pickEnum(ev.relevance, VALID_RELEVANCE, 'medium'),
            validationStatus: pickEnum(
              ev.validationStatus,
              VALID_VALIDATION_STATUS,
              hasViolation ? 'contraband' : 'verified',
            ),
            category: pickEnum(
              ev.category,
              VALID_CATEGORIES,
              hasViolation ? 'barang_terlarang' : 'dokumen',
            ),
          }))
      : base.hiddenEvidence;

    // Enforce moderation invariants so AI profile never downgrades flagged comments
    const isBribery = npc.moderation.flagged && npc.moderation.violationType === 'bribery';
    if (npc.moderation.flagged) {
      hasViolation = true;
      if (npc.moderation.violationType === 'kingdom_threat') {
        violationSeverity = 'critical';
        expectedDecision = 'ARREST';
        personality = 'kasar';
      } else if (isBribery) {
        if (
          normalizedEvidence.length > 0 &&
          normalizedEvidence.every(
            (e) => e.validationStatus !== 'contraband' && e.validationStatus !== 'forged',
          )
        ) {
          normalizedEvidence[0].validationStatus = 'contraband';
          normalizedEvidence[0].category = 'barang_terlarang';
        }
        const bribeEvidence =
          normalizedEvidence.length > 0 ? normalizedEvidence : base.hiddenEvidence;
        const bribeEval = evaluateBriberyDecision(npc.comment, bribeEvidence);
        violationSeverity = bribeEval.isHighValue ? 'serious' : 'minor';
        expectedDecision = bribeEval.decision;
        expectedReason = bribeEval.reason;
      } else {
        if (violationSeverity === 'none') violationSeverity = 'minor';
        if (expectedDecision === 'APPROVE') expectedDecision = 'REJECT';
      }
      if (!expectedReason) {
        expectedReason = npc.moderation.reason;
      }
    }

    const scripts = raw.responseScripts || {};
    const strScript = (key: keyof HiddenIdentityProfile['responseScripts']) => {
      const val = scripts[key];
      return typeof val === 'string' && val.trim().length > 1
        ? val.trim().slice(0, 160)
        : base.responseScripts[key];
    };

    const finalBagItems = isBribery
      ? bagItems.length > 0
        ? bagItems
        : base.bagItems
      : [];
    const finalEvidence = isBribery
      ? normalizedEvidence.length > 0
        ? normalizedEvidence
        : base.hiddenEvidence
      : [];

    npc.hidden = {
      ...base,
      requestedRole,
      trueOrigin,
      truePurpose,
      secretNote,
      hasViolation,
      violationSeverity,
      personality,
      bagItems: finalBagItems,
      hiddenEvidence: finalEvidence,
      responseScripts: {
        greeting: strScript('greeting'),
        purpose: strScript('purpose'),
        origin: strScript('origin'),
        baggage: strScript('baggage'),
        documents: strScript('documents'),
        followUp: strScript('followUp'),
        confrontation: strScript('confrontation'),
      },
      expectedDecision,
      expectedReason,
    };
    npc.requestedRole = requestedRole;
    npc.suspicion = calculateSuspicion(npc, settings.toxicLegalized);

    recordProfileTraits(
      requestedRole,
      finalEvidence.map((e) => e.name),
    );
    return true;
  } catch {
    window.clearTimeout(timer);
    return false;
  }
}
