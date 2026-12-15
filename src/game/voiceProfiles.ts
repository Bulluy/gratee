import { GuardAnimState, GuardMood } from './types';

export type CharacterVoiceId = 'irina' | 'putra' | 'alqis' | 'arunachalam';

export interface CharacterVoiceProfile {
  id: CharacterVoiceId;
  displayName: string;
  roleLabel: string;
  description: string;
  /** Direct local path to the user-provided ElevenLabs reference sample */
  sampleAudioUrl: string;
  /** Gemini TTS prebuilt voice paired with Voice Design style */
  geminiVoiceName: 'Zephyr' | 'Charon' | 'Puck' | 'Fenrir' | 'Kore';
  geminiStylePrompt: string;
  /** Fallback tuning for browser SpeechSynthesis */
  browserGender: 'female' | 'male';
  browserPitch: number;
  browserRate: number;
}

export const VOICE_PROFILES: Record<CharacterVoiceId, CharacterVoiceProfile> = {
  irina: {
    id: 'irina',
    displayName: 'Irina',
    roleLabel: 'NPC Perempuan (Username Cewek)',
    description: 'Suara perempuan muda energik, ceria, dan ekspresif.',
    sampleAudioUrl:
      '/assets/aistudio/ElevenLabs_2026-12-13T11_54_19_Irina___Energetic_E-commerce_Girl_pvc_s50_sim75_v4_1b58697b.mp3',
    geminiVoiceName: 'Zephyr',
    geminiStylePrompt:
      'Energetic, bright, lively young Indonesian woman speaking clearly and naturally in casual Indonesian.',
    browserGender: 'female',
    browserPitch: 1.24,
    browserRate: 1.07,
  },
  putra: {
    id: 'putra',
    displayName: 'Putra',
    roleLabel: 'NPC Laki-laki (Username Cowok)',
    description: 'Suara pria muda halus, jelas, ramah, dan natural.',
    sampleAudioUrl:
      '/assets/aistudio/ElevenLabs_2026-12-13T11_55_05_Putra_-_Smooth__Clear_and_Engaging_pvc_s50_sim75_v4_497366e0.mp3',
    geminiVoiceName: 'Charon',
    geminiStylePrompt:
      'Smooth, clear, warm, and engaging young Indonesian man speaking naturally and conversationally.',
    browserGender: 'male',
    browserPitch: 0.95,
    browserRate: 1.02,
  },
  alqis: {
    id: 'alqis',
    displayName: 'Alqis',
    roleLabel: 'Penjaga Gerbang (Normal / Ramah / Waspada)',
    description: 'Suara penjaga pria bersemangat, ramah, dan hidup.',
    sampleAudioUrl:
      '/assets/aistudio/ElevenLabs_2026-12-13T11_55_53_Alqis_-_Excited__Friendly_and_Lively_pvc_s50_sim75_v4_468b4698.mp3',
    geminiVoiceName: 'Puck',
    geminiStylePrompt:
      'Excited, friendly, lively, upbeat Indonesian male gatekeeper speaking casually with warm expressive energy.',
    browserGender: 'male',
    browserPitch: 1.04,
    browserRate: 1.06,
  },
  arunachalam: {
    id: 'arunachalam',
    displayName: 'Arunachalam',
    roleLabel: 'Penjaga Gerbang (Marah / Kesal)',
    description: 'Suara penjaga pria garang, tegas, keras, dan kesal.',
    sampleAudioUrl:
      '/assets/aistudio/ElevenLabs_2026-12-13T11_50_59_Arunachalam_-_Angry__Fierce_Character_pvc_s50_sim75_v4_39b605b3.mp3',
    geminiVoiceName: 'Fenrir',
    geminiStylePrompt:
      'Angry, fierce, booming, intensely annoyed Indonesian male character voice, sharp and stern when scolding.',
    browserGender: 'male',
    browserPitch: 0.68,
    browserRate: 1.13,
  },
};

export const CHARACTER_VOICE_LIST: CharacterVoiceProfile[] = [
  VOICE_PROFILES.irina,
  VOICE_PROFILES.putra,
  VOICE_PROFILES.alqis,
  VOICE_PROFILES.arunachalam,
];

const FEMALE_TOKENS = new Set([
  // Indonesian & common female markers/titles
  'cewek', 'cewe', 'cwk', 'wanita', 'gadis', 'perempuan', 'ukhti', 'mbak', 'mba',
  'neng', 'teh', 'teteh', 'kakak', 'sis', 'sista', 'queen', 'princess', 'lady',
  'miss', 'mrs', 'ms', 'girl', 'girls', 'bidadari', 'ibu', 'mama', 'mamah',
  'bunda', 'tante', 'noni', 'nona', 'putri', 'ratu', 'permaisuri', 'nyonya',
  'cantik', 'manis', 'geulis', 'imut', 'ayu', 'wati', 'ningrum', 'ningsih',
  // Common Indonesian & international female names
  'irina', 'rina', 'rani', 'siti', 'dewi', 'citra', 'nadia', 'nadya', 'nadine',
  'wulan', 'wulandari', 'lestari', 'melati', 'sari', 'puspa', 'puspita', 'indah',
  'intan', 'mutiara', 'permata', 'bunga', 'mawar', 'anggun', 'cantika', 'kartika',
  'kartini', 'kirana', 'ratna', 'ratih', 'laras', 'larasati', 'sekar', 'utami',
  'utari', 'widya', 'widia', 'yulia', 'yuliana', 'yuliani', 'yulianti', 'yuni',
  'yunita', 'yuniar', 'yanti', 'yani', 'yati', 'yenni', 'yenny', 'yessi', 'yessy',
  'aisyah', 'aisha', 'annisa', 'anisa', 'nisa', 'nisrina', 'nurul', 'nur',
  'nurhaliza', 'fatimah', 'fatima', 'khadijah', 'khodijah', 'zahra', 'azzahra',
  'salma', 'salsa', 'salsabila', 'syifa', 'shafa', 'syafa', 'syakira', 'syahira',
  'nabila', 'nayla', 'naila', 'najwa', 'nadila', 'nadira', 'nafila', 'khansa',
  'khalisa', 'laila', 'layla', 'laili', 'luthfia', 'wardah', 'marwah', 'maryam',
  'maulida', 'muslimah', 'rahma', 'rahmawati', 'rahayu', 'safira', 'safitri',
  'fitri', 'fitria', 'fitriani', 'suci', 'murni', 'endah', 'endang', 'hesti',
  'hera', 'herlina', 'erika', 'erlina', 'erna', 'ernawati', 'erni', 'eni', 'enny',
  'ida', 'ika', 'iis', 'ike', 'ima', 'ina', 'ira', 'irma', 'irna', 'ita', 'iva',
  'nia', 'nina', 'ninda', 'nindi', 'nindy', 'nita', 'nila', 'nilam', 'niken',
  'nikita', 'novi', 'novia', 'noviana', 'novita', 'novitasari', 'nova', 'nurjanah',
  'desi', 'dessy', 'desti', 'devi', 'devina', 'diana', 'dilla', 'dina', 'dinda',
  'dini', 'dita', 'diva', 'dea', 'debby', 'deby', 'delia', 'della', 'dahlia',
  'amel', 'amelia', 'amanda', 'alya', 'alina', 'alisa', 'alisha', 'aliya', 'aliyah',
  'angel', 'angela', 'anita', 'aprilia', 'arumi', 'astri', 'astrid', 'aulia',
  'aura', 'azizah', 'bella', 'berlian', 'bianca', 'cahaya', 'caroline', 'carmen',
  'catherine', 'cece', 'chelsea', 'chika', 'cindy', 'cinta', 'clara', 'clarissa',
  'elsa', 'elisa', 'elena', 'elizabeth', 'ella', 'ellen', 'elly', 'elva', 'elvi',
  'elvia', 'emily', 'emma', 'ester', 'esther', 'eva', 'evelyn', 'evi', 'evita',
  'fanny', 'farah', 'farida', 'fauziah', 'febby', 'febriani', 'febrianti',
  'febrina', 'felicia', 'feni', 'fenny', 'fika', 'fiona', 'fira', 'fransiska',
  'friska', 'gabriela', 'gaby', 'galuh', 'ghea', 'gita', 'grace', 'gracia',
  'hana', 'hannah', 'hani', 'hanny', 'hartini', 'hastuti', 'hayati', 'helen',
  'helena', 'hilda', 'ica', 'icha', 'imelda', 'indira', 'indri', 'indriani',
  'ines', 'inez', 'inge', 'inggrid', 'irene', 'isabel', 'isabella', 'isma',
  'isyana', 'ivana', 'jane', 'janet', 'jasmine', 'jenni', 'jennifer', 'jenny',
  'jessica', 'jihan', 'julia', 'juliana', 'julianti', 'juwita', 'kalista',
  'kamila', 'karin', 'karina', 'kasih', 'katrina', 'keisha', 'keisya', 'kinan',
  'kinanti', 'kristina', 'kumala', 'kurniawati', 'lara', 'laura', 'lena', 'leni',
  'lenny', 'lia', 'liana', 'lidia', 'lidya', 'lilis', 'lily', 'lina', 'linda',
  'lisa', 'lisna', 'listiani', 'livia', 'lola', 'lucia', 'lulu', 'luna',
  'lusiana', 'lydia', 'maharani', 'mala', 'malika', 'manda', 'maria', 'mariam',
  'marina', 'marisa', 'marissa', 'marlina', 'marsha', 'marta', 'martha', 'maudy',
  'maya', 'mayang', 'mega', 'megawati', 'mei', 'meilani', 'meilina', 'melani',
  'melanie', 'melda', 'melia', 'melina', 'melinda', 'melisa', 'melissa', 'mella',
  'merry', 'meta', 'metha', 'mia', 'michaela', 'michelle', 'mila', 'milda',
  'mimi', 'mina', 'mira', 'miranda', 'mirna', 'mona', 'monica', 'monika',
  'mutia', 'naomi', 'natasha', 'nathania', 'neli', 'nelly', 'neneng', 'neni',
  'nesya', 'neti', 'netty', 'nicole', 'nora', 'oktavia', 'oktaviani', 'olivia',
  'prilly', 'rachel', 'raisa', 'raissa', 'ranita', 'ranti', 'rebecca', 'regina',
  'reina', 'reni', 'renny', 'resti', 'retno', 'revina', 'ria', 'riana', 'rianti',
  'rica', 'rika', 'rini', 'riri', 'risa', 'riska', 'risma', 'rista', 'rita',
  'rosa', 'rosalia', 'rosalinda', 'rose', 'rosi', 'rosita', 'rossa', 'ruby',
  'ruth', 'sabina', 'sabrina', 'sandra', 'santi', 'santika', 'sarah', 'sartika',
  'saskia', 'selena', 'sella', 'selly', 'selma', 'selvi', 'selvia', 'selviana',
  'septi', 'septiani', 'shania', 'sharon', 'sheila', 'sherly', 'shinta', 'shirin',
  'silvi', 'silvia', 'sindi', 'sindy', 'sinta', 'sintia', 'sisca', 'siska',
  'sofia', 'sonia', 'sonya', 'sophia', 'sophie', 'sri', 'stefani', 'stefany',
  'stephanie', 'sulastri', 'sulis', 'sumarni', 'sumiati', 'sunarti', 'susan',
  'susanti', 'susi', 'susilawati', 'sylvia', 'tania', 'tari', 'tasya', 'tatiana',
  'tia', 'tiara', 'tika', 'tina', 'tini', 'tita', 'titi', 'titin', 'triana',
  'trisna', 'tuti', 'ulfa', 'ulfah', 'umi', 'ummi', 'valen', 'valerie',
  'vanessa', 'vania', 'vera', 'veronica', 'veronika', 'viana', 'vicka', 'vida',
  'vina', 'viona', 'vira', 'virginia', 'vita', 'vivi', 'vivian', 'wanda',
  'yasmin', 'yola', 'yolanda', 'yona', 'yosi', 'yossy', 'yuyun', 'zaskia',
  'ziva', 'zoya', 'zulfa',
]);

const MALE_TOKENS = new Set([
  'putra', 'cowok', 'cowo', 'cwo', 'pria', 'laki', 'lelaki', 'bapak', 'pak',
  'mas', 'bang', 'abang', 'bro', 'om', 'kang', 'akhi', 'abi', 'kakek', 'opa',
  'king', 'prince', 'pangeran', 'raja', 'boy', 'boys', 'mr', 'sir', 'tuan',
  'ganteng', 'tampan', 'jagoan', 'satria', 'kesatria',
  // Common Indonesian & international male names
  'raka', 'bima', 'surya', 'hendra', 'dimas', 'reza', 'arif', 'eko', 'agus',
  'galang', 'farhan', 'donny', 'doni', 'bagas', 'fajar', 'tegar', 'krisna',
  'bayu', 'joni', 'wahyu', 'miko', 'budi', 'udin', 'ahmad', 'abdul', 'muhammad',
  'muhamad', 'mohammad', 'adi', 'adit', 'aditya', 'adri', 'adrian', 'afif',
  'agung', 'aji', 'akbar', 'alam', 'aldi', 'aldo', 'alex', 'alexander', 'alfan',
  'alfi', 'alfian', 'ali', 'alif', 'alvin', 'amin', 'amir', 'amri', 'andi',
  'andra', 'andre', 'andreas', 'andri', 'andika', 'angga', 'anggi', 'anton',
  'antoni', 'anwar', 'ardi', 'ardian', 'ardiansyah', 'ari', 'arie', 'arief',
  'aris', 'arman', 'arya', 'asep', 'asri', 'awan', 'aziz', 'badru', 'bagus',
  'bahri', 'bambang', 'bastian', 'benny', 'bento', 'billy', 'bintang', 'bobby',
  'bram', 'bryan', 'cahyo', 'candra', 'chandra', 'christian', 'dadang', 'danang',
  'dani', 'daniel', 'danu', 'daris', 'darma', 'darmawan', 'david', 'dede',
  'deden', 'dedi', 'dedy', 'deni', 'denis', 'denny', 'deri', 'derry', 'dewa',
  'dicky', 'didik', 'dika', 'dikri', 'diky', 'dimitri', 'dio', 'dodi', 'dony',
  'dwi', 'eddy', 'edi', 'edo', 'edward', 'efendi', 'ega', 'egi', 'endra',
  'epul', 'erfan', 'eric', 'erik', 'erwin', 'fachri', 'fadil', 'fadhil', 'fadli',
  'fahmi', 'fahri', 'faiz', 'faizal', 'faisal', 'fakhrul', 'faqih', 'farid',
  'faris', 'fariz', 'fathan', 'fathur', 'fauzan', 'fauzi', 'febri', 'febrian',
  'felix', 'ferdi', 'ferdy', 'feri', 'ferry', 'fajar', 'fikri', 'firman',
  'fitra', 'frans', 'fuad', 'galih', 'gama', 'gani', 'gary', 'gerry', 'gibran',
  'gifari', 'gilang', 'gino', 'gio', 'gugun', 'gunawan', 'gus', 'gusti',
  'habib', 'habibi', 'hadi', 'hafid', 'hafiz', 'haikal', 'hakim', 'halim',
  'hamdan', 'hamid', 'hamzah', 'hanafi', 'handoko', 'hanif', 'hari', 'haris',
  'harun', 'hary', 'hasan', 'hasbi', 'hendi', 'hendrawan', 'hendri', 'hendrik',
  'hendro', 'hengky', 'heri', 'herman', 'heru', 'hidayat', 'hilman', 'hilmi',
  'husein', 'ibnu', 'ibrahim', 'ichsan', 'idris', 'ihsan', 'ikbal', 'ikhlas',
  'ikhsan', 'ilham', 'ilyas', 'imam', 'iman', 'imron', 'indra', 'iqbal',
  'irfan', 'irwan', 'irwansyah', 'isa', 'iskandar', 'ismail', 'ivan', 'iwan',
  'jafar', 'jaka', 'jamal', 'jamil', 'januar', 'jaya', 'jefri', 'jeffry',
  'johan', 'johannes', 'joko', 'jonathan', 'joseph', 'joshua', 'juan', 'juli',
  'julian', 'junaedi', 'junaidi', 'kabul', 'kamal', 'karim', 'karel', 'kelvin',
  'kemal', 'kenji', 'kenzo', 'kevin', 'khairul', 'khalid', 'kharis', 'kholid',
  'kiki', 'komar', 'koko', 'kukuh', 'kurnia', 'kurniawan', 'kusuma', 'lutfi',
  'luthfi', 'lukman', 'luqman', 'mahdi', 'mahendra', 'mahmud', 'malik',
  'mamad', 'maman', 'mansur', 'marco', 'mardi', 'mario', 'markus', 'martin',
  'maruf', 'maulana', 'michael', 'miftah', 'mirza', 'misbah', 'moch', 'moh',
  'muh', 'mubin', 'muhammad', 'muhsin', 'mukhlis', 'mukti', 'mulyadi',
  'mulyono', 'munir', 'musa', 'mustofa', 'nafis', 'nanda', 'nandi', 'nanang',
  'nasir', 'naufal', 'nico', 'niko', 'nizar', 'nofal', 'noval', 'nugraha',
  'nugroho', 'nurdin', 'nurhadi', 'oka', 'oki', 'okky', 'okta', 'omar',
  'oscar', 'otto', 'panji', 'pandu', 'parman', 'parto', 'pasha', 'patrick',
  'paul', 'paulus', 'permana', 'peter', 'petrus', 'prabowo', 'pradana',
  'pramono', 'prasetyo', 'pratama', 'prayoga', 'primus', 'purnama', 'purnomo',
  'purwanto', 'raden', 'radit', 'raditya', 'rafa', 'rafael', 'rafi', 'rafli',
  'ragil', 'rahardjo', 'rahmat', 'raihan', 'rama', 'ramadhan', 'ramdan',
  'randi', 'randy', 'rangga', 'rasyid', 'rayhan', 'raymond', 'razi', 'rendi',
  'rendra', 'rendy', 'reno', 'revan', 'rey', 'reyhan', 'reza', 'rian', 'ricardo',
  'richard', 'ricky', 'rico', 'ridho', 'ridwan', 'rifai', 'rifki', 'rifqi',
  'riki', 'rikky', 'riko', 'rio', 'riswan', 'rival', 'rivaldo', 'riyan',
  'rizal', 'rizki', 'rizky', 'robbi', 'robby', 'robert', 'robin', 'rofiq',
  'rohman', 'rohmat', 'rohim', 'roman', 'romi', 'romy', 'ronald', 'roni',
  'rony', 'roy', 'ruben', 'rudi', 'rudy', 'rukman', 'rusdi', 'ruslan',
  'rustam', 'ryan', 'sabar', 'sabri', 'saeful', 'saiful', 'sakti', 'saleh',
  'salim', 'salman', 'sam', 'samsul', 'samuel', 'sandi', 'sandy', 'santoso',
  'saputra', 'sarif', 'satrio', 'setiawan', 'setyo', 'sholeh', 'sidik',
  'sigit', 'simon', 'slamet', 'sobar', 'sofian', 'sofyan', 'soleh', 'solihin',
  'soni', 'sony', 'steven', 'subhan', 'sucipto', 'sudirman', 'sugeng',
  'sugiarto', 'sugiono', 'suherman', 'sukma', 'sukri', 'sulaiman', 'sulistyo',
  'sumardi', 'sunandar', 'sunardi', 'sunaryo', 'supardi', 'suparman', 'supri',
  'supriyadi', 'supriyanto', 'suryo', 'susanto', 'susilo', 'sutisna', 'sutrisno',
  'suwandi', 'syafi', 'syafii', 'syahputra', 'syahril', 'syahrul', 'syaiful',
  'syamsul', 'syarif', 'taufan', 'taufik', 'taufiq', 'tedi', 'teddy', 'teguh',
  'thomas', 'tio', 'tirta', 'tito', 'toha', 'tomi', 'tommy', 'toni', 'tony',
  'topik', 'tri', 'triono', 'tulus', 'umar', 'usman', 'vino', 'wahid',
  'wawan', 'wibowo', 'widodo', 'wijaya', 'wildan', 'william', 'willy', 'wira',
  'wirawan', 'wisnu', 'yadi', 'yahya', 'yan', 'yanto', 'yanuar', 'yasin',
  'yasir', 'yoga', 'yogi', 'yohan', 'yohanes', 'yoko', 'yopi', 'yosef',
  'yosep', 'yuda', 'yudha', 'yudhi', 'yudi', 'yudistira', 'yuga', 'yulianto',
  'yunus', 'yusril', 'yusuf', 'zaenal', 'zain', 'zainal', 'zaki', 'zakaria',
  'zaky', 'zidan', 'zidane', 'zulfikar', 'zulham', 'zulkifli',
]);

const FEMALE_LONG_PREFIXES = [
  'putri', 'irina', 'nadia', 'nadya', 'citra', 'melati', 'lestari', 'wulan',
  'cantik', 'cewek', 'cewe', 'queen', 'princess', 'ukhti', 'aisyah', 'zahra',
  'nabila', 'anisa', 'annisa', 'fatimah', 'kartika', 'salsabila', 'amanda',
  'jessica', 'natasha', 'olivia', 'sabrina', 'silvia', 'vanessa', 'kirana',
  'anggun', 'mutiara', 'shinta', 'syifa', 'ratna', 'indira', 'larasati',
  'bidadari', 'geulis', 'permaisuri',
];

const MALE_LONG_PREFIXES = [
  'putra', 'hendra', 'farhan', 'bagas', 'wahyu', 'rizky', 'rizki', 'muhammad',
  'ahmad', 'satria', 'cowok', 'cowo', 'pangeran', 'kakek', 'saputra', 'pratama',
  'kurniawan', 'setiawan', 'hidayat', 'ramadhan', 'maulana', 'ilham', 'taufik',
];

function tokenizeUsername(username: string): string[] {
  const cleaned = username
    .replace(/^@+/, '')
    // Split camelCase boundaries before lowercasing
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();

  return cleaned
    .split(/[^a-z]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

/**
 * Detects whether a TikTok/game username appears female or male.
 * Returns 'female' when female cues are found and stronger than male cues; otherwise 'male'.
 */
export function detectUsernameGender(username?: string): 'female' | 'male' {
  if (!username) return 'male';
  const tokens = tokenizeUsername(username);

  let femaleScore = 0;
  let maleScore = 0;

  for (const token of tokens) {
    if (FEMALE_TOKENS.has(token)) femaleScore += 2;
    if (MALE_TOKENS.has(token)) maleScore += 2;
  }

  // Fallback for concatenated usernames like "putriwulan99" or "sitinurhaliza"
  if (femaleScore === 0 && maleScore === 0) {
    const squashed = username.replace(/[^a-zA-Z]/g, '').toLowerCase();
    for (const prefix of MALE_LONG_PREFIXES) {
      if (squashed.includes(prefix)) {
        maleScore += 2;
        break;
      }
    }
    for (const prefix of FEMALE_LONG_PREFIXES) {
      if (squashed.includes(prefix)) {
        femaleScore += 2;
        break;
      }
    }
  }

  return femaleScore > maleScore ? 'female' : 'male';
}

export function resolveNpcVoiceId(username?: string): 'irina' | 'putra' {
  return detectUsernameGender(username) === 'female' ? 'irina' : 'putra';
}

export function resolveGuardVoiceId(params: {
  mood?: GuardMood;
  guardAnim?: GuardAnimState;
  flagged?: boolean;
}): 'alqis' | 'arunachalam' {
  if (
    params.mood === 'annoyed' ||
    params.mood === 'furious' ||
    params.guardAnim === 'angry' ||
    params.flagged
  ) {
    return 'arunachalam';
  }
  return 'alqis';
}

export function resolveCharacterVoice(params: {
  speaker: 'GUARD' | 'NPC';
  mood?: GuardMood;
  guardAnim?: GuardAnimState;
  flagged?: boolean;
  username?: string;
  explicitVoiceId?: CharacterVoiceId;
}): CharacterVoiceProfile {
  if (params.explicitVoiceId && VOICE_PROFILES[params.explicitVoiceId]) {
    return VOICE_PROFILES[params.explicitVoiceId];
  }
  if (params.speaker === 'NPC') {
    return VOICE_PROFILES[resolveNpcVoiceId(params.username)];
  }
  return VOICE_PROFILES[
    resolveGuardVoiceId({
      mood: params.mood,
      guardAnim: params.guardAnim,
      flagged: params.flagged,
    })
  ];
}
