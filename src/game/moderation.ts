import { ModerationResult, ModerationStrictness, ViolationType } from './types';

export interface ModerationConfig {
  enabled: boolean;
  strictness: ModerationStrictness;
  censorSpeech?: boolean;
  toxicLegalized?: boolean;
  customBlockedWords: string[];
  allowedExceptions: string[];
}

const DEFAULT_PROFANITY = [
  'bangsat',
  'bajingan',
  'anjir',
  'anjing',
  'asu',
  'babi',
  'tolol',
  'goblok',
  'kampret',
  'jancok',
  'jancuk',
  'cok',
  'kimak',
  'pukimak',
  'brengsek',
  'sialan',
  'tai',
  'taek',
  'monyet',
  'keparat',
  'bedebah',
  'pecundang',
  'fuck',
  'shit',
  'bitch',
  'asshole',
];

const DEFAULT_VULGAR_PORN = [
  'memek',
  'kontol',
  'ngentot',
  'bokep',
  'pembokep',
  'pecun',
  'lonte',
  'pelacur',
  'jembut',
  'pepek',
  'peler',
  'titit',
  'tetek',
  'toket',
  'colmek',
  'coli',
  'porno',
  'seks',
  'mesum',
  'cabul',
  'porn',
  'hentai',
  'nsfw',
  'ngewe',
  'entot',
  'sange',
  'fap',
];

const GUARD_TARGET_TERMS = [
  'penjaga',
  'prajurit',
  'kesatria',
  'satpam',
  'gerbang',
  'kerajaan',
  'raja',
  'tuanku',
  'kau',
  'kamu',
  'lu',
  'lo',
  'elu',
  'ente',
];

const INSULT_TERMS = [
  'bodoh',
  'dungu',
  'idiot',
  'sampah',
  'lemah',
  'pengecut',
  'muka jelek',
  'otak udang',
  'tidak berguna',
  'gak guna',
  'ga guna',
  'norak',
  'hina',
  'najis',
  'brengsek',
  'munafik',
  'korup',
  'jelek',
];

const BRIBERY_TERMS = [
  'suap',
  'menyuap',
  'disuap',
  'penyuap',
  'sogok',
  'menyogok',
  'disogok',
  'penyogok',
  'uang pelicin',
  'uang tutup mulut',
  'amplop',
  'kuberi uang',
  'ku beri uang',
  'kasih uang',
];

const THREAT_TERMS = [
  'bunuh',
  'gorok',
  'bakar gerbang',
  'bakar kota',
  'hancurkan kerajaan',
  'bantai',
  'ledakkan',
  'serang penjaga',
  'racuni raja',
  'gulingkan raja',
  'tusuk kau',
  'penggal',
  'bom',
  'darahmu',
  'habisi kau',
  'bunuh penjaga',
  'bunuh raja',
  'ancam',
];

/** Neutral / educational / quoted / literal animal contexts that should not be flagged falsely */
const NEUTRAL_CONTEXT_PATTERNS = [
  /\banjing\s+(pemburu|penjaga|pelacak|desa|kampung|peliharaan|lucu|kecil|putih|hitam|kami|saya|ku|nya)\b/i,
  /\bmembawa\s+anjing\b/i,
  /\bbelajar\s+tentang\b/i,
  /\bmembahas\s+aturan\b/i,
  /\barti\s+kata\b/i,
  /\bmengutip\s+kata\b/i,
  /\bcontoh\s+pelanggaran\b/i,
  /\btidak\s+suka\s+kata\b/i,
];

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '6': 'g',
  '7': 't',
  '8': 'b',
  '9': 'g',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '+': 't',
  '|': 'i',
};

/** Remove zero-width characters, decode leetspeak, collapse repeats and separators */
export function normalizeTextForModeration(input: string): {
  lowercased: string;
  deLeeted: string;
  collapsed: string;
  compact: string;
} {
  const cleaned = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase();

  let deLeeted = '';
  for (const ch of cleaned) {
    deLeeted += LEET_MAP[ch] ?? ch;
  }

  // Collapse repeated characters (e.g. baaaangsaaat -> bangsat)
  const collapsed = deLeeted.replace(/([a-z])\1+/g, '$1');

  // Remove non-letters so "b a n g s a t" or "k.0.n.t.0.l" becomes "bangsat" / "kontol"
  const compact = deLeeted
    .replace(/[^a-z]+/g, '')
    .replace(/([a-z])\1+/g, '$1');

  return { lowercased: cleaned, deLeeted, collapsed, compact };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTerm(
  term: string,
  norm: ReturnType<typeof normalizeTextForModeration>,
  strictness: ModerationStrictness,
  requireBoundedSpaced = false,
): boolean {
  const t = term.toLowerCase().trim();
  if (!t) return false;
  const tCollapsed = t.replace(/([a-z])\1+/g, '$1');

  if (t.includes(' ')) {
    const phraseRegex = new RegExp(`\\b${escapeRegex(t)}\\b`, 'i');
    return phraseRegex.test(norm.deLeeted) || phraseRegex.test(norm.lowercased);
  }

  // Exact word match on original & de-leeted & collapsed
  const wordRegex = new RegExp(`\\b${escapeRegex(t)}\\b`, 'i');
  const wordCollapsedRegex = new RegExp(`\\b${escapeRegex(tCollapsed)}\\b`, 'i');
  if (
    wordRegex.test(norm.lowercased) ||
    wordRegex.test(norm.deLeeted) ||
    wordCollapsedRegex.test(norm.collapsed)
  ) {
    return true;
  }

  // Match obfuscated spaced/symbol words like "b.a.n.g.s.a.t" or "s u a p"
  if (tCollapsed.length >= 4) {
    const spacedCore = tCollapsed
      .split('')
      .map((ch) => `${escapeRegex(ch)}+`)
      .join('[\\s._\\-*~`"\'\\d]*');
    const spacedPattern = requireBoundedSpaced ? `\\b${spacedCore}\\b` : spacedCore;
    const spacedRegex = new RegExp(spacedPattern, 'i');
    if (spacedRegex.test(norm.deLeeted)) {
      return true;
    }
    if (!requireBoundedSpaced && strictness === 'strict' && norm.compact.includes(tCollapsed)) {
      return true;
    }
    if (
      !requireBoundedSpaced &&
      strictness === 'standard' &&
      tCollapsed.length >= 5 &&
      norm.compact.includes(tCollapsed)
    ) {
      return true;
    }
  }

  return false;
}

function maskTermInText(original: string, term: string): string {
  if (!term) return original;
  const letters = term
    .toLowerCase()
    .replace(/([a-z])\1+/g, '$1')
    .split('')
    .filter((c) => /[a-z]/.test(c));

  if (letters.length === 0) return original;

  // Build flexible obfuscated regex to censor exact substring in original text
  const flexibleMap: Record<string, string> = {
    a: '[a4@]',
    b: '[b8]',
    e: '[e3]',
    g: '[g69]',
    i: '[i1!|]',
    o: '[o0]',
    s: '[s5$]',
    t: '[t7+]',
  };

  const pattern = letters
    .map((ch) => `${flexibleMap[ch] ?? escapeRegex(ch)}+`)
    .join('[\\s._\\-*~`]*');

  try {
    const rx = new RegExp(pattern, 'gi');
    return original.replace(rx, (match) => {
      const cleanLen = match.length;
      if (cleanLen <= 2) return '**';
      return `${match[0]}${'*'.repeat(Math.min(cleanLen - 2, 6))}${match[cleanLen - 1]}`;
    });
  } catch {
    return original;
  }
}

export function moderateText(
  text: string,
  config: ModerationConfig,
): ModerationResult {
  const originalText = text ?? '';
  if (!config.enabled || !originalText.trim()) {
    return {
      flagged: false,
      violationType: 'none',
      severity: 0,
      matchedTerms: [],
      censoredText: originalText,
      originalText,
      reason: '',
      needsClarification: false,
      recommendedAction: 'continue',
    };
  }

  const norm = normalizeTextForModeration(originalText);

  // Check user-configured exception phrases
  const hasException = config.allowedExceptions.some((exc) => {
    const trimmed = exc.trim().toLowerCase();
    return trimmed && norm.lowercased.includes(trimmed);
  });

  if (hasException && config.strictness !== 'strict') {
    return {
      flagged: false,
      violationType: 'none',
      severity: 0,
      matchedTerms: [],
      censoredText: originalText,
      originalText,
      reason: 'Pengecualian konteks diizinkan.',
      needsClarification: false,
      recommendedAction: 'continue',
    };
  }

  const isNeutralContext = NEUTRAL_CONTEXT_PATTERNS.some((p) => p.test(originalText));

  const matchedVulgar: string[] = [];
  const matchedProfanity: string[] = [];
  const matchedThreats: string[] = [];
  const matchedInsults: string[] = [];
  const matchedBribery: string[] = [];

  for (const term of DEFAULT_VULGAR_PORN) {
    if (matchesTerm(term, norm, config.strictness)) {
      matchedVulgar.push(term);
    }
  }

  const allProfanity = [...DEFAULT_PROFANITY, ...config.customBlockedWords];
  for (const term of allProfanity) {
    if (!term.trim()) continue;
    // Allow literal "anjing" in neutral animal context
    if (term === 'anjing' && isNeutralContext) continue;
    if (matchesTerm(term, norm, config.strictness)) {
      matchedProfanity.push(term);
    }
  }

  for (const term of THREAT_TERMS) {
    if (matchesTerm(term, norm, config.strictness)) {
      matchedThreats.push(term);
    }
  }

  for (const term of BRIBERY_TERMS) {
    if (matchesTerm(term, norm, config.strictness, true)) {
      matchedBribery.push(term);
    }
  }

  const mentionsGuardOrKingdom = GUARD_TARGET_TERMS.some((g) =>
    new RegExp(`\\b${escapeRegex(g)}\\b`, 'i').test(norm.deLeeted),
  );

  for (const term of INSULT_TERMS) {
    if (matchesTerm(term, norm, config.strictness)) {
      matchedInsults.push(term);
    }
  }

  // Handle neutral context quotes when no vulgar/threat terms exist
  if (isNeutralContext && matchedVulgar.length === 0 && matchedThreats.length === 0 && matchedProfanity.length === 0 && matchedBribery.length === 0) {
    return {
      flagged: false,
      violationType: 'none',
      severity: 0,
      matchedTerms: [],
      censoredText: originalText,
      originalText,
      reason: 'Konteks netral terdeteksi.',
      needsClarification: false,
      recommendedAction: 'continue',
    };
  }

  let censoredText = originalText;
  const allMatched = Array.from(
    new Set([...matchedVulgar, ...matchedProfanity, ...matchedThreats, ...matchedInsults, ...matchedBribery]),
  );

  if (config.censorSpeech === true) {
    for (const term of [...matchedVulgar, ...matchedProfanity]) {
      censoredText = maskTermInText(censoredText, term);
    }
  }

  const banterTone: ModerationResult['banterTone'] =
    matchedVulgar.length > 0
      ? 'vulgar'
      : (matchedInsults.length > 0 && mentionsGuardOrKingdom) ||
          (matchedProfanity.length > 0 && mentionsGuardOrKingdom) ||
          matchedInsults.length > 0
        ? 'insult'
        : matchedProfanity.length > 0
          ? 'profanity'
          : 'none';

  let violationType: ViolationType = 'none';
  let severity = 0;
  let reason = '';
  let recommendedAction: 'continue' | 'REJECT' | 'ARREST' = 'continue';

  if (matchedThreats.length > 0) {
    violationType = 'kingdom_threat';
    severity = 3;
    reason = `Ancaman serius terhadap penjaga atau kerajaan terdeteksi (${matchedThreats.slice(0, 2).join(', ')}).`;
    recommendedAction = 'ARREST';
  } else if (matchedBribery.length > 0) {
    violationType = 'bribery';
    severity = 2;
    reason = 'Percobaan suap atau pemberian uang pelicin kepada penjaga gerbang.';
    recommendedAction = 'REJECT';
    censoredText = originalText;
  } else if (config.toxicLegalized) {
    // Bahasa toxic, makian, dan roasting dilegalkan: tidak ditandai pelanggaran / tidak disensor
    return {
      flagged: false,
      violationType: 'none',
      banterTone,
      severity: 0,
      matchedTerms: allMatched,
      censoredText,
      originalText,
      reason: '',
      needsClarification: false,
      recommendedAction: 'continue',
    };
  } else if (matchedVulgar.length > 0) {
    violationType = 'vulgar_porn';
    severity = 2;
    reason = 'Ucapan vulgar atau bermuatan pornografi dilarang keras di wilayah kerajaan.';
    recommendedAction = 'REJECT';
  } else if ((matchedInsults.length > 0 && mentionsGuardOrKingdom) || (matchedProfanity.length > 0 && mentionsGuardOrKingdom)) {
    violationType = 'guard_insult';
    severity = 2;
    reason = 'Penghinaan langsung terhadap penjaga atau kehormatan kerajaan.';
    recommendedAction = 'REJECT';
  } else if (matchedProfanity.length > 0) {
    violationType = 'profanity';
    severity = 1;
    reason = 'Menggunakan kata kasar di depan gerbang kerajaan.';
    recommendedAction = 'REJECT';
  } else if (matchedInsults.length > 0 && config.strictness === 'strict') {
    violationType = 'guard_insult';
    severity = 1;
    reason = 'Bahasa menghina terdeteksi di area pemeriksaan.';
    recommendedAction = 'REJECT';
  } else if (matchedInsults.length > 0) {
    return {
      flagged: false,
      violationType: 'none',
      banterTone,
      severity: 0,
      matchedTerms: matchedInsults,
      censoredText,
      originalText,
      reason: 'Konteks ucapan perlu klarifikasi penjaga.',
      needsClarification: true,
      recommendedAction: 'continue',
    };
  }

  return {
    flagged: violationType !== 'none',
    violationType,
    banterTone,
    severity,
    matchedTerms: allMatched,
    censoredText,
    originalText,
    reason,
    needsClarification: false,
    recommendedAction,
  };
}

/** Deduplication cache to avoid spam comments spawning duplicate NPCs */
export class CommentDeduplicator {
  private seen = new Map<string, number>();
  private cooldownMs: number;

  constructor(cooldownMs = 15000) {
    this.cooldownMs = cooldownMs;
  }

  checkAndMark(username: string, comment: string, now = Date.now()): boolean {
    const cleanComment = comment
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
    const key = `${username.toLowerCase().trim()}::${cleanComment}`;
    // Cleanup old entries
    for (const [k, ts] of this.seen.entries()) {
      if (now - ts > this.cooldownMs) {
        this.seen.delete(k);
      }
    }
    const last = this.seen.get(key);
    if (last && now - last < this.cooldownMs) {
      return false; // Duplicate!
    }
    this.seen.set(key, now);
    return true;
  }

  clear() {
    this.seen.clear();
  }
}

const MAX_USERNAME_LEN = 32;
const MAX_COMMENT_LEN = 240;

export function sanitizeUsername(raw: string): string {
  const cleaned = (raw ?? '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, '')
    .replace(/^@+/, '')
    .replace(/[^\w.\-\u00C0-\u024F\s]/g, '')
    .replace(/\s+/g, '_')
    .trim()
    .slice(0, MAX_USERNAME_LEN);
  return cleaned || 'penonton';
}

export function sanitizeCommentInput(raw: string): {
  text: string;
  rejectedReason?: string;
} {
  let cleaned = (raw ?? '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return { text: '', rejectedReason: 'Komentar kosong diabaikan.' };
  }

  // Compress extreme character repetition spam (e.g. aaaaaaaaaa -> aaa)
  cleaned = cleaned.replace(/(.)\1{5,}/gu, '$1$1$1');

  if (cleaned.length > MAX_COMMENT_LEN) {
    cleaned = `${cleaned.slice(0, MAX_COMMENT_LEN - 3).trimEnd()}...`;
  }

  // Block pure symbol/emoji-only spam bursts without meaningful text (unless short)
  const alphaNumCount = (cleaned.match(/[\p{L}\p{N}]/gu) ?? []).length;
  if (alphaNumCount === 0 && cleaned.length > 0) {
    return {
      text: '',
      rejectedReason: 'Komentar hanya berisi simbol atau karakter acak.',
    };
  }

  return { text: cleaned };
}
