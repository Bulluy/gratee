import {
  Decision,
  DialogueEntry,
  EvidenceItem,
  GuardAnimState,
  GuardMood,
  NPCAnimState,
  VisitorNPC,
} from './types';

export type GuardIntent =
  | 'react_to_reason'
  | 'greeting'
  | 'interrogate_question'
  | 'toxic_reaction'
  | 'ask_decision'
  | 'verdict_approve'
  | 'verdict_reject'
  | 'verdict_arrest';

export interface InterrogationStep {
  speaker: 'GUARD' | 'NPC' | 'SYSTEM';
  text: string;
  censoredText: string;
  topic: string;
  phaseLabel: string;
  guardAnim: GuardAnimState;
  npcAnim: NPCAnimState;
  mood?: GuardMood;
  evidenceFound?: EvidenceItem;
  contradictionFound?: string;
  isFinal?: boolean;
  decision?: Decision;
  reason?: string;
  flagged?: boolean;
  aiIntent?: GuardIntent;
}

const recentGuardLines: string[] = [];
const recentPatternIds: string[] = [];

function recordGuardLine(line: string): string {
  recentGuardLines.push(line);
  if (recentGuardLines.length > 20) {
    recentGuardLines.shift();
  }
  return line;
}

interface PatternOption {
  id: string;
  text: string;
}

function pickUniquePattern(options: PatternOption[], recordHistory = true): string {
  const fresh = options.filter((opt) => !recentPatternIds.includes(opt.id));
  const candidates = fresh.length > 0 ? fresh : options;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  if (recordHistory) {
    recentPatternIds.push(chosen.id);
    if (recentPatternIds.length > 18) {
      recentPatternIds.shift();
    }
    return recordGuardLine(chosen.text);
  }
  return chosen.text;
}

/** Extracts the specific insult, threat, or gripe from a toxic comment without repeating raw slurs */
function extractToxicDetail(comment: string, violationType?: string): string {
  const lower = comment.toLowerCase();
  if (/bengong|gak guna|nganggur|lemot/.test(lower)) return 'ngatain gua cuma bengong pegang tombak';
  if (/helm|baju besi|armor/.test(lower)) return 'nyinyirin seragam sama helm penjaga';
  if (/bakar|hangus|api/.test(lower)) return 'ngancem mau bakar gerbang kerajaan';
  if (/tusuk|bunuh|hancur|serang|bantai/.test(lower)) return 'ngancem nyerang penjaga segala';
  if (/antre|lama|cepet|minggir/.test(lower)) return 'teriak-teriak nggak sabaran di antrean';
  if (/tempat|jualan|cari hiburan/.test(lower)) return 'nyari barang mesum di dalam kota';
  if (violationType === 'kingdom_threat') return 'ngancem keamanan gerbang kerajaan';
  if (violationType === 'guard_insult') return 'ngina kehormatan penjaga gerbang';
  if (violationType === 'vulgar_porn') return 'ngomong jorok nggak punya malu';
  return 'maki-maki sembarangan di pos pemeriksaan';
}

/** Extracts a concrete, natural phrase from what the visitor actually said */
function extractReasonTopic(comment: string): string {
  const lower = comment.toLowerCase();
  const topicMatchers: [RegExp, string][] = [
    [/anjing pemburu|anjing pelacak|anjing/, 'bawa anjing peliharaan'],
    [/istana|kerajaan|keren|lihat/, 'pengen liat-liat suasana istana'],
    [/pasar/, 'mau mampir ke pasar'],
    [/saudara|keluarga|bibi|paman|kakek/, 'mau nemuin keluarganya'],
    [/makan|kopi|jajan|istirahat/, 'mau istirahat dan jajan di dalem'],
  ];

  for (const [rx, label] of topicMatchers) {
    if (rx.test(lower)) return label;
  }

  const cleaned = comment
    .replace(/^(permisi|halo|hai|selamat\s+(pagi|siang|sore|malam)|salam\s+sejahtera|eh\.+|min|tuan\s+penjaga|penjaga)[,!\s]*/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length >= 6) {
    const snippet = cleaned.length > 44 ? `${cleaned.slice(0, 42)}...` : cleaned;
    return `soal "${snippet}"`;
  }
  return 'urusan masuk kotanya';
}

/** Composes varied, context-specific, non-repetitive Indonesian dialogue when local fallback is used */
export function composeInformalGuardLine(params: {
  intent: GuardIntent;
  username: string;
  comment: string;
  topic?: string;
  discoveredEvidence?: EvidenceItem[];
  contradictions?: string[];
  violationType?: string;
  banterTone?: string;
  personality?: string;
  decisionMode?: string;
  toxicLegalized?: boolean;
  recordHistory?: boolean;
}): { line: string; mood: GuardMood } {
  const name = params.username.replace(/^@/, '');
  const detail = extractReasonTopic(params.comment);
  const toxicDetail = extractToxicDetail(params.comment, params.violationType);
  const rec = params.recordHistory !== false;
  const badEvidence = (params.discoveredEvidence ?? []).find(
    (e) => e.validationStatus === 'forged' || e.validationStatus === 'contraband',
  );
  const goodEvidence = (params.discoveredEvidence ?? []).find(
    (e) => e.validationStatus === 'verified',
  );
  const hasContra = (params.contradictions ?? []).length > 0;
  const isToxicBanter =
    params.toxicLegalized !== false &&
    Boolean(params.banterTone && params.banterTone !== 'none');
  const isAiAuto = params.decisionMode === 'ai_full';
  const rawSnippet =
    params.comment.trim().length > 52
      ? `${params.comment.trim().slice(0, 50)}...`
      : params.comment.trim();

  switch (params.intent) {
    case 'react_to_reason': {
      if (params.violationType === 'bribery') {
        return {
          line: pickUniquePattern(
            [
              {
                id: 'bribe_1',
                text: `Wah gila lu ${name}, berani-beraninya nyodorin sogokan depan gerbang! Dikira gua bisa dibeli pake recehan begitu?`,
              },
              {
                id: 'bribe_2',
                text: `Enak aja lu ${name} ngomong "${rawSnippet}" mau nyogok gua! Duit pelicin lu simpen aja buat bayar denda nanti!`,
              },
              {
                id: 'bribe_3',
                text: `Heh ${name}, lu pikir gua satpam murahan bisa disuap? Bawa amplop kotor kayak gitu mending puter balik sono!`,
              },
            ],
            rec,
          ),
          mood: 'furious',
        };
      }
      if (isToxicBanter) {
        const banterClose = isAiAuto
          ? 'Bentar gua timbang dulu omongan lu, cocok masuk apa kagak!'
          : 'Gua dengerin dulu nih maksud lu apa!';
        return {
          line: pickUniquePattern(
            [
              {
                id: 'banter_1',
                text: `Bacot amat lu ${name}! Ngomong "${rawSnippet}" segala di depan muka gua, santai aja kali anjing! ${banterClose}`,
              },
              {
                id: 'banter_2',
                text: `Anjir gaya lu tengil bener ${name}, baru nyampe udah nyolot soal ${detail}. Oke gua ladenin bacotan lu di gerbang ini!`,
              },
              {
                id: 'banter_3',
                text: `Woi ${name}, mulut lu kagak ada remnya ya tolol! Gak masalah sih lu ngegas di gerbang, tapi liat dulu niat lu beneran beres apa cuma cari ribut.`,
              },
              {
                id: 'banter_4',
                text: `Buset dah ${name}, nyampe gerbang langsung ngajak ribut! Oke soal ${detail} gua dengerin, jangan mewek kalau gua tendang nanti.`,
              },
            ],
            rec,
          ),
          mood: 'furious',
        };
      }
      if (hasContra) {
        return {
          line: pickUniquePattern([
            {
              id: 'contra_1',
              text: `Bentar deh ${name}, katanya ${detail}, tapi ceritanya agak melenceng nih. Mencurigakan sih menurut gua, gimana Bos?`,
            },
            {
              id: 'contra_2',
              text: `Waduh ${name}, ngakunya ${detail} tapi omongannya muter-muter nggak jelas. Bos, mau dilewatin atau tendang?`,
            },
            {
              id: 'contra_3',
              text: `Agak aneh nih ceritanya si ${name} soal ${detail}. Gua sih kurang yakin, tapi keputusan tetap di tangan Bos ya!`,
            },
          ]),
          mood: 'suspicious',
        };
      }
      if (params.personality === 'gugup') {
        return {
          line: pickUniquePattern([
            {
              id: 'nervous_1',
              text: `Santai aja kali ${name}, nggak usah gemeter gitu! Kalau cuma ${detail} mah aman aja kok. Bos, izinin masuk nih?`,
            },
            {
              id: 'nervous_2',
              text: `Lucu juga si ${name} sampe salah tingkah gitu depan helm gua gara-gara ${detail}. Gimana Bos, ACC aja nih orangnya?`,
            },
            {
              id: 'nervous_3',
              text: `Tarik napas dulu ${name}, gua nggak gigit kok! Katanya ${detail} ya? Keliatannya jujur sih, Bos pencet Approve?`,
            },
          ]),
          mood: 'friendly',
        };
      }
      if (params.personality === 'sombong') {
        return {
          line: pickUniquePattern([
            {
              id: 'smug_1',
              text: `Busyet galak amat gayanya ${name} cuma gara-gara ${detail}. Terserah Bos deh mau lolos atau nggak!`,
            },
            {
              id: 'smug_2',
              text: `Tampangnya emang agak sangar nih ${name} pas bilang ${detail}. Bos, bolehin lewat nih?`,
            },
          ]),
          mood: 'suspicious',
        };
      }
      return {
        line: pickUniquePattern([
          {
            id: 'neutral_1',
            text: `Ooh jadi ${name} pengen ${detail} ya. Udah gua denger jelas nih, sekarang tinggal tunggu tombol dari Bos!`,
          },
          {
            id: 'neutral_2',
            text: `Hmm menarik juga nih ${name} dateng ${detail}. Menurut Bos gimana, kasih lewat atau suruh putar balik?`,
          },
          {
            id: 'neutral_3',
            text: `Oke gua catat dulu ya ${name} soal ${detail}. Bos, mau dikasih lampu hijau, ditolak, atau angkut ke sel?`,
          },
          {
            id: 'neutral_4',
            text: `Unik juga nih alasan si ${name} tentang ${detail}. Gua serahin sepenuhnya ke Bos buat mutusin nasibnya!`,
          },
        ]),
        mood: 'suspicious',
      };
    }

    case 'greeting':
    case 'interrogate_question': {
      return {
        line: pickUniquePattern([
          { id: 'greet_1', text: `Eh ${name}, coba ceritain lebih jelas maksud lu ke sini tadi!` },
          { id: 'greet_2', text: `Oke ${name}, gua dengerin. Terus terang aja biar cepet kelar urusannya.` },
        ]),
        mood: 'suspicious',
      };
    }

    case 'toxic_reaction': {
      if (params.violationType === 'kingdom_threat') {
        return {
          line: pickUniquePattern(
            [
              {
                id: 'tox_threat_1',
                text: `Eh gila lu ya ${name}?! Berani ${toxicDetail} di depan muka gua! Bos, langsung jeblosin ke penjara aja nih orang!`,
              },
              {
                id: 'tox_threat_2',
                text: `Emosi banget gua denger si ${name} ${toxicDetail}! Cari gara-gara di gerbang? Bos, jangan dikasih ampun, masukin sel aja!`,
              },
              {
                id: 'tox_threat_3',
                text: `Kurang ajar bener mulut lu ${name}, udah jelas-jelas ${toxicDetail}! Gua udah panas nih, Bos pencet Penjara biar kapok!`,
              },
              {
                id: 'tox_threat_4',
                text: `Serius nih ${name} dateng ke gerbang cuma buat ${toxicDetail}?! Nggak bisa dibiarin Bos, angkut ke sel besi sekarang juga!`,
              },
              {
                id: 'tox_threat_5',
                text: `Darah gua mendidih denger ucapan si ${name} yang ${toxicDetail}! Bos, kasih pelajaran biar tau rasa di balik jeruji!`,
              },
              {
                id: 'tox_threat_6',
                text: `Wah parah banget kelakuan ${name}, berani ${toxicDetail} di pos resmi! Tolak atau langsung Penjara nih Bos?`,
              },
              {
                id: 'tox_threat_7',
                text: `Nggak usah sok jagoan di depan gerbang, ${name}! Baru nyampe udah ${toxicDetail}! Bos, sikat ke sel tahanan aja!`,
              },
            ],
            rec,
          ),
          mood: 'furious',
        };
      }
      if (params.violationType === 'guard_insult') {
        return {
          line: pickUniquePattern(
            [
              {
                id: 'tox_insult_1',
                text: `Maksud lu apa ${name} ${toxicDetail}?! Gua berdiri seharian jaga kota malah lu hina! Bos, tolak aja nih orang songong!`,
              },
              {
                id: 'tox_insult_2',
                text: `Songong amat mulut lu ${name}, berani ${toxicDetail}! Bikin darah tinggi aja nih tamu! Bos, tendang keluar atau sel?`,
              },
              {
                id: 'tox_insult_3',
                text: `Nggak punya adab banget si ${name}, depan umum malah ${toxicDetail}! Sumpah gua bete parah, Bos kasih paham nih!`,
              },
              {
                id: 'tox_insult_4',
                text: `Sabar gua udah abis nih liat ${name} yang seenaknya ${toxicDetail}! Enak aja ngomong gitu, lempar keluar gerbang Bos!`,
              },
              {
                id: 'tox_insult_5',
                text: `Buset dah ${name}, nyampe gerbang bukannya salam malah ${toxicDetail}! Kesel banget gua Bos, jangan sampe lolos masuk!`,
              },
              {
                id: 'tox_insult_6',
                text: `Coba ulangin lagi tadi ${name}, berani bener lu ${toxicDetail}?! Gua nggak terima nih Bos, pencet Reject atau Penjara!`,
              },
              {
                id: 'tox_insult_7',
                text: `Kecil-kecil udah belagu banget nih ${name} pake acara ${toxicDetail}! Bikin emosi aja, usir jauh-jauh Bos!`,
              },
            ],
            rec,
          ),
          mood: 'furious',
        };
      }
      if (params.violationType === 'vulgar_porn') {
        return {
          line: pickUniquePattern(
            [
              {
                id: 'tox_vulg_1',
                text: `Ih apaan sih lu ${name}, dateng-dateng ${toxicDetail} di gerbang kerajaan! Bikin ilfeel sama kesel aja! Bos, usir jauh-jauh deh!`,
              },
              {
                id: 'tox_vulg_2',
                text: `Otak lu isinya apaan sih ${name}?! Ini gerbang kota, bukan tempat buat ${toxicDetail}! Gua muak banget, tolak aja Bos!`,
              },
              {
                id: 'tox_vulg_3',
                text: `Kotor banget omongan si ${name}, nggak punya malu ya ${toxicDetail}? Bikin naik darah aja! Tendang keluar nih Bos!`,
              },
              {
                id: 'tox_vulg_4',
                text: `Jijik banget gua dengerin ${name} yang santai aja ${toxicDetail} di depan pos! Bos, langsung Reject biar mental keluar!`,
              },
              {
                id: 'tox_vulg_5',
                text: `Astaga ${name}, warga di dalem lagi rame malah lu dateng sambil ${toxicDetail}! Jangan dikasih masuk Bos, bikin malu!`,
              },
              {
                id: 'tox_vulg_6',
                text: `Mulut nggak disekolahin nih si ${name}, masa depan penjaga berani ${toxicDetail}! Masukin sel atau tendang nih Bos?`,
              },
              {
                id: 'tox_vulg_7',
                text: `Parah bener kelakuan ${name}, udah tau dilarang masih nekat ${toxicDetail}! Gua udah kesel banget Bos, eksekusi aja!`,
              },
            ],
            rec,
          ),
          mood: 'furious',
        };
      }
      return {
        line: pickUniquePattern(
          [
            {
              id: 'tox_prof_1',
              text: `Santai dikit mulutnya nggak bisa ya ${name}?! Ngapain lu ${toxicDetail} di sini! Bikin kesel aja, Bos tolak aja nih!`,
            },
            {
              id: 'tox_prof_2',
              text: `Datang-datang udah ngegas sambil ${toxicDetail}, sopan dikit napa ${name}! Emosi gua liat tingkah lu, Bos lempar keluar aja!`,
            },
            {
              id: 'tox_prof_3',
              text: `Astaga ${name}, baru nyampe gerbang udah ${toxicDetail}! Gua kesel banget sama kelakuan lu! Bos, sikat aja nih!`,
            },
            {
              id: 'tox_prof_4',
              text: `Nggak usah ngomong kasar gitu dong ${name}, antre tinggal antre nggak perlu ${toxicDetail}! Bikin bad mood aja, Reject Bos!`,
            },
            {
              id: 'tox_prof_5',
              text: `Panas kuping gua denger si ${name} ${toxicDetail} di pos gerbang! Jangan kasih ampun Bos, tendang balik ke luar tembok!`,
            },
            {
              id: 'tox_prof_6',
              text: `Etika di mana woi ${name}?! Masa mau masuk kota malah ${toxicDetail}! Kesel banget gua Bos, pilih Reject atau Penjara!`,
            },
            {
              id: 'tox_prof_7',
              text: `Nih orang kayaknya cari ribut deh Bos, si ${name} nyampe langsung ${toxicDetail}! Terserah Bos mau diterbangin atau dibui!`,
            },
          ],
          rec,
        ),
        mood: 'annoyed',
      };
    }

    case 'ask_decision': {
      return {
        line: pickUniquePattern([
          { id: 'ask_1', text: `Udah kelar dengerin si ${name} nih Bos, tinggal klik Approve, Reject, atau Penjara!` },
          { id: 'ask_2', text: `Nah gimana menurut lu Bos buat si ${name} ini? Terserah Bos aja keputusannya!` },
        ]),
        mood: 'suspicious',
      };
    }

    case 'verdict_approve': {
      return {
        line: pickUniquePattern([
          { id: 'app_1', text: `Sip ${name}, lu lolos! Gerbang udah gua bukain, silakan urus ${detail} di dalem ya!` },
          { id: 'app_2', text: `Oke deh ${name}, kata Bos lu boleh masuk! Nikmatin suasana kota, jajan dulu sana di pasar!` },
          { id: 'app_3', text: `Beruntung banget lu ${name}, hari ini diizinin lewat! Jalan yang tertib ya di dalam tembok!` },
          { id: 'app_4', text: `Deal! Silakan melenggang masuk ${name}, gerbang kebuka lebar khusus buat lu!` },
          { id: 'app_5', text: `Beres! Masuk sana ${name}, warga di dalem lagi rame tuh di alun-alun kota!` },
        ]),
        mood: 'friendly',
      };
    }

    case 'verdict_reject': {
      if (params.violationType && params.violationType !== 'none') {
        return {
          line: pickUniquePattern([
            { id: 'rej_tox_1', text: `Akhirnya! Rasain tuh ${name}, mulut kotor kayak lu emang pantesnya diterbangin keluar gerbang! Dadah!` },
            { id: 'rej_tox_2', text: `Bikin kesel doang lu ${name}! Sana terbang balik ke kampung, jangan nongol lagi dengan omongan sampah gitu!` },
            { id: 'rej_tox_3', text: `Mampus ditolak kan ${name}! Makanya jaga tuh omongan kalau mau masuk kota! Meluncur sana!` },
          ]),
          mood: 'furious',
        };
      }
      return {
        line: pickUniquePattern([
          { id: 'rej_1', text: `Maaf-maaf aja nih ${name}, kata Bos nggak boleh masuk! Siap-siap terbang gratis keluar tembok ya, dadah!` },
          { id: 'rej_2', text: `Yaah gagal masuk deh ${name}! Lain kali benerin dulu alasannya sebelum ke sini. Meluncur sana!` },
          { id: 'rej_3', text: `Waktunya pulang ${name}! Gerbangnya ketutup buat lu hari ini. Terbang yang tinggi ya!` },
          { id: 'rej_4', text: `No entry buat lu ${name}! Semoga mendaratnya empuk di semak-semak luar kota, haha!` },
        ]),
        mood: 'annoyed',
      };
    }

    case 'verdict_arrest': {
      return {
        line: pickUniquePattern([
          { id: 'arr_1', text: `Sudah nggak ada ampun lagi buat lu ${name}! Petugas, seret orang ini masuk ke sel besi sekarang juga!` },
          { id: 'arr_2', text: `Ketahuan kan akal-akalan lu ${name}! Nikmatin deh tuh sel tahanan kerajaan, petugas angkut dia!` },
          { id: 'arr_3', text: `Berani bikin ulah di gerbang gua ya ${name}? Masuk sel sana biar adem kepalanya! Petugas, amankan!` },
          { id: 'arr_4', text: `Selesai sudah petualangan lu ${name}! Kunci sel udah nunggu, petugas bawa dia ke ruang tahanan!` },
        ]),
        mood: 'furious',
      };
    }
  }
}

/** Fetches unique informal dialogue from Gemini API route with automatic safe fallback */
export async function fetchDynamicGuardLine(params: {
  useAi: boolean;
  intent: GuardIntent;
  npc: VisitorNPC;
  topic?: string;
  decisionMode?: string;
  toxicLegalized?: boolean;
  censorSpeech?: boolean;
  aiSettings?: {
    mode: 'builtin' | 'hybrid';
    model: string;
    temperature: number;
    timeoutMs: number;
    maxRetries: number;
  };
}): Promise<{
  line: string;
  mood: GuardMood;
  usedFallback: boolean;
  fallbackReason?: string;
  modelUsed?: string;
}> {
  const rawComment = params.censorSpeech ? params.npc.censoredComment : params.npc.comment;
  const localArgs = {
    intent: params.intent,
    username: params.npc.username,
    comment: rawComment,
    topic: params.topic,
    discoveredEvidence: params.npc.memory.discoveredEvidence,
    contradictions: params.npc.memory.detectedContradictions,
    violationType: params.npc.moderation.violationType,
    banterTone: params.npc.moderation.banterTone,
    personality: params.npc.hidden.personality,
    decisionMode: params.decisionMode,
    toxicLegalized: params.toxicLegalized,
  };

  if (!params.useAi || params.aiSettings?.mode === 'builtin') {
    const local = composeInformalGuardLine(localArgs);
    return { ...local, usedFallback: false, fallbackReason: 'Mode Lokal' };
  }

  const clientTimeout = Math.min(20000, Math.max(3500, (params.aiSettings?.timeoutMs ?? 6500) + 3000));
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), clientTimeout);

  try {
    const resp = await fetch('/api/guard-dialogue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        intent: params.intent,
        username: params.npc.displayName,
        comment: rawComment,
        topic: params.topic,
        personality: params.npc.hidden.personality,
        discoveredEvidence: [],
        contradictions: params.npc.memory.detectedContradictions,
        violationType: params.npc.moderation.violationType,
        banterTone: params.npc.moderation.banterTone,
        decisionMode: params.decisionMode,
        toxicLegalized: params.toxicLegalized !== false,
        censorSpeech: Boolean(params.censorSpeech),
        recentGuardLines: recentGuardLines.slice(-8),
        aiSettings: params.aiSettings,
      }),
    });
    window.clearTimeout(timeoutId);

    if (!resp.ok) {
      const reason =
        resp.status === 429
          ? 'Kuota AI habis (429)'
          : resp.status === 503
            ? 'API key AI belum aktif'
            : `Fallback otomatis (HTTP ${resp.status})`;
      const local = composeInformalGuardLine(localArgs);
      return { ...local, usedFallback: true, fallbackReason: reason };
    }
    const data = (await resp.json()) as {
      line?: string;
      mood?: string;
      modelUsed?: string;
      fallbackRequested?: boolean;
      reason?: string;
    };
    if (data.fallbackRequested || !data.line) {
      const local = composeInformalGuardLine(localArgs);
      return {
        ...local,
        usedFallback: !data.fallbackRequested,
        fallbackReason: data.reason || 'Respons AI kosong',
      };
    }
    const cleanLine = recordGuardLine(data.line.trim());
    const validMoods: GuardMood[] = ['friendly', 'suspicious', 'annoyed', 'furious', 'triumphant'];
    const mood = validMoods.includes(data.mood as GuardMood)
      ? (data.mood as GuardMood)
      : 'suspicious';
    return { line: cleanLine, mood, usedFallback: false, modelUsed: data.modelUsed };
  } catch (err) {
    window.clearTimeout(timeoutId);
    const reason =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Koneksi AI timeout'
        : 'Server AI tidak terjangkau';
    const local = composeInformalGuardLine(localArgs);
    return { ...local, usedFallback: true, fallbackReason: reason };
  }
}

function makeEntry(
  speaker: DialogueEntry['speaker'],
  text: string,
  topic: string,
  flagged = false,
): DialogueEntry {
  return {
    id: `dlg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    speaker,
    text,
    censoredText: text,
    timestamp: Date.now(),
    topic,
    flagged,
  };
}

/**
 * Direct 2-beat interaction:
 * 1) NPC states their reason/comment first (no nagging Guard interrogation!).
 * 2) AI Guard waits until NPC finishes speaking, then immediately replies directly
 *    (or gets pissed off if toxic), and waits for the player to click APPROVE / REJECT / PENJARA.
 */
export function buildInterrogationPlan(
  npc: VisitorNPC,
  options?: { censorSpeech?: boolean; toxicLegalized?: boolean },
): InterrogationStep[] {
  const steps: InterrogationStep[] = [];
  const mod = npc.moderation;
  const displayComment = options?.censorSpeech ? npc.censoredComment : npc.comment;
  const hasBanter = Boolean(mod.banterTone && mod.banterTone !== 'none');

  // Beat 1: NPC directly states their reason/comment at the gate
  const npcReason = displayComment;

  steps.push({
    speaker: 'NPC',
    text: npcReason,
    censoredText: npcReason,
    topic: 'alasan_kedatangan',
    phaseLabel: 'Alasan Pengunjung',
    guardAnim: mod.flagged || hasBanter ? 'angry' : 'questioning',
    npcAnim:
      mod.flagged || hasBanter
        ? 'angry'
        : npc.hidden.personality === 'gugup'
          ? 'nervous'
          : 'talking',
    evidenceFound: undefined,
    contradictionFound: npc.hidden.contradiction?.summary,
    flagged: mod.flagged,
  });

  // Beat 2: Guard reacts immediately right after NPC finishes speaking!
  if (mod.flagged && mod.violationType !== 'bribery') {
    const toxicReply = composeInformalGuardLine({
      intent: 'toxic_reaction',
      username: npc.username,
      comment: displayComment,
      violationType: mod.violationType,
      banterTone: mod.banterTone,
      toxicLegalized: options?.toxicLegalized,
      recordHistory: false,
    });
    steps.push({
      speaker: 'GUARD',
      text: toxicReply.line,
      censoredText: toxicReply.line,
      topic: 'reaksi_toxic',
      phaseLabel:
        mod.violationType === 'kingdom_threat'
          ? 'Ancaman Terdeteksi'
          : 'Penjaga Kesal',
      guardAnim: 'angry',
      npcAnim: 'angry',
      mood: toxicReply.mood,
      flagged: true,
      aiIntent: 'toxic_reaction',
    });
  } else {
    const reply = composeInformalGuardLine({
      intent: 'react_to_reason',
      username: npc.username,
      comment: npcReason,
      discoveredEvidence: [],
      contradictions: npc.hidden.contradiction ? [npc.hidden.contradiction.summary] : [],
      violationType: mod.violationType,
      banterTone: mod.banterTone,
      personality: npc.hidden.personality,
      toxicLegalized: options?.toxicLegalized,
      recordHistory: false,
    });
    steps.push({
      speaker: 'GUARD',
      text: reply.line,
      censoredText: reply.line,
      topic: 'tanggapan_penjaga',
      phaseLabel:
        mod.violationType === 'bribery'
          ? 'Percobaan Suap Terdeteksi'
          : hasBanter
            ? 'Adu Bacot · Penjaga Menilai'
            : 'Tanggapan Penjaga',
      guardAnim: mod.violationType === 'bribery' || hasBanter ? 'angry' : 'talking',
      npcAnim: hasBanter
        ? 'angry'
        : npc.hidden.personality === 'gugup'
          ? 'nervous'
          : 'idle',
      mood: reply.mood,
      flagged: mod.flagged,
      aiIntent: 'react_to_reason',
    });
  }

  return steps;
}

export function calculateSuspicion(
  npc: {
    moderation: VisitorNPC['moderation'];
    hidden: VisitorNPC['hidden'];
    memory: VisitorNPC['memory'];
    status?: VisitorNPC['status'];
    decision?: Decision;
  },
  toxicLegalized = true,
): number {
  let score = 15;

  if (npc.hidden.personality === 'gugup') score += 10;
  else if (npc.hidden.personality === 'sombong') score += 15;
  else if (npc.hidden.personality === 'misterius') score += 25;
  else if (npc.hidden.personality === 'kasar') {
    score += toxicLegalized ? 5 : 35;
  }

  const isInsultOrProfanity =
    npc.moderation.violationType === 'guard_insult' ||
    npc.moderation.violationType === 'profanity' ||
    npc.moderation.violationType === 'vulgar_porn';

  if (npc.moderation.flagged) {
    if (npc.moderation.violationType === 'kingdom_threat') score += 65;
    else if (npc.moderation.violationType === 'bribery') score += 48;
    else if (isInsultOrProfanity) {
      score += toxicLegalized ? 10 : npc.moderation.violationType === 'guard_insult' ? 40 : 35;
    } else score += 25;
  } else if (
    toxicLegalized &&
    npc.moderation.banterTone &&
    npc.moderation.banterTone !== 'none'
  ) {
    score += 10;
  }

  for (const ev of npc.memory.discoveredEvidence) {
    if (ev.validationStatus === 'contraband' || ev.validationStatus === 'forged') {
      score += 35;
    } else if (ev.validationStatus === 'verified' || ev.validationStatus === 'benign') {
      score -= 15;
    }
  }

  if (npc.memory.detectedContradictions.length > 0) {
    score += npc.memory.detectedContradictions.length * 30;
  }

  if (npc.status === 'decided' && npc.decision) {
    if (npc.decision === 'APPROVE') score = Math.min(score, 10);
    else if (npc.decision === 'REJECT') score = Math.max(score, 75);
    else if (npc.decision === 'ARREST') score = Math.max(score, 98);
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function applyStepToMemory(
  npc: VisitorNPC,
  step: InterrogationStep,
  toxicLegalized = true,
) {
  npc.dialogue.push(
    makeEntry(step.speaker, step.censoredText, step.topic, Boolean(step.flagged)),
  );

  if (step.speaker === 'GUARD' && !npc.memory.askedTopics.includes(step.topic)) {
    npc.memory.askedTopics.push(step.topic);
  }
  if (step.speaker === 'NPC') {
    npc.memory.npcAnswers.push({ topic: step.topic, text: step.censoredText });
    if (!npc.memory.knownFacts.includes(`${step.topic}: ${step.censoredText.slice(0, 64)}`)) {
      npc.memory.knownFacts.push(`${step.topic}: ${step.censoredText.slice(0, 64)}`);
    }
  }
  if (
    step.evidenceFound &&
    !npc.memory.discoveredEvidence.some((e) => e.id === step.evidenceFound!.id)
  ) {
    npc.memory.discoveredEvidence.push(step.evidenceFound);
  }
  if (
    step.contradictionFound &&
    !npc.memory.detectedContradictions.includes(step.contradictionFound)
  ) {
    npc.memory.detectedContradictions.push(step.contradictionFound);
  }

  if (step.isFinal && step.decision) {
    npc.decision = step.decision;
    npc.decisionReason = step.reason ?? '';
    npc.status = 'decided';
    npc.memory.interimConclusion = `Keputusan akhir: ${step.decision}. ${npc.decisionReason}`;
  } else if (npc.moderation.flagged) {
    npc.memory.interimConclusion = 'Komentar toxic/kasar — menunggu keputusanmu.';
  } else if (npc.memory.detectedContradictions.length > 0) {
    npc.memory.interimConclusion = 'Alasan tampak janggal — menunggu keputusanmu.';
  } else if (
    npc.memory.discoveredEvidence.some(
      (e) => e.validationStatus === 'forged' || e.validationStatus === 'contraband',
    )
  ) {
    npc.memory.interimConclusion = 'Terdeteksi benda/dokumen mencurigakan — menunggu keputusanmu.';
  } else {
    npc.memory.interimConclusion = 'Menunggu keputusanmu (Approve / Reject / Penjara).';
  }

  npc.suspicion = calculateSuspicion(npc, toxicLegalized);
}
