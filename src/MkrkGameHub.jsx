import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  collection,
  addDoc,
  getDoc,
} from 'firebase/firestore';
import {
  Sparkles, Users, Play, Volume2, VolumeX, Copy, Check, QrCode,
  Zap, Lock, Unlock, Coins, Shield, AlertTriangle,
  Home, Flame, Radio, CheckCircle2, ChevronLeft, Smartphone,
  Monitor, Shuffle, RotateCcw, Plus, Minus, Award, Sliders, Trash2, RefreshCw
} from 'lucide-react';

// ============================================================================
// FIREBASE INITIALIZATION
// ============================================================================
const envFirebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const hasEnvFirebase = Boolean(envFirebaseConfig.apiKey && envFirebaseConfig.projectId);
const app = hasEnvFirebase ? (getApps().length ? getApp() : initializeApp(envFirebaseConfig)) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;

// ============================================================================
// WEB AUDIO API SOUND EFFECTS ENGINE
// ============================================================================
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }
  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
  playTone(freq, duration = 0.15, type = 'sine', volume = 0.18, delay = 0) {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + delay);
      gain.gain.setValueAtTime(volume, this.ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + delay + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(this.ctx.currentTime + delay);
      osc.stop(this.ctx.currentTime + delay + duration);
    } catch (e) {}
  }
  buzzer() {
    this.playTone(180, 0.35, 'sawtooth', 0.22);
    this.playTone(150, 0.35, 'square', 0.14, 0.05);
  }
  correct() {
    this.playTone(523.25, 0.12, 'triangle', 0.2, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.2, 0.1);
    this.playTone(783.99, 0.25, 'triangle', 0.22, 0.2);
  }
  wrong() {
    this.playTone(220, 0.2, 'sawtooth', 0.18, 0);
    this.playTone(165, 0.35, 'sawtooth', 0.18, 0.18);
  }
  tick() {
    this.playTone(880, 0.05, 'sine', 0.08);
  }
  reveal() {
    this.playTone(440, 0.1, 'sine', 0.15, 0);
    this.playTone(554.37, 0.1, 'sine', 0.15, 0.08);
    this.playTone(659.25, 0.25, 'sine', 0.2, 0.16);
  }
  click() {
    this.playTone(600, 0.04, 'triangle', 0.09);
  }
}
const sfx = new SoundEngine();

// ============================================================================
// QUESTION BANKS FOR ALL 11 MINI-GAMES
// ============================================================================
const GAMES_LIST = [
  { id: 'speed', title: 'تحدي السرعة', sub: '1 ضد 1 • 50 ثانية • صور', color: '#ff2e63', icon: Zap, badge: 'سريع' },
  { id: 'scratch', title: 'اقشط واخسر', sub: '70 نقطة • 6 تلميحات • 60ث', color: '#ffbe0b', icon: Unlock, badge: 'ذكاء' },
  { id: 'auction', title: 'ورط خويك', sub: 'رؤية سرية • مزاد • 30ث', color: '#7f5af0', icon: Flame, badge: 'حماس' },
  { id: 'cipher', title: 'الشفرة', sub: 'سباي ماستر • كلمة سرية', color: '#00f5d4', icon: Shield, badge: 'جماعي' },
  { id: 'oscar', title: 'الأوسكاري', sub: '60 ثانية • تمثيل سري', color: '#ff6b6b', icon: Award, badge: 'تمثيل' },
  { id: 'hidden', title: 'الجواب المستخبي', sub: 'مثل/فيلم • زر الجرس', color: '#2cb67d', icon: Radio, badge: 'جرس' },
  { id: 'telepathy', title: 'التخاطر', sub: 'معي ولا ضدي؟ • سري', color: '#a855f7', icon: Users, badge: 'توافق' },
  { id: 'distribute', title: 'وزع يا ذيبان', sub: '7 خيارات • 10 عملات', color: '#f59e0b', icon: Coins, badge: 'تكتيك' },
  { id: 'pharaoh', title: 'عون أو فرعون', sub: 'تخمين رقمي جماعي', color: '#38bdf8', icon: Sliders, badge: 'تحدي' },
  { id: 'shakhlel', title: 'شخلل', sub: '4 شرائح • 25% لكل شريحة', color: '#ec4899', icon: Shuffle, badge: 'نفسي' },
  { id: 'silent', title: 'بدون كلام (مخاطرة)', sub: 'عادي نقطة أو مخاطرة نقطتين', color: '#10b981', icon: AlertTriangle, badge: 'مخاطرة' },
];

const SPEED_IMAGES = [
  { label: 'أكل سريع', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=80', answer: 'برجر' },
  { label: 'تطبيقات وتقنية', image: 'https://images.unsplash.com/photo-1611162617474-5b21e879e113?auto=format&fit=crop&w=900&q=80', answer: 'سوشيال ميديا' },
  { label: 'سفر وطيران', image: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=900&q=80', answer: 'طائرة / سفر' },
  { label: 'رياضة', image: 'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=900&q=80', answer: 'كرة قدم' },
  { label: 'قهوة ومشروبات', image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80', answer: 'قهوة' },
];

const SCRATCH_QUESTIONS = [
  {
    category: 'دولة',
    answer: 'اليابان',
    hints: [
      'عملتها الين',
      'تقع في شرق آسيا وتُعرف بأرض الشمس المشرقة',
      'علمها أبيض وفي وسطه دائرة حمراء',
      'عاصمتها طوكيو',
      'تشتهر بالسوشي والأنمي والسيارات',
      'لديها جبل مشهور جداً اسمه فوجي',
    ],
  },
  {
    category: 'أكلة',
    answer: 'الكبسة',
    hints: [
      'طبق رئيسي يُقدّم عادة في الولائم والمناسبات',
      'مكونها الأساسي الأرز طويل الحبة',
      'تُطبخ مع البهارات الصحيحة مثل الهيل والقرنفل واللومي',
      'تُقدم مع سلطة الدقوس الحارة',
      'يُمكن عملها باللحم أو الدجاج أو السمك',
      'تُعد أشهر طبق وطني في المملكة العربية السعودية',
    ],
  },
  {
    category: 'مدينة',
    answer: 'جدة',
    hints: [
      'مدينة ساحلية تاريخية مهمة',
      'تلقب بـ عروس البحر الأحمر',
      'تضم أطول نافورة في العالم (نافورة الملك فهد)',
      'فيها حي تاريخي مسجل في اليونسكو (البلد)',
      'تُعد البوابة الرئيسية للحجاج والمعتمرين',
      'ثاني أكبر مدينة في المملكة العربية السعودية',
    ],
  },
];

const AUCTION_TOPICS = [
  'وحدات قياس', 'أنواع باستا ومعكرونة', 'أنهار حول العالم', 'ماركات ساعات فاخرة',
  'أندية دوري أبطال أوروبا', 'أنواع قهوة ومشروبات كافيه', 'عواصم أوروبية',
  'ألعاب بلايستيشن قديمة', 'حيوانات تبدأ بحرف الألف أو الباء', 'فواكه استوائية',
];

const CIPHER_WORDS = [
  'الصحراء', 'الغواصة', 'القهوة', 'البوصلة', 'النخلة', 'البركان', 'السفينة',
  'القمر', 'المطار', 'الشطرنج', 'الزلزال', 'المكتبة', 'الفانوس', 'الساحل',
];

const OSCAR_LISTS = [
  ['تمثيل أسنان تعورك', 'تقطيع بصل وتبكي', 'واحد يسوق دباب في الزحمة', 'حارس مرمى يصد بلنتي', 'ميكانيكي يغير كفر'],
  ['واحد ضاع في المول', 'يطبخ كبسة ويحترق الرز', 'صياد يصيد سمكة كبيرة', 'طيار وقت الإقلاع', 'حلاق يحلق دقن'],
  ['واحد ناسي كلمة المرور', 'معلق رياضي متحمس', 'سباح ينقذ غريق', 'نادل يشيل صينية ثقيلة', 'مصور زفاف'],
];

const HIDDEN_PROVERBS = [
  {
    type: 'مثل شعبي',
    answer: 'اللي ما يعرف الصقر يشويه',
    parts: [
      { q: 'ضمير موصول عامي يستخدم للإشارة إلى شخص', a: 'اللي' },
      { q: 'عكس كلمة "يعرف" مسبوقة بأداة نفي', a: 'ما يعرف' },
      { q: 'طائر جارح غالي الثمن ويُستخدم في الصيد', a: 'الصقر' },
      { q: 'طريقة طبخ اللحم على الجمر مباشرة', a: 'يشويه' },
    ],
  },
  {
    type: 'فيلم / مثل',
    answer: 'الصبر مفتاح الفرج',
    parts: [
      { q: 'صفة التحمل والانتظار دون تذمر', a: 'الصبر' },
      { q: 'أداة نستخدمها لفتح الأقفال والأبواب', a: 'مفتاح' },
      { q: 'انفراج الهم وزوال الضيق', a: 'الفرج' },
    ],
  },
];

const TELEPATHY_PROMPTS = [
  { q: 'أفضل وجبة سحور أو عشاء آخر الليل؟', mode: 'match' },
  { q: 'دولة تتمنى تسافر لها في الصيف؟', mode: 'match' },
  { q: 'أفضل لاعب كرة قدم في التاريخ؟', mode: 'diff' },
  { q: 'شيء دايماً يضيع منك في البيت؟', mode: 'match' },
  { q: 'مشروب بارد تطلبه من الكافيه؟', mode: 'diff' },
];

const DISTRIBUTE_ROUNDS = [
  { q: 'أي دولة تمتلك أكبر عدد من الجزر في العالم؟', options: ['السويد', 'إندونيسيا', 'الفلبين', 'اليابان', 'النرويج', 'كندا', 'المالديف'], correctIndex: 0 },
  { q: 'ما هو أسرع حيوان بحري في العالم؟', options: ['سمك الشراع', 'الدلفين', 'القرش الأبيض', 'الحوت القاتل', 'التونة', 'فقمة البحر', 'الأخطبوط'], correctIndex: 0 },
  { q: 'في أي عام تأسس نادي الهلال السعودي؟', options: ['1954', '1957', '1960', '1952', '1963', '1949', '1958'], correctIndex: 1 },
];

const PHARAOH_QUESTIONS = [
  { q: 'في أي عام تم إطلاق أول جهاز آيفون (iPhone)؟', answer: 2007 },
  { q: 'كم يبلغ عدد دول العالم المعترف بها في الأمم المتحدة تقريباً؟', answer: 193 },
  { q: 'كم ارتفاع برج خليفة بالمتر؟', answer: 828 },
  { q: 'في أي عام استضافت قطر كأس العالم؟', answer: 2022 },
  { q: 'كم عدد أسنان الإنسان البالغ؟', answer: 32 },
];

const SHAKHLEL_QUESTIONS = [
  { q: 'لو ربحت مليون ريال الآن، أول شيء تسويه؟', options: ['أسافر حول العالم', 'أشتري سيارة أحلامي', 'أستثمرها بعقار/أسهم', 'أساعد أهلي وأصدقائي', 'أخبيها في البنك'] },
  { q: 'أكثر شيء ينرفزك في الجلسة مع الشباب؟', options: ['اللي دايماً ماسك جواله', 'اللي يتأخر عن الموعد', 'اللي يقاطع السالفة', 'اللي يبخل بالقطة', 'اللي يغير خطة الطلعة'] },
  { q: 'أفضل وقت عندك للطلعة؟', options: ['الصباح بدري', 'العصر قبل المغرب', 'بعد العشاء مباشرة', 'آخر الليل (12+)', 'أهم شيء يكون ويكند'] },
];

const SILENT_PROMPTS = [
  'القطار السريع', 'برنامج الشيف', 'لعبة ببجي', 'حكم الفيديو VAR', 'أغنية يا طير يا مسافر',
  'كشتة في البر', 'زحمة طريق الملك فهد', 'دكتور أسنان', 'تصوير سناب', 'شاي بالنعناع',
];

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// ============================================================================
// RANDOM PICKER (القرعة العشوائية مع أنيميشن)
// ============================================================================
function RandomPicker({ players, count = 1, onPicked, label = 'قرعة عشوائية لاختيار اللاعبين' }) {
  const [spinning, setSpinning] = useState(false);
  const [previewName, setPreviewName] = useState('');

  const handleSpin = () => {
    if (!players || players.length === 0) return;
    setSpinning(true);
    sfx.click();
    let ticks = 0;
    const interval = setInterval(() => {
      const r = players[Math.floor(Math.random() * players.length)];
      setPreviewName(r?.name || '');
      sfx.tick();
      ticks++;
      if (ticks >= 14) {
        clearInterval(interval);
        setSpinning(false);
        const t1 = players.filter((p) => p.team === 'team1');
        const t2 = players.filter((p) => p.team === 'team2');
        let picked = [];
        if (count === 2 && t1.length > 0 && t2.length > 0) {
          picked = [
            t1[Math.floor(Math.random() * t1.length)],
            t2[Math.floor(Math.random() * t2.length)],
          ];
        } else {
          const shuffled = [...players].sort(() => Math.random() - 0.5);
          picked = shuffled.slice(0, Math.min(count, shuffled.length));
        }
        sfx.reveal();
        onPicked(picked);
      }
    }, 90);
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 p-3 rounded-2xl bg-[#0f0e17] border border-white/10">
      <button
        onClick={handleSpin}
        disabled={spinning || players.length === 0}
        className="px-4 py-2 rounded-xl bg-gradient-to-l from-[#7f5af0] to-[#00f5d4] text-[#0f0e17] font-black text-xs flex items-center gap-2 disabled:opacity-40"
      >
        <Shuffle className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
        {spinning ? `جاري الاختيار... ${previewName}` : label}
      </button>
      {players.length === 0 && (
        <span className="text-[11px] text-[#ffbe0b]">لا يوجد لاعبون متصلون بعد</span>
      )}
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================
export default function MkrkGameHub() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [view, setView] = useState('landing');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [firebaseError, setFirebaseError] = useState('');

  const [roomCode, setRoomCode] = useState('');
  const [roomData, setRoomData] = useState(null);
  const [players, setPlayers] = useState([]);

  const [team1Input, setTeam1Input] = useState('الديرة');
  const [team2Input, setTeam2Input] = useState('حبشتكات');
  const [matchFormat, setMatchFormat] = useState(5);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [playerNameInput, setPlayerNameInput] = useState('');
  const [playerTeamInput, setPlayerTeamInput] = useState('team1');
  const [playerRoleInput, setPlayerRoleInput] = useState('player');
  const [joinedPlayer, setJoinedPlayer] = useState(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const showToast = useCallback((msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    sfx.enabled = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const r = params.get('room');
      if (r && r.length >= 4) {
        setJoinCodeInput(r.toUpperCase().slice(0, 4));
        setView('player');
      }
    } catch (e) {}
  }, []);

  // Wait for Anonymous Auth before attaching Firestore listeners
  useEffect(() => {
    if (!auth) {
      setFirebaseError('لم يتم ضبط متغيرات بيئة Firebase (VITE_FIREBASE_*).');
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    signInAnonymously(auth).catch((err) => {
      setFirebaseError(`فشل تسجيل الدخول المجهول في Firebase: ${err.message}`);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Live Firestore Listeners (only after authReady & user exists)
  useEffect(() => {
    if (!roomCode || !db || !authReady || !user) return;
    const roomRef = doc(db, 'mkrk_rooms', roomCode);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (snap.exists()) {
          setRoomData(snap.data());
          setFirebaseError('');
        }
      },
      (err) => {
        setFirebaseError(`خطأ في قراءة الغرفة (تحقق من قواعد Firestore): ${err.message}`);
      }
    );

    const playersCol = collection(db, 'mkrk_rooms', roomCode, 'players');
    const unsubPlayers = onSnapshot(
      playersCol,
      (snap) => {
        const list = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
        setPlayers(list);
      },
      (err) => {
        setFirebaseError(`خطأ في قراءة اللاعبين (تحقق من قواعد Firestore): ${err.message}`);
      }
    );

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [roomCode, authReady, user]);

  const updateRoom = useCallback(
    async (patch) => {
      if (!roomCode) return;
      setRoomData((prev) => (prev ? { ...prev, ...patch } : prev));
      if (!db || !user) {
        setFirebaseError('غير متصل بـ Firebase — التحديث لم يُحفظ للسيرفر.');
        return;
      }
      try {
        await updateDoc(doc(db, 'mkrk_rooms', roomCode), patch);
      } catch (err) {
        setFirebaseError(`فشل التحديث في Firestore: ${err.message}`);
        showToast('تعذر حفظ التحديث، تحقق من الصلاحيات', 'error');
      }
    },
    [user, roomCode, showToast]
  );

  const handleKickPlayer = async (playerId) => {
    if (!db || !roomCode) return;
    try {
      await deleteDoc(doc(db, 'mkrk_rooms', roomCode, 'players', playerId));
      showToast('تم إزالة اللاعب من الغرفة', 'info');
    } catch (err) {
      showToast(`فشل الإزالة: ${err.message}`, 'error');
    }
  };

  const handleCreateRoom = async () => {
    sfx.click();
    setFirebaseError('');
    if (!db || !user) {
      showToast('انتظر اكتمال الاتصال بـ Firebase أو تحقق من الإعدادات', 'error');
      return;
    }
    const code = generateRoomCode();
    const initialRoom = {
      code,
      hostUid: user.uid,
      team1Name: team1Input.trim() || 'الديرة',
      team2Name: team2Input.trim() || 'حبشتكات',
      team1Score: 0,
      team2Score: 0,
      matchFormat,
      activeGame: null,
      gameState: {},
      createdAt: Date.now(),
    };

    try {
      await setDoc(doc(db, 'mkrk_rooms', code), initialRoom);
      setRoomCode(code);
      setRoomData(initialRoom);
      setPlayers([]); // Start strictly empty (NO demoPlayers)
      showToast(`تم إنشاء الغرفة ${code}!`, 'success');
      setView('host');
    } catch (err) {
      setFirebaseError(`فشل إنشاء الغرفة (تحقق من قواعد Firestore): ${err.message}`);
      showToast('فشل إنشاء الغرفة', 'error');
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    sfx.click();
    const code = joinCodeInput.trim().toUpperCase();
    const name = playerNameInput.trim();
    if (code.length < 4) return setErrorMsg('الرجاء إدخال رمز الغرفة المكون من 4 خانات');
    if (!name) return setErrorMsg('الرجاء إدخال اسمك');
    if (!db || !user) return setErrorMsg('جاري الاتصال بالسيرفر، انتظر ثانية وحاول مرة أخرى.');

    const playerObj = {
      name,
      team: playerTeamInput,
      role: playerRoleInput,
      joinedAt: Date.now(),
      uid: user.uid,
    };

    try {
      const roomRef = doc(db, 'mkrk_rooms', code);
      const snap = await getDoc(roomRef);
      if (!snap.exists()) return setErrorMsg('الغرفة غير موجودة، تأكد من رمز الغرفة أو امسح الباركود مجدداً');
      const docRef = await addDoc(collection(db, 'mkrk_rooms', code, 'players'), playerObj);
      setRoomCode(code);
      setRoomData(snap.data());
      setJoinedPlayer({ id: docRef.id, ...playerObj });
      sfx.reveal();
      showToast('أهلاً بك في غرفة ' + code + '!', 'success');
    } catch (err) {
      setErrorMsg(`خطأ في الانضمام (قواعد Firestore): ${err.message}`);
    }
  };

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined' || !roomCode) return '';
    return `${window.location.origin}?room=${roomCode}`;
  }, [roomCode]);

  const qrImageUrl = useMemo(() => {
    if (!joinUrl) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&bgcolor=16161a&color=00f5d4&data=${encodeURIComponent(joinUrl)}`;
  }, [joinUrl]);

  const copyJoinLink = () => {
    if (!joinUrl) return;
    navigator.clipboard?.writeText(joinUrl).catch(() => {});
    setCopiedLink(true);
    sfx.click();
    showToast('تم نسخ رابط الانضمام!', 'success');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const addScore = (team, amount = 1) => {
    if (!roomData) return;
    if (amount > 0) sfx.correct();
    else sfx.wrong();
    const key = team === 'team1' ? 'team1Score' : 'team2Score';
    updateRoom({ [key]: Math.max(0, (roomData[key] || 0) + amount) });
  };

  const sharedStyles = `
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap');
    body, .font-sans { font-family: 'Cairo', sans-serif !important; background: #0f0e17; color: #fff; }
    .neon-glow-purple { box-shadow: 0 0 28px rgba(127, 90, 240, 0.35); }
    .neon-glow-cyan { box-shadow: 0 0 24px rgba(0, 245, 212, 0.28); }
    .grid-bg {
      background-image: linear-gradient(to right, rgba(127, 90, 240, 0.07) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(127, 90, 240, 0.07) 1px, transparent 1px);
      background-size: 36px 36px;
    }
  `;

  // ------------------------------ LANDING VIEW ------------------------------
  if (view === 'landing') {
    return (
      <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans overflow-x-hidden">
        <style>{sharedStyles}</style>
        <div className="min-h-screen grid-bg flex flex-col items-center justify-center p-4 sm:p-6 relative">
          <div className="absolute top-4 left-4">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="p-3 rounded-xl bg-[#16161a] border border-white/10 hover:border-[#00f5d4] transition text-white/80 hover:text-[#00f5d4]"
            >
              {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>

          {firebaseError && (
            <div className="mb-6 max-w-2xl w-full p-4 rounded-2xl bg-[#ff2e63]/20 border border-[#ff2e63]/50 text-[#ff2e63] text-xs font-bold text-center">
              {firebaseError}
            </div>
          )}

          <div className="text-center mb-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#7f5af0]/20 border border-[#7f5af0]/40 text-[#00f5d4] text-sm font-bold mb-4">
              <Sparkles className="w-4 h-4" /> مستوحاة من تحديات أبو عمر (BO3OMAR22)
            </div>
            <h1 className="text-5xl sm:text-7xl font-black tracking-tight mb-3 bg-gradient-to-l from-[#00f5d4] via-[#7f5af0] to-[#ff2e63] bg-clip-text text-transparent">
              مكرك • MKRK
            </h1>
            <p className="text-white/70 text-base sm:text-lg leading-relaxed">
              منصة ألعاب التجمعات والتحديات الجماعية المباشرة — افتح شاشة الهوست، خل الشباب يمسحون الباركود بجوالاتهم، وابدأ الحماس مع 11 لعبة كاملة!
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">
            <div className="bg-[#16161a]/90 backdrop-blur-xl border border-[#7f5af0]/40 rounded-3xl p-6 sm:p-8 neon-glow-purple flex flex-col justify-between">
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#7f5af0]/20 text-[#7f5af0] flex items-center justify-center mb-4">
                  <Monitor className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-black mb-2">إنشاء غرفة (شاشة الهوست)</h2>
                <p className="text-white/60 text-sm mb-6">للشاشة الكبيرة أو الكمبيوتر. أنشئ غرفة مع باركود QR فوري وتحكم بكل الألعاب والنتائج.</p>
                <div className="space-y-3 mb-6">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-white/60 mb-1 block">اسم الفريق الأول</label>
                      <input value={team1Input} onChange={(e) => setTeam1Input(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#00f5d4] outline-none text-sm font-bold" />
                    </div>
                    <div>
                      <label className="text-xs text-white/60 mb-1 block">اسم الفريق الثاني</label>
                      <input value={team2Input} onChange={(e) => setTeam2Input(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#ff2e63] outline-none text-sm font-bold" />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[{ val: 5, label: 'أفضل من 5' }, { val: 7, label: 'أفضل من 7' }, { val: 0, label: 'لعب حر' }].map((opt) => (
                      <button
                        key={opt.val}
                        onClick={() => setMatchFormat(opt.val)}
                        className={`py-2 rounded-xl text-xs font-bold border transition ${matchFormat === opt.val ? 'bg-[#7f5af0] border-[#7f5af0] text-white' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <button
                onClick={handleCreateRoom}
                disabled={!authReady}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-[#7f5af0] to-[#ff2e63] font-black text-base flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Play className="w-5 h-5 fill-current" /> إنشاء غرفة أونلاين (باركود)
              </button>
            </div>

            <div className="bg-[#16161a]/90 backdrop-blur-xl border border-[#00f5d4]/30 rounded-3xl p-6 sm:p-8 neon-glow-cyan flex flex-col justify-between">
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#00f5d4]/15 text-[#00f5d4] flex items-center justify-center mb-4">
                  <Smartphone className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-black mb-2">انضمام كلاعب (من الجوال)</h2>
                <p className="text-white/60 text-sm mb-6">امسح الباركود الظاهر على شاشة الهوست أو أدخل رمز الغرفة لتستخدم جوالك في التفاعل المباشر.</p>
                <div className="bg-[#0f0e17] rounded-2xl p-4 border border-white/10 space-y-2 text-xs text-white/70 mb-6">
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#00f5d4]" /> واجهة مرنة تتغير تلقائياً حسب اللعبة</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#00f5d4]" /> أدوار سرية للسباي ماستر والممثل والمزايد</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#00f5d4]" /> توزيع العملات والشرائح والكتابة السرية</div>
                </div>
              </div>
              <button onClick={() => { sfx.click(); setView('player'); }} className="w-full py-3.5 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black text-base flex items-center justify-center gap-2">
                <QrCode className="w-5 h-5" /> الدخول كلاعب
              </button>
            </div>
          </div>
        </div>
        {toast && <Toast toast={toast} />}
      </div>
    );
  }

  // ------------------------------ PLAYER VIEW -------------------------------
  if (view === 'player') {
    return (
      <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans p-4 flex flex-col">
        <style>{sharedStyles}</style>
        <header className="flex items-center justify-between mb-6">
          <button onClick={() => { setView('landing'); setJoinedPlayer(null); }} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold">
            <Home className="w-4 h-4" /> الرئيسية
          </button>
          <div className="text-lg font-black text-[#00f5d4]">مكرك • الجوال</div>
          <button onClick={() => setSoundEnabled(!soundEnabled)} className="p-2 rounded-xl bg-white/5 border border-white/10">
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </header>

        {firebaseError && (
          <div className="mb-4 max-w-md w-full mx-auto p-3 rounded-xl bg-[#ff2e63]/20 border border-[#ff2e63]/40 text-[#ff2e63] text-xs font-bold text-center">
            {firebaseError}
          </div>
        )}

        {!joinedPlayer ? (
          <form onSubmit={handleJoinRoom} className="max-w-md w-full mx-auto bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-4">
            <h2 className="text-xl font-black text-center">ادخل بياناتك للانضمام</h2>
            {errorMsg && <div className="p-3 rounded-xl bg-[#ff2e63]/20 border border-[#ff2e63]/40 text-[#ff2e63] text-xs font-bold text-center">{errorMsg}</div>}
            <input value={joinCodeInput} onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase().slice(0, 4))} placeholder="رمز الغرفة (مثال: AB12)" className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center text-2xl font-black tracking-widest uppercase" />
            <input value={playerNameInput} onChange={(e) => setPlayerNameInput(e.target.value)} placeholder="اكتب اسمك..." className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 font-bold" />
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setPlayerTeamInput('team1')} className={`py-3 rounded-xl font-bold text-sm border ${playerTeamInput === 'team1' ? 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4]' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}>الفريق الأول</button>
              <button type="button" onClick={() => setPlayerTeamInput('team2')} className={`py-3 rounded-xl font-bold text-sm border ${playerTeamInput === 'team2' ? 'bg-[#ff2e63]/20 border-[#ff2e63] text-[#ff2e63]' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}>الفريق الثاني</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setPlayerRoleInput('player')} className={`py-2.5 rounded-xl font-bold text-xs border ${playerRoleInput === 'player' ? 'bg-[#7f5af0]/20 border-[#7f5af0] text-white' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}>لاعب عادي</button>
              <button type="button" onClick={() => setPlayerRoleInput('spymaster')} className={`py-2.5 rounded-xl font-bold text-xs border ${playerRoleInput === 'spymaster' ? 'bg-[#ffbe0b]/20 border-[#ffbe0b] text-[#ffbe0b]' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}>سباي ماستر</button>
            </div>
            <button type="submit" disabled={!authReady} className="w-full py-3.5 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black text-base disabled:opacity-50">دخول الغرفة الآن</button>
          </form>
        ) : (
          <PlayerController roomData={roomData} player={joinedPlayer} players={players} updateRoom={updateRoom} showToast={showToast} />
        )}
        {toast && <Toast toast={toast} />}
      </div>
    );
  }

  // ------------------------------- HOST VIEW --------------------------------
  return (
    <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans flex flex-col">
      <style>{sharedStyles}</style>
      <header className="sticky top-0 z-40 bg-[#16161a]/95 backdrop-blur-md border-b border-white/10 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button onClick={() => { sfx.click(); setView('landing'); }} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10"><Home className="w-5 h-5" /></button>
            {roomData?.activeGame && (
              <button onClick={() => { sfx.click(); updateRoom({ activeGame: null, gameState: {} }); }} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7f5af0]/20 border border-[#7f5af0]/40 text-xs font-bold text-[#00f5d4]">
                <ChevronLeft className="w-4 h-4 rotate-180" /> الألعاب
              </button>
            )}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0f0e17] border border-white/10">
              <span className="text-[11px] text-white/50">رمز الغرفة</span>
              <span className="font-black text-[#00f5d4] tracking-widest">{roomCode}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5 mx-auto">
            <div className="flex items-center gap-2 bg-[#00f5d4]/10 border border-[#00f5d4]/30 px-3 py-1.5 rounded-2xl">
              <button onClick={() => addScore('team1', -1)} className="p-1 rounded-lg hover:bg-white/10 text-white/60"><Minus className="w-3.5 h-3.5" /></button>
              <div className="text-center min-w-[60px]">
                <div className="text-[10px] font-bold text-[#00f5d4] truncate max-w-[85px]">{roomData?.team1Name}</div>
                <div className="text-xl font-black leading-none">{roomData?.team1Score || 0}</div>
              </div>
              <button onClick={() => addScore('team1', 1)} className="p-1 rounded-lg bg-[#00f5d4]/20 text-[#00f5d4]"><Plus className="w-3.5 h-3.5" /></button>
            </div>
            <span className="text-white/30 font-black text-sm">VS</span>
            <div className="flex items-center gap-2 bg-[#ff2e63]/10 border border-[#ff2e63]/30 px-3 py-1.5 rounded-2xl">
              <button onClick={() => addScore('team2', -1)} className="p-1 rounded-lg hover:bg-white/10 text-white/60"><Minus className="w-3.5 h-3.5" /></button>
              <div className="text-center min-w-[60px]">
                <div className="text-[10px] font-bold text-[#ff2e63] truncate max-w-[85px]">{roomData?.team2Name}</div>
                <div className="text-xl font-black leading-none">{roomData?.team2Score || 0}</div>
              </div>
              <button onClick={() => addScore('team2', 1)} className="p-1 rounded-lg bg-[#ff2e63]/20 text-[#ff2e63]"><Plus className="w-3.5 h-3.5" /></button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => setSoundEnabled(!soundEnabled)} className="p-2 rounded-xl bg-white/5 border border-white/10">
              {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {firebaseError && (
        <div className="max-w-7xl w-full mx-auto px-4 pt-3">
          <div className="p-3 rounded-xl bg-[#ff2e63]/20 border border-[#ff2e63]/40 text-[#ff2e63] text-xs font-bold text-center">
            {firebaseError}
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
        {!roomData?.activeGame ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-[#16161a] border border-white/10 rounded-3xl p-5 text-center">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00f5d4] mb-2">
                  <QrCode className="w-4 h-4" /> امسح الباركود للانضمام من جوالك
                </div>
                <div className="bg-[#0f0e17] p-3 rounded-2xl inline-block border border-[#00f5d4]/30 mb-3">
                  {qrImageUrl ? <img src={qrImageUrl} alt="QR Code" className="w-44 h-44 rounded-xl" /> : <div className="w-44 h-44 flex items-center justify-center text-white/30 text-xs">جاري التحميل...</div>}
                </div>
                <div className="text-3xl font-black tracking-[0.25em] text-[#ffbe0b] mb-3">{roomCode}</div>
                <button onClick={copyJoinLink} className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center justify-center gap-2">
                  {copiedLink ? <Check className="w-4 h-4 text-[#00f5d4]" /> : <Copy className="w-4 h-4" />}
                  {copiedLink ? 'تم نسخ الرابط!' : 'نسخ رابط الانضمام المباشر'}
                </button>
              </div>

              <div className="bg-[#16161a] border border-white/10 rounded-3xl p-5">
                <h3 className="font-black text-sm flex items-center gap-2 mb-3">
                  <Users className="w-4 h-4 text-[#7f5af0]" /> اللاعبين المتصلين ({players.length})
                </h3>
                {players.length === 0 ? (
                  <p className="text-xs text-white/40 text-center py-4">في انتظار دخول الشباب عبر الباركود...</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {players.map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0f0e17] border border-white/5 text-xs">
                        <span className="font-bold">{p.name}</span>
                        <div className="flex items-center gap-1.5">
                          {p.role === 'spymaster' && <span className="px-1.5 py-0.5 rounded bg-[#ffbe0b]/20 text-[#ffbe0b] text-[10px] font-bold">سباي</span>}
                          <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${p.team === 'team1' ? 'bg-[#00f5d4]/20 text-[#00f5d4]' : 'bg-[#ff2e63]/20 text-[#ff2e63]'}`}>
                            {p.team === 'team1' ? roomData?.team1Name : roomData?.team2Name}
                          </span>
                          <button onClick={() => handleKickPlayer(p.id)} title="إزالة اللاعب" className="p-1 rounded hover:bg-[#ff2e63]/20 text-white/40 hover:text-[#ff2e63]">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-8">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-2xl font-black">اختر اللعبة من قائمة مكرك</h2>
                  <p className="text-xs text-white/50">11 تحدي كامل جاهز للعب مع المزامنة الفورية</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-white/70">
                  {roomData?.matchFormat ? `أفضل من ${roomData.matchFormat}` : 'لعب حر'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {GAMES_LIST.map((g) => {
                  const Icon = g.icon;
                  return (
                    <button key={g.id} onClick={() => { sfx.click(); updateRoom({ activeGame: g.id, gameState: { roundId: Date.now(), phase: 'idle' } }); }} className="group text-right bg-[#16161a] hover:bg-[#1e1e26] border border-white/10 hover:border-white/25 rounded-2xl p-4 transition relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-1.5 h-full opacity-80" style={{ backgroundColor: g.color }} />
                      <div className="flex items-start justify-between mb-3">
                        <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${g.color}22`, color: g.color }}>
                          <Icon className="w-6 h-6" />
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white/5 text-[10px] font-bold text-white/70">{g.badge}</span>
                      </div>
                      <h3 className="font-black text-base mb-1 group-hover:text-[#00f5d4] transition">{g.title}</h3>
                      <p className="text-xs text-white/50">{g.sub}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <ActiveGameHost
            gameId={roomData.activeGame}
            roomData={roomData}
            players={players}
            updateRoom={updateRoom}
            addScore={addScore}
          />
        )}
      </main>
      {toast && <Toast toast={toast} />}
    </div>
  );
}

function Toast({ toast }) {
  return (
    <div className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl font-bold text-sm shadow-2xl border ${
      toast.type === 'success' ? 'bg-[#00f5d4] text-[#0f0e17] border-[#00f5d4]' :
      toast.type === 'error' ? 'bg-[#ff2e63] text-white border-[#ff2e63]' :
      'bg-[#16161a] text-white border-white/20'
    }`}>
      {toast.msg}
    </div>
  );
}

// ============================================================================
// FLEXIBLE PLAYER CONTROLLER (مرن حسب اللعبة والدور فقط)
// ============================================================================
function PlayerController({ roomData, player, players, updateRoom, showToast }) {
  const [textInput, setTextInput] = useState('');
  const [numberInput, setNumberInput] = useState('');
  const [coins, setCoins] = useState([0, 0, 0, 0, 0, 0, 0]);
  const [chips, setChips] = useState([0, 0, 0, 0, 0]);
  const [submitted, setSubmitted] = useState(false);

  const activeGame = roomData?.activeGame;
  const gs = roomData?.gameState || {};

  useEffect(() => {
    setSubmitted(false);
    setTextInput('');
    setNumberInput('');
    setCoins([0, 0, 0, 0, 0, 0, 0]);
    setChips([0, 0, 0, 0, 0]);
  }, [activeGame, gs?.roundId]);

  const isSelectedForTurn = gs.turnPlayerId === player.id;
  const isSpeedDuelist = gs.p1Id === player.id || gs.p2Id === player.id;

  const renderGameUI = () => {
    switch (activeGame) {
      case 'speed': {
        const activeName = gs.turnPlayerId === gs.p1Id ? gs.p1Name : gs.p2Name;
        const myTime = gs.p1Id === player.id ? gs.t1 : gs.t2;
        const oppTime = gs.p1Id === player.id ? gs.t2 : gs.t1;
        return (
          <div className="w-full space-y-4">
            <div className="flex justify-between text-xs font-bold bg-[#0f0e17] px-3 py-2 rounded-xl border border-white/10">
              <span className="text-[#00f5d4]">{gs.p1Name || 'لاعب 1'}: {gs.t1 ?? 50}s</span>
              <span className="text-[#ff2e63]">{gs.p2Name || 'لاعب 2'}: {gs.t2 ?? 50}s</span>
            </div>
            {gs.image && (
              <div className="relative rounded-2xl overflow-hidden border border-white/10 aspect-video bg-[#0f0e17]">
                <img src={gs.image} alt="تحدي السرعة" className="w-full h-full object-cover" />
                {gs.freeze && (
                  <div className="absolute inset-0 bg-[#0f0e17]/80 flex items-center justify-center text-lg font-black text-[#ff2e63]">
                    تجميد 3 ثوانٍ ❄️
                  </div>
                )}
              </div>
            )}
            <div className="text-xs font-bold text-[#ffbe0b]">
              الدور الآن: {activeName || 'بانتظار القرعة...'}
            </div>
            {isSpeedDuelist ? (
              isSelectedForTurn ? (
                <div className="space-y-2">
                  <div className="text-xs text-[#00f5d4]">وقتك المتبقي: {myTime ?? 50}s</div>
                  <button
                    disabled={!!gs.freeze || gs.phase !== 'playing'}
                    onClick={() => {
                      sfx.click();
                      updateRoom({ gameState: { ...gs, pendingAnswerBy: player.id, pendingAnswerName: player.name } });
                      showToast('تم إرسال ضغطتك للهوست!', 'success');
                    }}
                    className="w-full py-5 rounded-2xl bg-gradient-to-l from-[#00f5d4] to-[#7f5af0] text-[#0f0e17] font-black text-xl disabled:opacity-40"
                  >
                    {gs.freeze ? 'مجمّد 3 ثوانٍ...' : 'جاوبت!'}
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-xs font-bold text-white/70">
                  الخصم على الخط الآن — وقته: {oppTime ?? 50}s
                </div>
              )
            ) : (
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-white/50">
                متابعة فقط — الدور عند {activeName || 'اللاعبين المختارين'}
              </div>
            )}
          </div>
        );
      }

      case 'scratch':
        return (
          <div className="space-y-3">
            <Unlock className="w-12 h-12 text-[#ffbe0b] mx-auto" />
            <div className="font-black text-lg">تابع شاشة الهوست</div>
            <p className="text-xs text-white/60">هذه اللعبة لا تحتاج أزرار على الجوال — الفريق النشط: {gs.activeTeam === 'team2' ? roomData?.team2Name : roomData?.team1Name}</p>
          </div>
        );

      case 'auction': {
        const isBidder = gs.bidder1Id === player.id || gs.bidder2Id === player.id;
        return (
          <div className="w-full space-y-4">
            {isBidder && gs.phase === 'bidding' && (
              <>
                <div className="text-xs text-[#ffbe0b] font-bold">السؤال السري (لك فقط، لا تقوله لخويك!)</div>
                <div className="p-4 rounded-2xl bg-[#0f0e17] border border-[#7f5af0]/50 font-black text-lg text-[#00f5d4]">
                  {gs.topic || 'بانتظار الهوست...'}
                </div>
                <div className="text-sm font-black">أعلى مزايدة حالياً: {gs.bid || 0}</div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => {
                      sfx.click();
                      updateRoom({ gameState: { ...gs, bid: (gs.bid || 0) + 1, highestTeam: player.team, highestPlayerName: player.name } });
                    }}
                    className="py-3 rounded-xl bg-[#7f5af0] font-black"
                  >
                    +1 مزايدة
                  </button>
                  <button
                    onClick={() => {
                      sfx.wrong();
                      const winnerTeam = player.team === 'team1' ? 'team2' : 'team1';
                      updateRoom({ gameState: { ...gs, phase: 'executing', highestTeam: winnerTeam, withdrewBy: player.name } });
                    }}
                    className="py-3 rounded-xl bg-[#ff2e63] font-black"
                  >
                    انسحاب
                  </button>
                </div>
              </>
            )}
            {gs.phase === 'executing' && (
              <div className="space-y-2">
                <div className="text-4xl font-black text-[#00f5d4]">{gs.execTime ?? 30}s</div>
                <div className="text-sm font-bold">المزاد رسا على: {gs.highestTeam === 'team1' ? roomData?.team1Name : roomData?.team2Name} ({gs.bid || 0})</div>
              </div>
            )}
            {(!isBidder && gs.phase !== 'executing') && (
              <div className="space-y-2">
                <Flame className="w-12 h-12 text-[#7f5af0] mx-auto" />
                <div className="font-black">تابع شاشة الهوست!</div>
                <p className="text-xs text-white/50">السؤال مخفي عنك حتى ينتهي المزاد</p>
              </div>
            )}
          </div>
        );
      }

      case 'cipher':
        return player.role === 'spymaster' ? (
          <div className="w-full space-y-4">
            <div className="text-xs text-[#00f5d4] font-bold">الكلمة السرية (للسباي ماستر فقط)</div>
            <div className="text-3xl font-black py-4 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/40 text-[#ffbe0b]">
              {gs.secretWord || 'بانتظار الهوست...'}
            </div>
            <input value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="تلميح من كلمة واحدة + رقم..." className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center font-bold" />
            <button
              onClick={() => {
                if (!textInput.trim()) return;
                const key = player.team === 'team1' ? 'hint1' : 'hint2';
                updateRoom({ gameState: { ...gs, [key]: textInput.trim() } });
                setSubmitted(true);
                sfx.correct();
              }}
              className="w-full py-3 rounded-xl bg-[#7f5af0] font-black"
            >
              {submitted ? 'تم إرسال التلميح ✓' : 'إرسال التلميح'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <Shield className="w-12 h-12 text-[#00f5d4] mx-auto" />
            <div className="font-black text-lg">أنت تخمّن!</div>
            <div className="p-3 rounded-xl bg-[#0f0e17] border border-white/10 text-sm font-bold text-[#ffbe0b]">
              تلميح فريقك: {(player.team === 'team1' ? gs.hint1 : gs.hint2) || 'بانتظار السباي ماستر...'}
            </div>
          </div>
        );

      case 'oscar':
        return gs.actorId === player.id ? (
          <div className="w-full space-y-4">
            <div className="text-xs text-[#ff6b6b] font-bold">دورك تمثّل! (لك أنت فقط)</div>
            <div className="text-3xl font-black py-6 rounded-2xl bg-[#0f0e17] border border-[#ff6b6b]/40 text-[#ffbe0b]">
              {gs.currentWord || 'بانتظار بدء الهوست...'}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Award className="w-12 h-12 text-[#ff6b6b] mx-auto" />
            <div className="font-black">تابع الممثل: {gs.actorName || 'بانتظار القرعة...'}</div>
          </div>
        );

      case 'hidden':
        return (
          <div className="w-full space-y-4">
            <button
              onClick={() => {
                if (gs.buzzer) return;
                sfx.buzzer();
                updateRoom({ gameState: { ...gs, buzzer: { team: player.team, playerName: player.name, playerId: player.id } } });
                showToast('ضغطت الجرس!', 'success');
              }}
              disabled={!!gs.buzzer || gs.lockedTeam === player.team}
              className={`w-full aspect-square max-w-[240px] mx-auto rounded-full font-black text-3xl flex flex-col items-center justify-center gap-2 border-8 ${
                gs.buzzer || gs.lockedTeam === player.team
                  ? 'bg-white/10 border-white/20 text-white/40'
                  : player.team === 'team1'
                  ? 'bg-gradient-to-b from-[#00f5d4] to-[#00a896] border-[#00f5d4]/40 text-[#0f0e17]'
                  : 'bg-gradient-to-b from-[#ff2e63] to-[#b5173e] border-[#ff2e63]/40 text-white'
              }`}
            >
              <Radio className="w-12 h-12" />
              {gs.lockedTeam === player.team ? 'مقفل (خطأ)' : gs.buzzer ? 'مغلق!' : 'اضغط!'}
            </button>
            {gs.buzzer && <div className="p-3 rounded-xl bg-[#ffbe0b]/20 text-[#ffbe0b] text-sm font-bold">أسرع ضغطة: {gs.buzzer.playerName}</div>}
          </div>
        );

      case 'telepathy': {
        const mySub = gs.submissions?.[player.team];
        return (
          <div className="w-full space-y-4">
            <div className="text-sm font-bold text-[#a855f7]">{gs.prompt || 'بانتظار السؤال...'}</div>
            {gs.phase === 'revealed' ? (
              <div className="p-4 rounded-xl bg-[#0f0e17] border border-white/10 text-sm font-bold">تم كشف الإجابات على شاشة الهوست</div>
            ) : (
              <>
                <input value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder={mySub ? `إجابتك الحالية: ${mySub}` : 'اكتب إجابة فريقك السرية...'} className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center font-bold" />
                <button
                  onClick={() => {
                    if (!textInput.trim()) return;
                    const subs = { ...(gs.submissions || {}), [player.team]: textInput.trim() };
                    updateRoom({ gameState: { ...gs, submissions: subs } });
                    setSubmitted(true);
                    sfx.correct();
                    showToast('تم إرسال الإجابة السرية', 'success');
                  }}
                  className="w-full py-3 rounded-xl bg-[#a855f7] font-black"
                >
                  {submitted || mySub ? 'تعديل الإجابة قبل الكشف ✓' : 'إرسال سري'}
                </button>
              </>
            )}
          </div>
        );
      }

      case 'distribute': {
        const used = coins.reduce((a, b) => a + b, 0);
        return gs.options ? (
          <div className="w-full space-y-3 text-right">
            <div className="text-xs font-bold text-[#ffbe0b] text-center">المتبقي: {10 - used} من 10 عملات</div>
            {gs.options.map((opt, idx) => (
              <div key={idx} className="flex items-center justify-between bg-[#0f0e17] px-3 py-2 rounded-xl border border-white/10">
                <span className="text-xs font-bold">{opt}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => { const next = [...coins]; if (next[idx] > 0) next[idx]--; setCoins(next); }} className="w-7 h-7 rounded-lg bg-white/10 font-bold">-</button>
                  <span className="w-5 text-center font-black text-[#ffbe0b]">{coins[idx]}</span>
                  <button onClick={() => { if (used < 10) { const next = [...coins]; next[idx]++; setCoins(next); } }} className="w-7 h-7 rounded-lg bg-[#ffbe0b] text-[#0f0e17] font-bold">+</button>
                </div>
              </div>
            ))}
            <button
              disabled={used !== 10 || gs.locked}
              onClick={() => {
                const subs = { ...(gs.submissions || {}), [player.team]: coins };
                updateRoom({ gameState: { ...gs, submissions: subs } });
                setSubmitted(true);
                sfx.correct();
                showToast('تم تثبيت الـ 10 عملات!', 'success');
              }}
              className="w-full py-3 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black disabled:opacity-40"
            >
              {submitted ? 'تم الإرسال ✓ (يمكن التعديل قبل القفل)' : used === 10 ? 'تأكيد التوزيع (10 عملات)' : `وزّع ${10 - used} عملات أخرى`}
            </button>
          </div>
        ) : <div className="text-xs text-white/50">بانتظار إرسال الهوست للخيارات...</div>;
      }

      case 'pharaoh': {
        const myGuess = gs.submissions?.[player.id]?.value;
        return (
          <div className="w-full space-y-4">
            <div className="text-sm font-bold text-[#38bdf8]">{gs.question || 'بانتظار السؤال الرقمي...'}</div>
            <input type="number" value={numberInput} onChange={(e) => setNumberInput(e.target.value)} placeholder="اكتب رقمك..." className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center text-2xl font-black" />
            <button
              disabled={gs.locked || !numberInput}
              onClick={() => {
                const subs = { ...(gs.submissions || {}), [player.id]: { name: player.name, team: player.team, value: Number(numberInput) } };
                updateRoom({ gameState: { ...gs, submissions: subs } });
                setSubmitted(true);
                sfx.correct();
                showToast('تم استلام رقمك!', 'success');
              }}
              className="w-full py-3 rounded-xl bg-[#38bdf8] text-[#0f0e17] font-black disabled:opacity-40"
            >
              {submitted || myGuess !== undefined ? `تم الإرسال (${myGuess ?? numberInput}) ✓` : 'إرسال الرقم'}
            </button>
          </div>
        );
      }

      case 'shakhlel': {
        const usedChips = chips.reduce((a, b) => a + b, 0);
        return gs.options ? (
          <div className="w-full space-y-2 text-right">
            <div className="text-xs text-[#ec4899] font-bold text-center mb-1">{gs.question}</div>
            <div className="text-[11px] text-white/60 text-center mb-2">المتبقي: {(4 - usedChips) * 25}% (4 شرائح)</div>
            {gs.options.map((opt, idx) => (
              <div key={idx} className="flex items-center justify-between bg-[#0f0e17] px-3 py-2 rounded-xl border border-white/10">
                <span className="text-xs font-bold">{opt}</span>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => { const next = [...chips]; if (next[idx] > 0) next[idx]--; setChips(next); }} className="w-6 h-6 rounded bg-white/10 text-xs font-bold">-</button>
                  <span className="w-9 text-center text-xs font-black text-[#ec4899]">{chips[idx] * 25}%</span>
                  <button onClick={() => { if (usedChips < 4) { const next = [...chips]; next[idx]++; setChips(next); } }} className="w-6 h-6 rounded bg-[#ec4899] text-white text-xs font-bold">+</button>
                </div>
              </div>
            ))}
            <button
              disabled={usedChips !== 4 || gs.locked}
              onClick={() => {
                const subs = { ...(gs.submissions || {}), [player.team]: chips };
                updateRoom({ gameState: { ...gs, submissions: subs } });
                setSubmitted(true);
                sfx.correct();
                showToast('تم إرسال توزيع الشرائح!', 'success');
              }}
              className="w-full py-3 rounded-xl bg-[#ec4899] font-black text-sm disabled:opacity-40"
            >
              {submitted ? 'تم الإرسال ✓' : usedChips === 4 ? 'إرسال التوزيع (100%)' : `أكمل ${(4 - usedChips) * 25}% للإرسال`}
            </button>
          </div>
        ) : <div className="text-xs text-white/50">بانتظار إرسال الهوست للسؤال...</div>;
      }

      case 'silent':
        return gs.actorId === player.id ? (
          <div className="w-full space-y-4">
            {!gs.mode ? (
              <>
                <div className="text-sm font-black text-[#10b981]">اختر نمطك قبل ما تشوف الكلمة:</div>
                <div className="grid grid-cols-1 gap-3">
                  <button onClick={() => updateRoom({ gameState: { ...gs, mode: 'normal', time: 45 } })} className="py-4 rounded-2xl bg-[#10b981]/20 border border-[#10b981] font-black text-[#10b981]">عادي (نقطة واحدة)</button>
                  <button onClick={() => updateRoom({ gameState: { ...gs, mode: 'risk', time: 20 } })} className="py-4 rounded-2xl bg-[#ff2e63]/20 border border-[#ff2e63] font-black text-[#ff2e63]">مخاطرة (20 ثانية • نقطتان)</button>
                </div>
              </>
            ) : (
              <>
                <div className="text-xs text-[#ffbe0b] font-bold">كلمتك السرية (لا تتكلم!)</div>
                <div className="text-3xl font-black py-6 rounded-2xl bg-[#0f0e17] border border-[#10b981]/50 text-[#00f5d4]">{gs.word}</div>
                {gs.mode === 'risk' && <div className="text-4xl font-black text-[#ff2e63]">{gs.time ?? 20}s</div>}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <AlertTriangle className="w-12 h-12 text-[#10b981] mx-auto" />
            <div className="font-black">الممثل: {gs.actorName || 'بانتظار القرعة...'}</div>
            {gs.mode === 'risk' && <div className="text-3xl font-black text-[#ff2e63]">{gs.time ?? 20}s</div>}
          </div>
        );

      default:
        return (
          <div className="space-y-3">
            <Sparkles className="w-12 h-12 text-[#7f5af0] mx-auto animate-pulse" />
            <h3 className="text-xl font-black">أنت متصل وجاهز!</h3>
            <p className="text-xs text-white/60">بانتظار الهوست يختار اللعبة من الشاشة الرئيسية...</p>
          </div>
        );
    }
  };

  return (
    <div className="max-w-md w-full mx-auto flex-1 flex flex-col gap-4">
      <div className="bg-[#16161a] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <div className="font-black text-lg">{player.name}</div>
          <div className={`text-xs font-bold ${player.team === 'team1' ? 'text-[#00f5d4]' : 'text-[#ff2e63]'}`}>
            {player.team === 'team1' ? roomData?.team1Name : roomData?.team2Name} • {player.role === 'spymaster' ? 'سباي ماستر' : 'لاعب'}
          </div>
        </div>
        <div className="text-center bg-[#0f0e17] px-3 py-1.5 rounded-xl border border-white/10">
          <div className="text-[10px] text-white/50">اللعبة الحالية</div>
          <div className="text-xs font-black text-[#ffbe0b]">{GAMES_LIST.find((g) => g.id === activeGame)?.title || 'اللوبي'}</div>
        </div>
      </div>

      <div className="flex-1 bg-[#16161a] border border-white/10 rounded-3xl p-5 flex flex-col justify-center items-center text-center">
        {renderGameUI()}
      </div>
    </div>
  );
}

// ============================================================================
// HOST GAME ROUTER
// ============================================================================
function ActiveGameHost({ gameId, roomData, players, updateRoom, addScore }) {
  const meta = GAMES_LIST.find((g) => g.id === gameId);
  return (
    <div className="space-y-4">
      <div className="bg-[#16161a] border border-white/10 rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${meta.color}22`, color: meta.color }}>
            <meta.icon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black">{meta.title}</h2>
            <p className="text-xs text-white/50">{meta.sub}</p>
          </div>
        </div>
        <button
          onClick={() => updateRoom({ gameState: { roundId: Date.now(), phase: 'idle' } })}
          className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> تصفير الجولة
        </button>
      </div>

      {gameId === 'speed' && <GameSpeed addScore={addScore} roomData={roomData} players={players} updateRoom={updateRoom} />}
      {gameId === 'scratch' && <GameScratch addScore={addScore} roomData={roomData} updateRoom={updateRoom} />}
      {gameId === 'auction' && <GameAuction addScore={addScore} roomData={roomData} players={players} updateRoom={updateRoom} />}
      {gameId === 'cipher' && <GameCipher updateRoom={updateRoom} roomData={roomData} addScore={addScore} />}
      {gameId === 'oscar' && <GameOscar addScore={addScore} roomData={roomData} players={players} updateRoom={updateRoom} />}
      {gameId === 'hidden' && <GameHidden addScore={addScore} roomData={roomData} updateRoom={updateRoom} />}
      {gameId === 'telepathy' && <GameTelepathy updateRoom={updateRoom} roomData={roomData} addScore={addScore} />}
      {gameId === 'distribute' && <GameDistribute updateRoom={updateRoom} roomData={roomData} addScore={addScore} />}
      {gameId === 'pharaoh' && <GamePharaoh updateRoom={updateRoom} roomData={roomData} addScore={addScore} />}
      {gameId === 'shakhlel' && <GameShakhlel updateRoom={updateRoom} roomData={roomData} addScore={addScore} />}
      {gameId === 'silent' && <GameSilent addScore={addScore} roomData={roomData} players={players} updateRoom={updateRoom} />}
    </div>
  );
}

// ============================================================================
// #1 SPEED CHALLENGE (1 ضد 1 • صور مشتركة • 50ث لكل طرف • تجميد 3ث عقوبة)
// ============================================================================
function GameSpeed({ addScore, roomData, players, updateRoom }) {
  const gs = roomData.gameState || {};
  const [imgIdx, setImgIdx] = useState(0);
  const [customImg, setCustomImg] = useState('');
  const lastStateRef = useRef(null);

  const running = gs.phase === 'playing' && !gs.freeze;
  const activeIsP1 = gs.turnPlayerId === gs.p1Id;

  useEffect(() => {
    if (!running) return;
    const t1 = gs.t1 ?? 50;
    const t2 = gs.t2 ?? 50;
    if (t1 <= 0 || t2 <= 0) {
      sfx.buzzer();
      updateRoom({ gameState: { ...gs, phase: 'ended' } });
      return;
    }
    const timer = setTimeout(() => {
      if (activeIsP1) updateRoom({ gameState: { ...gs, t1: t1 - 1 } });
      else updateRoom({ gameState: { ...gs, t2: t2 - 1 } });
      if ((activeIsP1 ? t1 : t2) <= 6) sfx.tick();
    }, 1000);
    return () => clearTimeout(timer);
  }, [running, gs, activeIsP1, updateRoom]);

  const currentImage = gs.image || SPEED_IMAGES[imgIdx % SPEED_IMAGES.length].image;

  const handleCorrectSwitch = () => {
    lastStateRef.current = { ...gs };
    sfx.correct();
    const nextTurn = activeIsP1 ? gs.p2Id : gs.p1Id;
    const nextIdx = (imgIdx + 1) % SPEED_IMAGES.length;
    setImgIdx(nextIdx);
    updateRoom({
      gameState: {
        ...gs,
        turnPlayerId: nextTurn,
        image: SPEED_IMAGES[nextIdx].image,
        pendingAnswerBy: null,
        freeze: false,
      },
    });
  };

  const handleFreezePenalty = () => {
    lastStateRef.current = { ...gs };
    sfx.wrong();
    // 3-second freeze penalty on the SAME player (no turn switch)
    updateRoom({ gameState: { ...gs, freeze: true } });
    setTimeout(() => {
      updateRoom({ gameState: { ...gs, freeze: false } });
    }, 3000);
  };

  const handleUndo = () => {
    if (!lastStateRef.current) return;
    updateRoom({ gameState: lastStateRef.current });
    lastStateRef.current = null;
  };

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <RandomPicker
        players={players}
        count={2}
        label="قرعة 1 ضد 1 لتحدي السرعة"
        onPicked={(picked) => {
          const p1 = picked[0];
          const p2 = picked[1] || picked[0];
          updateRoom({
            gameState: {
              roundId: Date.now(),
              phase: 'ready',
              p1Id: p1.id,
              p1Name: p1.name,
              p2Id: p2.id,
              p2Name: p2.name,
              turnPlayerId: p1.id,
              t1: 50,
              t2: 50,
              image: SPEED_IMAGES[0].image,
              freeze: false,
            },
          });
        }}
      />

      <div className="flex flex-wrap items-center justify-around gap-4">
        <div className={`px-5 py-3 rounded-2xl border ${activeIsP1 ? 'border-[#00f5d4] bg-[#00f5d4]/10' : 'border-white/10 bg-[#0f0e17]'}`}>
          <div className="text-xs font-bold text-[#00f5d4]">{gs.p1Name || 'لاعب 1'}</div>
          <div className="text-4xl font-black">{gs.t1 ?? 50}s</div>
        </div>
        <div className={`px-5 py-3 rounded-2xl border ${!activeIsP1 && gs.p2Id ? 'border-[#ff2e63] bg-[#ff2e63]/10' : 'border-white/10 bg-[#0f0e17]'}`}>
          <div className="text-xs font-bold text-[#ff2e63]">{gs.p2Name || 'لاعب 2'}</div>
          <div className="text-4xl font-black">{gs.t2 ?? 50}s</div>
        </div>
      </div>

      <div className="relative rounded-3xl overflow-hidden bg-[#0f0e17] border border-white/10 aspect-video max-h-[340px] mx-auto w-full flex items-center justify-center">
        <img src={currentImage} alt="تحدي السرعة" className="w-full h-full object-cover" />
        {gs.freeze && (
          <div className="absolute inset-0 bg-[#0f0e17]/80 flex items-center justify-center text-3xl font-black text-[#ff2e63] animate-pulse">
            عقوبة تجميد 3 ثوانٍ (نفس اللاعب)
          </div>
        )}
        {gs.phase === 'ended' && (
          <div className="absolute inset-0 bg-[#0f0e17]/85 flex items-center justify-center text-3xl font-black text-[#ffbe0b]">
            انتهى الوقت! الفائز: {(gs.t1 ?? 0) > (gs.t2 ?? 0) ? gs.p1Name : gs.p2Name}
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <input value={customImg} onChange={(e) => setCustomImg(e.target.value)} placeholder="رابط صورة بديلة..." className="px-3 py-2 rounded-xl bg-[#0f0e17] border border-white/10 text-xs w-56" />
        <button onClick={() => { if (customImg.trim()) updateRoom({ gameState: { ...gs, image: customImg.trim() } }); setCustomImg(''); }} className="px-3 py-2 rounded-xl bg-white/10 text-xs font-bold flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5" /> استبدال الصورة</button>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => updateRoom({ gameState: { ...gs, phase: gs.phase === 'playing' ? 'paused' : 'playing' } })} className="px-6 py-3 rounded-2xl bg-[#7f5af0] font-black">
          {gs.phase === 'playing' ? 'إيقاف مؤقت' : 'ابدأ العداد'}
        </button>
        <button onClick={handleCorrectSwitch} className="px-6 py-3 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black">
          صح (تحويل الدور)
        </button>
        <button onClick={handleFreezePenalty} className="px-6 py-3 rounded-2xl bg-[#ff2e63] font-black">
          باس / تجميد 3ث (عقوبة)
        </button>
        <button onClick={handleUndo} className="px-4 py-3 rounded-2xl bg-white/10 text-xs font-bold">تراجع عن آخر ضغطة</button>
      </div>
      <div className="pt-3 border-t border-white/10 flex justify-center gap-3">
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+1 لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+1 لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

// ============================================================================
// #2 SCRATCH (سؤال لفريق • تلميحات بيد الهوست • 60ث • تراجع عن التلميح)
// ============================================================================
function GameScratch({ addScore, roomData, updateRoom }) {
  const [qIdx, setQIdx] = useState(0);
  const [revealed, setRevealed] = useState([]);
  const [wrongCount, setWrongCount] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [time, setTime] = useState(60);
  const [running, setRunning] = useState(false);
  const activeTeam = roomData.gameState?.activeTeam || 'team1';

  useEffect(() => {
    if (!running) return;
    if (time <= 0) { setRunning(false); sfx.buzzer(); return; }
    const t = setTimeout(() => setTime((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [running, time]);

  const q = SCRATCH_QUESTIONS[qIdx];
  const currentPoints = wrongCount >= 3 ? 0 : Math.max(10, 70 - revealed.length * 10);

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs text-[#ffbe0b] font-bold">الفئة: {q.category} • الفريق النشط: {activeTeam === 'team1' ? roomData.team1Name : roomData.team2Name}</span>
          <h3 className="text-2xl font-black">النقاط المتبقية: <span className="text-[#00f5d4]">{currentPoints}</span></h3>
        </div>
        <div className="flex items-center gap-3">
          <div className={`text-3xl font-black ${time <= 10 ? 'text-[#ff2e63]' : 'text-[#00f5d4]'}`}>{time}s</div>
          <button onClick={() => setRunning(!running)} className="px-3 py-2 rounded-xl bg-[#7f5af0] text-xs font-black">{running ? 'إيقاف' : 'ابدأ 60ث'}</button>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {q.hints.map((hint, idx) => {
          const isOpen = revealed.includes(idx);
          return (
            <button key={idx} onClick={() => { if (!isOpen) { sfx.reveal(); setRevealed([...revealed, idx]); } }} className={`p-4 rounded-2xl border text-right min-h-[100px] ${isOpen ? 'bg-[#0f0e17] border-[#ffbe0b]/50' : 'bg-[#7f5af0]/15 border-[#7f5af0]/30 text-center flex flex-col items-center justify-center'}`}>
              {isOpen ? <><div className="text-[10px] text-[#ffbe0b] font-bold mb-1">تلميح {idx + 1}</div><div className="text-sm font-bold">{hint}</div></> : <><Lock className="w-6 h-6 text-[#7f5af0] mb-1" /><div className="text-xs font-black">اقشط تلميح {idx + 1} (-10)</div></>}
            </button>
          );
        })}
      </div>
      {showAnswer && <div className="p-4 rounded-2xl bg-[#00f5d4]/20 border border-[#00f5d4]/40 text-center text-2xl font-black text-[#00f5d4]">الإجابة: {q.answer}</div>}
      <div className="flex flex-wrap justify-between gap-3 pt-2">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setRevealed((r) => r.slice(0, -1))} className="px-4 py-2.5 rounded-xl bg-white/10 font-bold text-xs">تراجع عن آخر تلميح</button>
          <button onClick={() => { sfx.wrong(); setWrongCount((w) => Math.min(3, w + 1)); }} className="px-4 py-2.5 rounded-xl bg-[#ff2e63] font-bold text-xs">خطأ ({wrongCount}/3)</button>
          <button onClick={() => { sfx.reveal(); setShowAnswer(true); }} className="px-4 py-2.5 rounded-xl bg-white/10 font-bold text-xs">كشف الإجابة</button>
          <button onClick={() => {
            const nextTeam = activeTeam === 'team1' ? 'team2' : 'team1';
            setQIdx((i) => (i + 1) % SCRATCH_QUESTIONS.length);
            setRevealed([]); setWrongCount(0); setShowAnswer(false); setTime(60); setRunning(false);
            updateRoom({ gameState: { ...roomData.gameState, activeTeam: nextTeam } });
          }} className="px-4 py-2.5 rounded-xl bg-[#7f5af0] font-bold text-xs">السؤال التالي (تبديل الفريق)</button>
        </div>
        <div className="flex gap-2">
          <button onClick={() => addScore(activeTeam, currentPoints)} className="px-4 py-2.5 rounded-xl bg-[#00f5d4] text-[#0f0e17] font-black text-xs">منح {currentPoints} لـ {activeTeam === 'team1' ? roomData.team1Name : roomData.team2Name}</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// #3 AUCTION (قرعة • رؤية سرية • مزايدة وانسحاب • 30ث تنفيذ مشترك)
// ============================================================================
function GameAuction({ addScore, roomData, players, updateRoom }) {
  const [idx, setIdx] = useState(0);
  const gs = roomData.gameState || {};
  const lastBidRef = useRef(null);

  useEffect(() => {
    if (gs.phase !== 'executing') return;
    const t = gs.execTime ?? 30;
    if (t <= 0) { sfx.buzzer(); return; }
    const timer = setTimeout(() => updateRoom({ gameState: { ...gs, execTime: t - 1 } }), 1000);
    return () => clearTimeout(timer);
  }, [gs, updateRoom]);

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <RandomPicker
        players={players}
        count={2}
        label="قرعة لاختيار المزايد السري من كل فريق"
        onPicked={(picked) => {
          const p1 = picked[0];
          const p2 = picked[1] || picked[0];
          updateRoom({
            gameState: {
              roundId: Date.now(),
              phase: 'bidding',
              bidder1Id: p1.id,
              bidder1Name: p1.name,
              bidder2Id: p2.id,
              bidder2Name: p2.name,
              topic: AUCTION_TOPICS[idx],
              bid: 3,
              execTime: 30,
            },
          });
        }}
      />
      <div className="p-6 rounded-3xl bg-[#0f0e17] border border-white/10">
        {gs.phase === 'executing' ? (
          <div className="space-y-2">
            <div className="text-3xl font-black text-[#ffbe0b]">{gs.topic}</div>
            <div className="text-5xl font-black text-[#00f5d4]">{gs.execTime ?? 30}s</div>
          </div>
        ) : (
          <div className="text-lg font-bold text-white/60">السؤال مرسل سراً للمزايدَين فقط: {gs.bidder1Name || '-'} و {gs.bidder2Name || '-'}</div>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => { lastBidRef.current = { ...gs }; updateRoom({ gameState: { ...gs, phase: 'executing', execTime: 30 } }); sfx.reveal(); }} className="px-5 py-3 rounded-2xl bg-[#ffbe0b] text-[#0f0e17] font-black">إرساء المزاد وكشف السؤال (30ث)</button>
        <button onClick={() => { if (lastBidRef.current) updateRoom({ gameState: lastBidRef.current }); }} className="px-5 py-3 rounded-2xl bg-white/10 font-bold text-xs">تراجع عن آخر مزايدة</button>
        <button onClick={() => { setIdx((i) => (i + 1) % AUCTION_TOPICS.length); updateRoom({ gameState: { phase: 'idle' } }); }} className="px-5 py-3 rounded-2xl bg-white/10 font-bold text-xs">موضوع جديد</button>
      </div>
      <div className="pt-4 border-t border-white/10 flex justify-center gap-3">
        <button onClick={() => addScore('team1', gs.bid || 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">نجح {roomData.team1Name} (+{gs.bid || 1})</button>
        <button onClick={() => addScore('team2', gs.bid || 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">نجح {roomData.team2Name} (+{gs.bid || 1})</button>
      </div>
    </div>
  );
}

// ============================================================================
// #4 CIPHER
// ============================================================================
function GameCipher({ updateRoom, roomData, addScore }) {
  const [idx, setIdx] = useState(0);
  const gs = roomData.gameState || {};
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-6 text-center">
      <div className="flex justify-center gap-3">
        <button onClick={() => { sfx.reveal(); updateRoom({ gameState: { roundId: Date.now(), secretWord: CIPHER_WORDS[idx], hint1: '', hint2: '' } }); }} className="px-6 py-3 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black">إرسال الكلمة للسباي ماستر</button>
        <button onClick={() => { setIdx((i) => (i + 1) % CIPHER_WORDS.length); updateRoom({ gameState: {} }); }} className="px-6 py-3 rounded-2xl bg-white/10 font-bold">كلمة جديدة</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/30"><div className="text-xs text-[#00f5d4] font-bold mb-2">تلميح {roomData.team1Name}</div><div className="text-2xl font-black">{gs.hint1 || '...'}</div></div>
        <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#ff2e63]/30"><div className="text-xs text-[#ff2e63] font-bold mb-2">تلميح {roomData.team2Name}</div><div className="text-2xl font-black">{gs.hint2 || '...'}</div></div>
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+1 لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+1 لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

// ============================================================================
// #5 OSCAR (قرعة • 60ث • الكلمة للممثل فقط)
// ============================================================================
function GameOscar({ addScore, roomData, players, updateRoom }) {
  const [listIdx, setListIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [done, setDone] = useState([]);
  const [time, setTime] = useState(60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    if (time <= 0) { setRunning(false); sfx.buzzer(); return; }
    const t = setTimeout(() => setTime((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [running, time]);

  const list = OSCAR_LISTS[listIdx];
  const pushWord = (i, actor = null) => {
    const base = actor ? { actorId: actor.id, actorName: actor.name } : roomData.gameState;
    updateRoom({ gameState: { ...base, currentWord: list[i % list.length] } });
  };

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-5 text-center">
      <RandomPicker players={players} count={1} label="قرعة لاختيار الممثل" onPicked={(p) => { setWordIdx(0); setDone([]); setTime(60); pushWord(0, p[0]); }} />
      <div className="text-5xl font-black text-[#ff6b6b]">{time}s</div>
      <div className="text-sm font-bold text-[#ffbe0b]">الممثل: {roomData.gameState?.actorName || 'بانتظار القرعة'} • المنجز: {done.length}</div>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => setRunning(!running)} className="px-6 py-3 rounded-2xl bg-[#7f5af0] font-black">{running ? 'إيقاف' : 'ابدأ 60 ثانية'}</button>
        <button onClick={() => { sfx.correct(); setDone([...done, list[wordIdx % list.length]]); const n = wordIdx + 1; setWordIdx(n); pushWord(n); }} className="px-6 py-3 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black">صح (+1 والتالية)</button>
        <button onClick={() => { const n = wordIdx + 1; setWordIdx(n); pushWord(n); }} className="px-6 py-3 rounded-2xl bg-white/10 font-bold">تخطي</button>
        <button onClick={() => { setListIdx((i) => (i + 1) % OSCAR_LISTS.length); setDone([]); setWordIdx(0); setTime(60); setRunning(false); }} className="px-6 py-3 rounded-2xl bg-white/10 font-bold">قائمة جديدة</button>
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', done.length)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">إضافة {done.length} لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', done.length)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">إضافة {done.length} لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

// ============================================================================
// #6 HIDDEN (جرس يقفّل على الكل • قفل بعد الخطأ الأول)
// ============================================================================
function GameHidden({ addScore, roomData, updateRoom }) {
  const [idx, setIdx] = useState(0);
  const [openParts, setOpenParts] = useState([]);
  const [showAns, setShowAns] = useState(false);
  const p = HIDDEN_PROVERBS[idx];
  const gs = roomData.gameState || {};

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-5">
      {gs.buzzer && (
        <div className="p-4 rounded-2xl bg-gradient-to-l from-[#ffbe0b] to-[#ff6b6b] text-[#0f0e17] font-black text-center flex flex-wrap items-center justify-center gap-3">
          <span>أسرع ضغطة: {gs.buzzer.playerName}</span>
          <button onClick={() => { addScore(gs.buzzer.team, 1); updateRoom({ gameState: { ...gs, buzzer: null } }); }} className="px-3 py-1 rounded-lg bg-[#0f0e17] text-[#00f5d4] text-xs">صح (+1)</button>
          <button onClick={() => { sfx.wrong(); updateRoom({ gameState: { ...gs, lockedTeam: gs.buzzer.team, buzzer: null } }); }} className="px-3 py-1 rounded-lg bg-[#ff2e63] text-white text-xs">خطأ (قفل عليه)</button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {p.parts.map((part, i) => (
          <div key={i} className="p-4 rounded-2xl bg-[#0f0e17] border border-white/10 flex flex-col justify-between gap-2">
            <div className="text-sm font-bold text-white/80">{part.q}</div>
            <button onClick={() => { sfx.reveal(); setOpenParts((o) => [...o, i]); }} className="py-2 rounded-xl bg-white/5 text-xs font-black text-[#2cb67d]">{openParts.includes(i) ? part.a : 'كشف الكلمة'}</button>
          </div>
        ))}
      </div>
      {showAns && <div className="p-4 rounded-2xl bg-[#2cb67d]/20 border border-[#2cb67d] text-center text-2xl font-black text-[#2cb67d]">{p.answer}</div>}
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => setShowAns(true)} className="px-5 py-2.5 rounded-xl bg-[#2cb67d] text-[#0f0e17] font-black text-sm">كشف المثل كامل</button>
        <button onClick={() => updateRoom({ gameState: { ...gs, buzzer: null, lockedTeam: null } })} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">إعادة فتح الجرس</button>
        <button onClick={() => { setIdx((i) => (i + 1) % HIDDEN_PROVERBS.length); setOpenParts([]); setShowAns(false); updateRoom({ gameState: { roundId: Date.now(), buzzer: null, lockedTeam: null } }); }} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">مثل جديد</button>
      </div>
    </div>
  );
}

// ============================================================================
// #7 TELEPATHY
// ============================================================================
function GameTelepathy({ updateRoom, roomData, addScore }) {
  const [idx, setIdx] = useState(0);
  const p = TELEPATHY_PROMPTS[idx];
  const gs = roomData.gameState || {};
  const revealed = gs.phase === 'revealed';
  const subs = gs.submissions || {};

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <div className="text-xs font-bold text-[#a855f7]">{p.mode === 'match' ? 'وضع: معي' : 'وضع: ضدي'}</div>
      <div className="text-2xl sm:text-3xl font-black">{p.q}</div>
      <div className="flex justify-center gap-3">
        <button onClick={() => updateRoom({ gameState: { roundId: Date.now(), prompt: p.q, phase: 'open', submissions: {} } })} className="px-5 py-2.5 rounded-xl bg-[#a855f7] font-black text-sm">إرسال السؤال للجوالات</button>
        <button onClick={() => { sfx.reveal(); updateRoom({ gameState: { ...gs, phase: 'revealed' } }); }} className="px-5 py-2.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-sm">كشف الإجابات</button>
        <button onClick={() => setIdx((i) => (i + 1) % TELEPATHY_PROMPTS.length)} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">التالي</button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/30"><div className="text-xs text-[#00f5d4]">{roomData.team1Name}</div><div className="text-xl font-black">{revealed ? (subs.team1 || 'لم يُرسل') : subs.team1 ? 'جاهز ✓' : '...'}</div></div>
        <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#ff2e63]/30"><div className="text-xs text-[#ff2e63]">{roomData.team2Name}</div><div className="text-xl font-black">{revealed ? (subs.team2 || 'لم يُرسل') : subs.team2 ? 'جاهز ✓' : '...'}</div></div>
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+1 لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+1 لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

// ============================================================================
// #8 DISTRIBUTE (احتساب تلقائي للـ 10 عملات)
// ============================================================================
function GameDistribute({ updateRoom, roomData, addScore }) {
  const [idx, setIdx] = useState(0);
  const [reveal, setReveal] = useState(false);
  const r = DISTRIBUTE_ROUNDS[idx];
  const subs = roomData.gameState?.submissions || {};
  const t1Pts = subs.team1 ? subs.team1[r.correctIndex] || 0 : 0;
  const t2Pts = subs.team2 ? subs.team2[r.correctIndex] || 0 : 0;

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-5 text-center">
      <div className="text-xl sm:text-2xl font-black">{r.q}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {r.options.map((opt, i) => <div key={i} className={`p-3 rounded-xl border text-xs font-bold ${reveal && i === r.correctIndex ? 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4]' : 'bg-[#0f0e17] border-white/10'}`}>{opt}</div>)}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => { setReveal(false); updateRoom({ gameState: { roundId: Date.now(), options: r.options, locked: false, submissions: {} } }); }} className="px-5 py-2.5 rounded-xl bg-[#f59e0b] text-[#0f0e17] font-black text-sm">إرسال الخيارات للجوالات</button>
        <button onClick={() => { sfx.reveal(); setReveal(true); updateRoom({ gameState: { ...roomData.gameState, locked: true } }); }} className="px-5 py-2.5 rounded-xl bg-[#00f5d4] text-[#0f0e17] font-black text-sm">كشف الإجابة واحتساب</button>
        <button onClick={() => { setIdx((i) => (i + 1) % DISTRIBUTE_ROUNDS.length); setReveal(false); }} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">الجولة التالية</button>
      </div>
      {reveal && (
        <div className="flex justify-center gap-4 pt-2">
          <button onClick={() => addScore('team1', t1Pts)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">إضافة {t1Pts} لـ {roomData.team1Name}</button>
          <button onClick={() => addScore('team2', t2Pts)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">إضافة {t2Pts} لـ {roomData.team2Name}</button>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// #9 PHARAOH (مشاركة جماعية للأربعة • عرض الفارق)
// ============================================================================
function GamePharaoh({ updateRoom, roomData, addScore }) {
  const [idx, setIdx] = useState(0);
  const [reveal, setReveal] = useState(false);
  const q = PHARAOH_QUESTIONS[idx];
  const entries = Object.values(roomData.gameState?.submissions || {});

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <div className="text-2xl font-black">{q.q}</div>
      <div className="flex justify-center gap-3">
        <button onClick={() => { setReveal(false); updateRoom({ gameState: { roundId: Date.now(), question: q.q, locked: false, submissions: {} } }); }} className="px-5 py-2.5 rounded-xl bg-[#38bdf8] text-[#0f0e17] font-black text-sm">إرسال للجميع</button>
        <button onClick={() => { sfx.reveal(); setReveal(true); updateRoom({ gameState: { ...roomData.gameState, locked: true } }); }} className="px-5 py-2.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-sm">كشف الأرقام والفارق</button>
        <button onClick={() => { setIdx((i) => (i + 1) % PHARAOH_QUESTIONS.length); setReveal(false); }} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">التالي</button>
      </div>
      {reveal && <div className="text-4xl font-black text-[#00f5d4]">الجواب الصحيح: {q.answer}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        {entries.map((e, i) => (
          <div key={i} className="p-4 rounded-2xl bg-[#0f0e17] border border-white/10">
            <div className={`text-xs font-bold ${e.team === 'team1' ? 'text-[#00f5d4]' : 'text-[#ff2e63]'}`}>{e.name}</div>
            <div className="text-2xl font-black">{reveal ? e.value : '✓'}</div>
            {reveal && <div className="text-[11px] text-white/50">الفارق: {Math.abs(e.value - q.answer)}</div>}
          </div>
        ))}
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+1 لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+1 لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

// ============================================================================
// #10 SHAKHLEL
// ============================================================================
function GameShakhlel({ updateRoom, roomData, addScore }) {
  const [idx, setIdx] = useState(0);
  const q = SHAKHLEL_QUESTIONS[idx];
  const subs = roomData.gameState?.submissions || {};
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <div className="text-2xl font-black">{q.q}</div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {q.options.map((o, i) => <div key={i} className="p-3 rounded-xl bg-[#0f0e17] border border-white/10 text-sm font-bold">{o}</div>)}
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => updateRoom({ gameState: { roundId: Date.now(), question: q.q, options: q.options, locked: false, submissions: {} } })} className="px-5 py-2.5 rounded-xl bg-[#ec4899] font-black text-sm">إرسال للجوالات</button>
        <button onClick={() => setIdx((i) => (i + 1) % SHAKHLEL_QUESTIONS.length)} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">سؤال جديد</button>
      </div>
      <div className="text-xs text-white/60">
        {roomData.team1Name}: {subs.team1 ? 'أرسل ✓' : 'ينتظر'} • {roomData.team2Name}: {subs.team2 ? 'أرسل ✓' : 'ينتظر'}
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+1 لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+1 لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

// ============================================================================
// #11 SILENT (قرعة • اختيار النمط من جوال الممثل • كلمة سرية)
// ============================================================================
function GameSilent({ addScore, roomData, players, updateRoom }) {
  const [idx, setIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const gs = roomData.gameState || {};

  useEffect(() => {
    if (!running) return;
    const t = gs.time ?? 20;
    if (t <= 0) { setRunning(false); sfx.buzzer(); return; }
    const timer = setTimeout(() => updateRoom({ gameState: { ...gs, time: t - 1 } }), 1000);
    return () => clearTimeout(timer);
  }, [running, gs, updateRoom]);

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <RandomPicker
        players={players}
        count={1}
        label="قرعة لاختيار الممثل"
        onPicked={(p) => {
          setRunning(false);
          updateRoom({ gameState: { roundId: Date.now(), actorId: p[0].id, actorName: p[0].name, mode: null, word: SILENT_PROMPTS[idx] } });
        }}
      />
      <div className="text-lg font-black text-[#ffbe0b]">
        الممثل: {gs.actorName || 'بانتظار القرعة'} • النمط: {gs.mode === 'risk' ? 'مخاطرة (نقطتان)' : gs.mode === 'normal' ? 'عادي (نقطة)' : 'يختاره الممثل من جواله...'}
      </div>
      {gs.mode && <div className="text-5xl font-black text-[#00f5d4]">{gs.time ?? 20}s</div>}
      <div className="flex justify-center gap-3">
        <button disabled={!gs.mode} onClick={() => setRunning(!running)} className="px-6 py-3 rounded-2xl bg-[#7f5af0] font-black disabled:opacity-40">{running ? 'إيقاف' : 'ابدأ المؤقت'}</button>
        <button onClick={() => { setIdx((i) => (i + 1) % SILENT_PROMPTS.length); setRunning(false); updateRoom({ gameState: { roundId: Date.now(), mode: null } }); }} className="px-6 py-3 rounded-2xl bg-white/10 font-bold">جولة جديدة</button>
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', gs.mode === 'risk' ? 2 : 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">نجح {roomData.team1Name} (+{gs.mode === 'risk' ? 2 : 1})</button>
        <button onClick={() => addScore('team2', gs.mode === 'risk' ? 2 : 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">نجح {roomData.team2Name} (+{gs.mode === 'risk' ? 2 : 1})</button>
      </div>
    </div>
  );
}
