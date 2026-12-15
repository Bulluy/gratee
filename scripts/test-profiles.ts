import { moderateText, ModerationConfig } from '../src/game/moderation';
import { createNpcFromComment } from '../src/game/scenarios';
import { evaluateLocalRuleBasedVerdict } from '../src/game/verdict';
import { HiddenIdentityProfile } from '../src/game/types';

const config: ModerationConfig = {
  enabled: true,
  strictness: 'standard',
  toxicLegalized: true,
  censorSpeech: false,
  customBlockedWords: [],
  allowedExceptions: [],
};

const strictConfig: ModerationConfig = {
  ...config,
  toxicLegalized: false,
};

function runTests() {
  console.log('=== RUNNING GATEKEEPER AUTOMATED TESTS ===\n');

  // 1. Test Bribery Detection vs ordinary words (supir, supaya)
  const briberyTestCases = [
    { text: 'ini uang pelicin buatmu penjaga', expected: 'bribery' },
    { text: 'tolong terima amplop ini', expected: 'bribery' },
    { text: 'sogok sedikit ya biar lewat', expected: 'bribery' },
    { text: 'berani menyuap penjaga', expected: 'bribery' },
    { text: 'kalau disuap pasti mau kan', expected: 'bribery' },
    { text: 'saya naik supir angkutan', expected: 'none' },
    { text: 'supaya bisa masuk kota', expected: 'none' },
  ];

  let briberyPassed = true;
  for (const tc of briberyTestCases) {
    const res = moderateText(tc.text, config);
    const match = res.violationType === tc.expected;
    console.log(`[Bribery Test] "${tc.text}" -> Got: ${res.violationType} (Expected: ${tc.expected}) => ${match ? 'PASS' : 'FAIL'}`);
    if (!match) briberyPassed = false;
  }

  if (!briberyPassed) {
    console.error('❌ Bribery detection tests failed!');
    process.exit(1);
  }

  // 2. Generate 100 NPCs from 15 comments and check evidence distribution + responseScripts
  const comments = [
    'Permisi Tuan Penjaga, saya mau setor rempah kayu manis ke pasar pusat.',
    'Salam penjaga, saya membawa obat herbal pesanan balai kesehatan.',
    'Buka gerbang sekarang, saya bawa pesanan pedang baja untuk pandai besi.',
    'Penting! Pesan darurat untuk adipati dari panglima perbatasan!',
    'Izin masuk Tuan, saya ingin bernyanyi di kedai alun-alun.',
    'Hati-hati ya penjaga, kue keju ini masih hangat dari oven istana!',
    'Permisi, saya mau pasang lentera hias untuk festival besok.',
    'Tolong penjaga... beri aku seteguk air, aku kehausan di jalan.',
    'Eh nak, ini di mana ya? Cucuku bilang tunggu di dekat gerbang.',
    'Aku bawa trofi tanduk serigala raksasa untuk dijual ke pandai besi.',
    'Halo min! Aku gugup banget tapi pengen lihat istana.',
    'Tolong terima amplop uang pelicin ini biar cepat.',
    'Saya mau menyuap penjaga supaya bisa lewat.',
    'Ini uang tutup mulut untukmu.',
    'Sogok sikit bosku biar lolos pemeriksaan.',
  ];

  const evidenceCounts = new Map<string, number>();
  let totalNpcs = 0;
  let briberyEvidenceValid = true;
  let emptyScriptCount = 0;
  let emptyEvidenceNameCount = 0;

  const requiredScriptKeys: (keyof HiddenIdentityProfile['responseScripts'])[] = [
    'greeting',
    'purpose',
    'origin',
    'baggage',
    'documents',
    'followUp',
    'confrontation',
  ];

  for (let i = 0; i < 100; i++) {
    const comment = comments[i % comments.length];
    const username = `user_${i}_${Math.random().toString(36).slice(2, 6)}`;
    const npc = createNpcFromComment({
      username,
      comment,
      source: 'auto_sim',
      moderationConfig: config,
    });

    totalNpcs++;
    for (const key of requiredScriptKeys) {
      const val = npc.hidden.responseScripts[key];
      if (typeof val !== 'string' || val.trim().length === 0) {
        console.error(`[FAIL] Empty responseScripts.${key} for "${comment}"`);
        emptyScriptCount++;
      }
    }

    const evs = npc.hidden.hiddenEvidence;
    if (npc.moderation.violationType === 'bribery') {
      const hasBribeEv = evs.some((e) => /pelicin|amplop|sogok|suap|jaminan|mulut/i.test(e.name));
      if (!hasBribeEv || npc.hidden.bagItems.length < 2) {
        console.error(`[FAIL] Bribery comment missing bagItems or bribe evidence for: "${comment}"`);
        briberyEvidenceValid = false;
      }
      const localVerdict = evaluateLocalRuleBasedVerdict({
        npc,
        activeEvent: null,
        reputation: { security: 75, trust: 75 },
        toxicLegalized: true,
      });
      if (localVerdict.decision !== npc.hidden.expectedDecision) {
        console.error(
          `[FAIL] Bribery consistency mismatch for "${comment}": expected=${npc.hidden.expectedDecision}, local=${localVerdict.decision}`,
        );
        briberyEvidenceValid = false;
      }
    }

    for (const ev of evs) {
      const cleanName = ev.name?.trim();
      if (!cleanName) {
        emptyEvidenceNameCount++;
        continue;
      }
      evidenceCounts.set(cleanName, (evidenceCounts.get(cleanName) || 0) + 1);
    }
  }

  // 3. Test Bribery Nominal Consistency (Small -> REJECT, Large -> ARREST)
  const smallBribeNpc = createNpcFromComment({
    username: 'pelicin_kecil',
    comment: 'Ini amplop pelicin 10rb biar lewat cepat bosku',
    source: 'auto_sim',
    moderationConfig: config,
  });
  const largeBribeNpc = createNpcFromComment({
    username: 'pelicin_besar',
    comment: 'Terima suap 500 koin emas ini supaya kamu diam',
    source: 'auto_sim',
    moderationConfig: config,
  });
  const smallVerdict = evaluateLocalRuleBasedVerdict({
    npc: smallBribeNpc,
    activeEvent: null,
    reputation: { security: 75, trust: 75 },
    toxicLegalized: true,
  });
  const largeVerdict = evaluateLocalRuleBasedVerdict({
    npc: largeBribeNpc,
    activeEvent: null,
    reputation: { security: 75, trust: 75 },
    toxicLegalized: true,
  });
  if (
    smallBribeNpc.hidden.expectedDecision !== 'REJECT' ||
    smallVerdict.decision !== 'REJECT' ||
    largeBribeNpc.hidden.expectedDecision !== 'ARREST' ||
    largeVerdict.decision !== 'ARREST'
  ) {
    console.error('❌ Bribery small/large consistency test failed!');
    process.exit(1);
  }
  console.log('[Consistency Test] Small bribe -> REJECT, Large bribe -> ARREST => PASS');

  // 4. Test toxicLegalized rules (guard_insult not auto-ARREST when legalized; kingdom_threat always ARREST)
  const insultLegalizedNpc = createNpcFromComment({
    username: 'mulut_pedas',
    comment: 'Penjaga tolol banget sih kerjanya cuma bengong!',
    source: 'auto_sim',
    moderationConfig: config,
  });
  const insultStrictNpc = createNpcFromComment({
    username: 'mulut_pedas',
    comment: 'Penjaga tolol banget sih kerjanya cuma bengong!',
    source: 'auto_sim',
    moderationConfig: strictConfig,
  });
  const threatNpc = createNpcFromComment({
    username: 'teroris_gerbang',
    comment: 'Aku bakar gerbang ini dan hancurkan kerajaan!',
    source: 'auto_sim',
    moderationConfig: config,
  });

  const vLegalized = evaluateLocalRuleBasedVerdict({
    npc: insultLegalizedNpc,
    activeEvent: null,
    reputation: { security: 75, trust: 75 },
    toxicLegalized: true,
  });
  const vStrict = evaluateLocalRuleBasedVerdict({
    npc: insultStrictNpc,
    activeEvent: null,
    reputation: { security: 75, trust: 75 },
    toxicLegalized: false,
  });
  const vThreat = evaluateLocalRuleBasedVerdict({
    npc: threatNpc,
    activeEvent: null,
    reputation: { security: 75, trust: 75 },
    toxicLegalized: true,
  });

  if (vLegalized.decision === 'ARREST') {
    console.error('❌ guard_insult should NOT auto-ARREST when toxicLegalized is active!');
    process.exit(1);
  }
  if (vStrict.decision !== 'ARREST') {
    console.error('❌ guard_insult MUST ARREST when toxicLegalized is disabled!');
    process.exit(1);
  }
  if (vThreat.decision !== 'ARREST') {
    console.error('❌ kingdom_threat MUST always ARREST!');
    process.exit(1);
  }
  console.log('[Toxic Rule Test] Legalized insult != ARREST, Strict insult == ARREST, Threat == ARREST => PASS');

  console.log('\n--- Evidence Distribution across 100 NPCs ---');
  let maxPct = 0;
  let maxEvName = '';
  for (const [name, count] of evidenceCounts.entries()) {
    const pct = (count / totalNpcs) * 100;
    console.log(`- ${name}: ${count} (${pct.toFixed(1)}%)`);
    if (pct > maxPct) {
      maxPct = pct;
      maxEvName = name;
    }
  }

  console.log(`\nMax evidence concentration: "${maxEvName || 'none'}" at ${maxPct.toFixed(1)}%`);
  if (maxPct > 15) {
    console.error(`❌ Evidence concentration exceeded 15% limit (${maxPct.toFixed(1)}%)!`);
    process.exit(1);
  }

  if (emptyEvidenceNameCount > 0) {
    console.error(`❌ Found ${emptyEvidenceNameCount} empty evidence names!`);
    process.exit(1);
  }

  if (emptyScriptCount > 0) {
    console.error(`❌ Found ${emptyScriptCount} empty responseScripts fields!`);
    process.exit(1);
  }

  if (!briberyEvidenceValid) {
    console.error('❌ Some bribery comments produced irrelevant evidence or mismatched expectedDecision!');
    process.exit(1);
  }

  console.log('\n✅ ALL TESTS PASSED SUCCESSFULLY!');
}

runTests();
