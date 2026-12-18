import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, updateDoc, onSnapshot, collection, addDoc, getDoc } from 'firebase/firestore';
import {
  Sparkles, Users, Play, Volume2, VolumeX, Copy, Check, QrCode,
  Zap, Lock, Unlock, Coins, Shield, AlertTriangle,
  Home, Flame, Radio, CheckCircle2, ChevronLeft, Smartphone,
  Monitor, Shuffle, RotateCcw, Plus, Minus, Award, Sliders
} from 'lucide-react';

// ============================================================================
// FIREBASE INITIALIZATION (VITE ENV + FALLBACK DEMO MODE)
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
// RICH ARABIC QUESTION BANKS FOR ALL 11 MINI-GAMES
// ============================================================================
const GAMES_LIST = [
  { id: 'speed', title: 'تحدي السرعة', sub: '1 ضد 1 • 40 ثانية', color: '#ff2e63', icon: Zap, badge: 'سريع' },
  { id: 'scratch', title: 'اقشط واخسر', sub: '70 نقطة • 6 تلميحات', color: '#ffbe0b', icon: Unlock, badge: 'ذكاء' },
  { id: 'auction', title: 'ورط خويك', sub: 'مزاد • 30 ثانية', color: '#7f5af0', icon: Flame, badge: 'حماس' },
  { id: 'cipher', title: 'الشفرة', sub: 'سباي ماستر • كلمة سرية', color: '#00f5d4', icon: Shield, badge: 'جماعي' },
  { id: 'oscar', title: 'الأوسكاري', sub: '60 ثانية • 5 كلمات تمثيل', color: '#ff6b6b', icon: Award, badge: 'تمثيل' },
  { id: 'hidden', title: 'الجواب المستخبي', sub: 'مثل/فيلم • زر الإجابة', color: '#2cb67d', icon: Radio, badge: 'جرس' },
  { id: 'telepathy', title: 'التخاطر', sub: 'أنت معي ولا ضدي؟', color: '#a855f7', icon: Users, badge: 'توافق' },
  { id: 'distribute', title: 'وزع يا ذيبان', sub: '7 خيارات • 10 عملات', color: '#f59e0b', icon: Coins, badge: 'تكتيك' },
  { id: 'pharaoh', title: 'عون أو فرعون', sub: 'تخمين رقمي • رفع أو تثبيت', color: '#38bdf8', icon: Sliders, badge: 'تحدي' },
  { id: 'shakhlel', title: 'شخلل', sub: 'توقع خويك • 4 شرائح 25%', color: '#ec4899', icon: Shuffle, badge: 'نفسي' },
  { id: 'silent', title: 'بدون كلام (مخاطرة)', sub: 'عادي نقطة أو مخاطرة نقطتين', color: '#10b981', icon: AlertTriangle, badge: 'مخاطرة' },
];

const SPEED_CATEGORIES = [
  { name: 'تطبيقات جوال', items: ['واتساب', 'سناب شات', 'إنستقرام', 'تيك توك', 'أبشر', 'جاهز', 'هنقرستيشن', 'مرسول', 'تويتر X', 'يوتيوب', 'سبوتيفاي', 'أوبر', 'كريم', 'نتفليكس', 'تليجرام', 'الراجحي', 'STC Pay', 'نون', 'أمازون', 'خرائط قوقل'] },
  { name: 'مطاعم مشهورة', items: ['البيك', 'ماكدونالدز', 'كنتاكي', 'هرفي', 'كودو', 'شاورمر', 'برغرايزر', 'مايسترو', 'دومينوز', 'بيتزا هت', 'صب واي', 'الخطوط السعودية', 'الطازج', 'ماما نورة', 'بوفية السعادة', 'فايف قايز', 'تكساس رودهاوس', 'تشيلز', 'أبل بيز', 'دانكن'] },
  { name: 'لاعبين الدوري السعودي', items: ['كريستيانو رونالدو', 'سالم الدوسري', 'كريم بنزيما', 'نيمار', 'ساديو ماني', 'ألكسندر ميتروفيتش', 'ياسين بونو', 'رياض محرز', 'روبرتو فيرمينو', 'نغولو كانتي', 'سلمان الفرج', 'ياسر الشهراني', 'عبدالرزاق حمدالله', 'فراس البريكان', 'تاليسكا', 'مالكوم', 'نيفيز', 'بروزوفيتش', 'كوليبالي', 'علي البليهي'] },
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
      'لديها جبل مشهور جداً اسمه فوجي'
    ]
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
      'تُعد أشهر طبق وطني في المملكة العربية السعودية'
    ]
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
      'ثاني أكبر مدينة في المملكة العربية السعودية'
    ]
  },
  {
    category: 'شخصية مشهورة',
    answer: 'أبو عمر (BO3OMAR22)',
    hints: [
      'صانع محتوى ألعاب وتحديات عربي شهير',
      'يشتهر بلعب الألعاب الجماعية مع أصحابه',
      'أطلق مقاطع كثيرة لتحديات وأسئلة ترفيهية',
      'يُعرف بلقبه المكون من رقم 22',
      'يلعب مع مجموعة من الشباب بأسلوب كوميدي',
      'صاحب فكرة وتحدي لعبة مكرك'
    ]
  }
];

const AUCTION_TOPICS = [
  'وحدات قياس', 'أنواع باستا ومعكرونة', 'أنهار حول العالم', 'ماركات ساعات فاخرة',
  'أندية دوري أبطال أوروبا', 'أنواع قهوة ومشروبات كافيه', 'عواصم أوروبية',
  'ألعاب بلايستيشن قديمة', 'حيوانات تبدأ بحرف الألف أو الباء', 'فواكه استوائية',
  'سيارات يابانية', 'ممثلين عرب مشهورين'
];

const CIPHER_WORDS = [
  'الصحراء', 'الغواصة', 'القهوة', 'البوصلة', 'النخلة', 'البركان', 'السفينة',
  'القمر', 'المطار', 'الشطرنج', 'الكعبة', 'الزلزال', 'المكتبة', 'الفانوس', 'الساحل'
];

const OSCAR_LISTS = [
  ['تمثيل أسنان تعورك', 'تقطيع بصل وتبكي', 'واحد يسوق دباب في الزحمة', 'حارس مرمى يصد بلنتي', 'ميكانيكي يغير كفر'],
  ['واحد ضاع في المول', 'يطبخ كبسة ويحترق الرز', 'صياد يصيد سمكة كبيرة', 'طيار وقت الإقلاع', 'حلاق يحلق دقن'],
  ['واحد ناسي كلمة المرور', 'معلق رياضي متحمس', 'سباح ينقذ غريق', 'نادل يشيل صينية ثقيلة', 'مصور زفاف']
];

const HIDDEN_PROVERBS = [
  {
    type: 'مثل شعبي',
    answer: 'اللي ما يعرف الصقر يشويه',
    parts: [
      { q: 'ضمير موصول عامي يستخدم للإشارة إلى شخص', a: 'اللي' },
      { q: 'عكس كلمة "يعرف" مسبوقة بأداة نفي', a: 'ما يعرف' },
      { q: 'طائر جارح غالي الثمن ويُستخدم في الصيد', a: 'الصقر' },
      { q: 'طريقة طبخ اللحم على الجمر مباشرة', a: 'يشويه' }
    ]
  },
  {
    type: 'فيلم / مثل',
    answer: 'الصبر مفتاح الفرج',
    parts: [
      { q: 'صفة التحمل والانتظار دون تذمر', a: 'الصبر' },
      { q: 'أداة نستخدمها لفتح الأقفال والأبواب', a: 'مفتاح' },
      { q: 'انفراج الهم وزوال الضيق', a: 'الفرج' }
    ]
  }
];

const TELEPATHY_PROMPTS = [
  { q: 'أفضل وجبة سحور أو عشاء آخر الليل؟', mode: 'match' },
  { q: 'دولة تتمنى تسافر لها في الصيف؟', mode: 'match' },
  { q: 'أفضل لاعب كرة قدم في التاريخ؟', mode: 'diff' },
  { q: 'شيء دايماً يضيع منك في البيت؟', mode: 'match' },
  { q: 'مشروب بارد تطلبه من الكافيه؟', mode: 'diff' },
  { q: 'مدينة سعودية تحب تزورها؟', mode: 'match' }
];

const DISTRIBUTE_ROUNDS = [
  { q: 'أي دولة تمتلك أكبر عدد من الجزر في العالم؟', options: ['السويد', 'إندونيسيا', 'الفلبين', 'اليابان', 'النرويج', 'كندا', 'المالديف'], correctIndex: 0 },
  { q: 'ما هو أسرع حيوان بحري في العالم؟', options: ['سمك الشراع', 'الدلفين', 'القرش الأبيض', 'الحوت القاتل', 'التونة', 'فقمة البحر', 'الأخطبوط'], correctIndex: 0 },
  { q: 'في أي عام تأسس نادي الهلال السعودي؟', options: ['1954', '1957', '1960', '1952', '1963', '1949', '1958'], correctIndex: 1 }
];

const PHARAOH_QUESTIONS = [
  { q: 'في أي عام تم إطلاق أول جهاز آيفون (iPhone)؟', answer: 2007 },
  { q: 'كم يبلغ عدد دول العالم المعترف بها في الأمم المتحدة تقريباً؟', answer: 193 },
  { q: 'كم ارتفاع برج خليفة بالمتر؟', answer: 828 },
  { q: 'في أي عام استضافت قطر كأس العالم؟', answer: 2022 },
  { q: 'كم عدد أسنان الإنسان البالغ؟', answer: 32 }
];

const SHAKHLEL_QUESTIONS = [
  { q: 'لو ربحت مليون ريال الآن، أول شيء تسويه؟', options: ['أسافر حول العالم', 'أشتري سيارة أحلامي', 'أستثمرها بعقار/أسهم', 'أساعد أهلي وأصدقائي', 'أخبيها في البنك'] },
  { q: 'أكثر شيء ينرفزك في الجلسة مع الشباب؟', options: ['اللي دايماً ماسك جواله', 'اللي يتأخر عن الموعد', 'اللي يقاطع السالفة', 'اللي يبخل بالقطة', 'اللي يغير خطة الطلعة'] },
  { q: 'أفضل وقت عندك للطلعة؟', options: ['الصباح بدري', 'العصر قبل المغرب', 'بعد العشاء مباشرة', 'آخر الليل (12+)', 'أهم شيء يكون ويكند'] }
];

const SILENT_PROMPTS = [
  'القطار السريع', 'برنامج الشيف', 'لعبة ببجي', 'حكم الفيديو VAR', 'أغنية يا طير يا مسافر',
  'كشتة في البر', 'زحمة طريق الملك فهد', 'دكتور أسنان', 'تصوير سناب', 'شاي بالنعناع'
];

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export default function MkrkGameHub() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('landing');
  const [isDemoMode, setIsDemoMode] = useState(!db);
  const [soundEnabled, setSoundEnabled] = useState(true);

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

  useEffect(() => {
    if (!auth) {
      setIsDemoMode(true);
      return;
    }
    signInAnonymously(auth).catch(() => setIsDemoMode(true));
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) setIsDemoMode(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!roomCode || isDemoMode || !db || !user) return;
    const roomRef = doc(db, 'mkrk_rooms', roomCode);
    const unsubRoom = onSnapshot(roomRef, (snap) => {
      if (snap.exists()) setRoomData(snap.data());
    });
    const playersCol = collection(db, 'mkrk_rooms', roomCode, 'players');
    const unsubPlayers = onSnapshot(playersCol, (snap) => {
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      setPlayers(list);
    });
    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [roomCode, isDemoMode, user]);

  const updateRoom = useCallback(async (patch) => {
    setRoomData((prev) => (prev ? { ...prev, ...patch } : prev));
    if (!isDemoMode && db && user && roomCode) {
      try {
        await updateDoc(doc(db, 'mkrk_rooms', roomCode), patch);
      } catch (err) {
        console.error('Failed to update room:', err);
      }
    }
  }, [isDemoMode, user, roomCode]);

  const handleCreateRoom = async (demo = false) => {
    sfx.click();
    const code = generateRoomCode();
    const initialRoom = {
      code,
      hostUid: user?.uid || 'demo-host',
      team1Name: team1Input.trim() || 'الديرة',
      team2Name: team2Input.trim() || 'حبشتكات',
      team1Score: 0,
      team2Score: 0,
      matchFormat,
      activeGame: null,
      gameState: {},
      buzzer: null,
      createdAt: Date.now()
    };

    setRoomCode(code);
    setRoomData(initialRoom);
    const useDemo = demo || !db || !user;
    setIsDemoMode(useDemo);

    if (useDemo) {
      setPlayers([
        { id: 'd1', name: 'أبو عمر (تجريبي)', team: 'team1', role: 'spymaster' },
        { id: 'd2', name: 'فهد (تجريبي)', team: 'team1', role: 'player' },
        { id: 'd3', name: 'سعد (تجريبي)', team: 'team2', role: 'spymaster' },
        { id: 'd4', name: 'خالد (تجريبي)', team: 'team2', role: 'player' },
      ]);
      showToast('تم تفعيل الوضع التجريبي المحلي بنجاح!', 'success');
    } else {
      try {
        await setDoc(doc(db, 'mkrk_rooms', code), initialRoom);
        showToast(`تم إنشاء الغرفة ${code}!`, 'success');
      } catch (err) {
        setIsDemoMode(true);
        showToast('تعذر الاتصال، تم التشغيل في الوضع المحلي', 'error');
      }
    }
    setView('host');
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    sfx.click();
    const code = joinCodeInput.trim().toUpperCase();
    const name = playerNameInput.trim();
    if (code.length < 4) return setErrorMsg('الرجاء إدخال رمز الغرفة المكون من 4 خانات');
    if (!name) return setErrorMsg('الرجاء إدخال اسمك');

    const playerObj = {
      name,
      team: playerTeamInput,
      role: playerRoleInput,
      joinedAt: Date.now(),
      uid: user?.uid || 'local-' + Math.random().toString(36).slice(2, 7)
    };

    if (isDemoMode || !db || !user) {
      setRoomCode(code);
      setJoinedPlayer({ id: playerObj.uid, ...playerObj });
      if (!roomData) {
        setRoomData({
          code, team1Name: 'الديرة', team2Name: 'حبشتكات',
          team1Score: 0, team2Score: 0, activeGame: null, gameState: {}, buzzer: null
        });
      }
      return showToast('تم الانضمام في الوضع التجريبي!', 'success');
    }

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
      setErrorMsg('حدث خطأ أثناء الانضمام، حاول مرة أخرى');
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
              <div className="space-y-2.5">
                <button onClick={() => handleCreateRoom(false)} className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-[#7f5af0] to-[#ff2e63] font-black text-base flex items-center justify-center gap-2">
                  <Play className="w-5 h-5 fill-current" /> إنشاء غرفة أونلاين (باركود)
                </button>
                <button onClick={() => handleCreateRoom(true)} className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 font-bold text-xs">
                  تجربة فورية (وضع محلي / بدون جوالات)
                </button>
              </div>
            </div>

            <div className="bg-[#16161a]/90 backdrop-blur-xl border border-[#00f5d4]/30 rounded-3xl p-6 sm:p-8 neon-glow-cyan flex flex-col justify-between">
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#00f5d4]/15 text-[#00f5d4] flex items-center justify-center mb-4">
                  <Smartphone className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-black mb-2">انضمام كلاعب (من الجوال)</h2>
                <p className="text-white/60 text-sm mb-6">امسح الباركود الظاهر على شاشة الهوست أو أدخل رمز الغرفة لتستخدم جوالك في الإجابة والضغط على الجرس.</p>
                <div className="bg-[#0f0e17] rounded-2xl p-4 border border-white/10 space-y-2 text-xs text-white/70 mb-6">
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#00f5d4]" /> زر إجابة (Buzzer) سريع لتحدي الجواب المستخبي</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#00f5d4]" /> استلام كلمات الشفرة السرية للسباي ماستر</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#00f5d4]" /> توزيع العملات والكتابة السرية في التخاطر وشخلل</div>
                </div>
              </div>
              <button onClick={() => { sfx.click(); setView('player'); }} className="w-full py-3.5 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black text-base flex items-center justify-center gap-2">
                <QrCode className="w-5 h-5" /> الدخول كلاعب
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
            <button type="submit" className="w-full py-3.5 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black text-base">دخول الغرفة الآن</button>
          </form>
        ) : (
          <PlayerController roomData={roomData} player={joinedPlayer} updateRoom={updateRoom} showToast={showToast} />
        )}
        {toast && <Toast toast={toast} />}
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans flex flex-col">
      <style>{sharedStyles}</style>
      <header className="sticky top-0 z-40 bg-[#16161a]/95 backdrop-blur-md border-b border-white/10 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button onClick={() => { sfx.click(); setView('landing'); }} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10"><Home className="w-5 h-5" /></button>
            {roomData?.activeGame && (
              <button onClick={() => { sfx.click(); updateRoom({ activeGame: null, buzzer: null, gameState: {} }); }} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7f5af0]/20 border border-[#7f5af0]/40 text-xs font-bold text-[#00f5d4]">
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
            {isDemoMode && <span className="px-2.5 py-1 rounded-lg bg-[#ffbe0b]/20 border border-[#ffbe0b]/40 text-[#ffbe0b] text-[10px] font-bold">وضع تجريبي</span>}
            <button onClick={() => setSoundEnabled(!soundEnabled)} className="p-2 rounded-xl bg-white/5 border border-white/10">
              {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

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
                    <button key={g.id} onClick={() => { sfx.click(); updateRoom({ activeGame: g.id, buzzer: null, gameState: {} }); }} className="group text-right bg-[#16161a] hover:bg-[#1e1e26] border border-white/10 hover:border-white/25 rounded-2xl p-4 transition relative overflow-hidden">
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
          <ActiveGameHost gameId={roomData.activeGame} roomData={roomData} updateRoom={updateRoom} addScore={addScore} />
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

function PlayerController({ roomData, player, updateRoom, showToast }) {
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
  }, [activeGame, gs?.roundIndex]);

  const handleBuzz = () => {
    if (roomData?.buzzer) return;
    sfx.buzzer();
    updateRoom({ buzzer: { team: player.team, playerName: player.name, timestamp: Date.now() } });
    showToast('ضغطت الجرس!', 'success');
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
        {!activeGame && (
          <div className="space-y-3">
            <Sparkles className="w-12 h-12 text-[#7f5af0] mx-auto animate-pulse" />
            <h3 className="text-xl font-black">أنت متصل وجاهز!</h3>
            <p className="text-xs text-white/60">بانتظار الهوست يختار اللعبة من الشاشة الرئيسية...</p>
          </div>
        )}

        {(activeGame === 'hidden' || activeGame === 'scratch' || activeGame === 'speed') && (
          <div className="w-full space-y-4">
            <button
              onClick={handleBuzz}
              disabled={!!roomData?.buzzer}
              className={`w-full aspect-square max-w-[240px] mx-auto rounded-full font-black text-3xl flex flex-col items-center justify-center gap-2 border-8 ${
                roomData?.buzzer ? 'bg-white/10 border-white/20 text-white/40' :
                player.team === 'team1' ? 'bg-gradient-to-b from-[#00f5d4] to-[#00a896] border-[#00f5d4]/40 text-[#0f0e17]' :
                'bg-gradient-to-b from-[#ff2e63] to-[#b5173e] border-[#ff2e63]/40 text-white'
              }`}
            >
              <Radio className="w-12 h-12" /> {roomData?.buzzer ? 'مغلق!' : 'اضغط!'}
            </button>
            {roomData?.buzzer && <div className="p-3 rounded-xl bg-[#ffbe0b]/20 text-[#ffbe0b] text-sm font-bold">أسرع ضغطة: {roomData.buzzer.playerName}</div>}
          </div>
        )}

        {activeGame === 'cipher' && (
          player.role === 'spymaster' ? (
            <div className="w-full space-y-4">
              <div className="text-xs text-[#00f5d4] font-bold">الكلمة السرية (لك أنت فقط)</div>
              <div className="text-3xl font-black py-4 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/40 text-[#ffbe0b]">{gs.secretWord || 'بانتظار الهوست...'}</div>
              <input value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="اكتب تلميح من كلمة واحدة..." className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center font-bold" />
              <button onClick={() => { if (!textInput.trim()) return; const key = player.team === 'team1' ? 'hint1' : 'hint2'; updateRoom({ gameState: { ...gs, [key]: textInput.trim() } }); setSubmitted(true); sfx.correct(); }} className="w-full py-3 rounded-xl bg-[#7f5af0] font-black">
                {submitted ? 'تم الإرسال ✓' : 'إرسال التلميح'}
              </button>
            </div>
          ) : (
            <div className="space-y-2"><Shield className="w-12 h-12 text-[#00f5d4] mx-auto" /><div className="font-black">أنت تخمن!</div></div>
          )
        )}

        {activeGame === 'telepathy' && (
          <div className="w-full space-y-4">
            <div className="text-sm font-bold text-[#a855f7]">{gs.prompt || 'بانتظار السؤال...'}</div>
            <input value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="اكتب إجابتك السرية..." className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center font-bold" />
            <button onClick={() => { if (!textInput.trim()) return; const key = player.team === 'team1' ? 'ans1' : 'ans2'; updateRoom({ gameState: { ...gs, [key]: textInput.trim() } }); setSubmitted(true); sfx.correct(); }} className="w-full py-3 rounded-xl bg-[#a855f7] font-black">
              {submitted ? 'تم إرسال الإجابة ✓' : 'إرسال سري'}
            </button>
          </div>
        )}

        {activeGame === 'distribute' && gs.options && (
          <div className="w-full space-y-3 text-right">
            <div className="text-xs font-bold text-[#ffbe0b]">المتبقي: {10 - coins.reduce((a, b) => a + b, 0)} عملات</div>
            {gs.options.map((opt, idx) => (
              <div key={idx} className="flex items-center justify-between bg-[#0f0e17] px-3 py-2 rounded-xl border border-white/10">
                <span className="text-xs font-bold">{opt}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => { const next = [...coins]; if (next[idx] > 0) next[idx]--; setCoins(next); }} className="w-7 h-7 rounded-lg bg-white/10 font-bold">-</button>
                  <span className="w-5 text-center font-black text-[#ffbe0b]">{coins[idx]}</span>
                  <button onClick={() => { if (coins.reduce((a, b) => a + b, 0) < 10) { const next = [...coins]; next[idx]++; setCoins(next); } }} className="w-7 h-7 rounded-lg bg-[#ffbe0b] text-[#0f0e17] font-bold">+</button>
                </div>
              </div>
            ))}
            <button onClick={() => { const key = player.team === 'team1' ? 'coins1' : 'coins2'; updateRoom({ gameState: { ...gs, [key]: coins } }); setSubmitted(true); sfx.correct(); }} className="w-full py-3 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black">
              {submitted ? 'تم تثبيت العملات ✓' : 'تأكيد التوزيع'}
            </button>
          </div>
        )}

        {activeGame === 'pharaoh' && (
          <div className="w-full space-y-4">
            <div className="text-sm font-bold text-[#38bdf8]">{gs.question || 'بانتظار السؤال الرقمي...'}</div>
            <input type="number" value={numberInput} onChange={(e) => setNumberInput(e.target.value)} placeholder="اكتب الرقم..." className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center text-2xl font-black" />
            <button onClick={() => { if (!numberInput) return; const key = player.team === 'team1' ? 'guess1' : 'guess2'; updateRoom({ gameState: { ...gs, [key]: Number(numberInput) } }); setSubmitted(true); sfx.correct(); }} className="w-full py-3 rounded-xl bg-[#38bdf8] text-[#0f0e17] font-black">
              {submitted ? 'تم الإرسال ✓' : 'إرسال الرقم'}
            </button>
          </div>
        )}

        {activeGame === 'shakhlel' && gs.options && (
          <div className="w-full space-y-2 text-right">
            <div className="text-xs text-[#ec4899] font-bold text-center mb-2">{gs.question}</div>
            {gs.options.map((opt, idx) => (
              <div key={idx} className="flex items-center justify-between bg-[#0f0e17] px-3 py-2 rounded-xl border border-white/10">
                <span className="text-xs font-bold">{opt}</span>
                <button onClick={() => { if (chips.reduce((a, b) => a + b, 0) < 4) { const next = [...chips]; next[idx]++; setChips(next); } }} className="px-2.5 py-1 rounded-lg bg-[#ec4899]/20 text-[#ec4899] text-xs font-black">
                  {chips[idx] * 25}% +
                </button>
              </div>
            ))}
          </div>
        )}

        {['auction', 'oscar', 'silent'].includes(activeGame) && (
          <div className="space-y-3"><Flame className="w-12 h-12 text-[#ffbe0b] mx-auto" /><div className="font-black text-lg">تابع شاشة الهوست!</div></div>
        )}
      </div>
    </div>
  );
}

function ActiveGameHost({ gameId, roomData, updateRoom, addScore }) {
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
        <button onClick={() => updateRoom({ buzzer: null })} className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-2">
          <RotateCcw className="w-4 h-4" /> تصفير الجرس
        </button>
      </div>

      {roomData?.buzzer && (
        <div className="p-4 rounded-2xl bg-gradient-to-l from-[#ffbe0b] to-[#ff6b6b] text-[#0f0e17] font-black text-center text-xl flex items-center justify-center gap-3 shadow-xl animate-bounce">
          <Radio className="w-6 h-6" /> أسرع ضغطة: {roomData.buzzer.playerName} ({roomData.buzzer.team === 'team1' ? roomData.team1Name : roomData.team2Name})
        </div>
      )}

      {gameId === 'speed' && <GameSpeed addScore={addScore} roomData={roomData} />}
      {gameId === 'scratch' && <GameScratch addScore={addScore} roomData={roomData} />}
      {gameId === 'auction' && <GameAuction addScore={addScore} roomData={roomData} />}
      {gameId === 'cipher' && <GameCipher updateRoom={updateRoom} roomData={roomData} addScore={addScore} />}
      {gameId === 'oscar' && <GameOscar addScore={addScore} roomData={roomData} />}
      {gameId === 'hidden' && <GameHidden addScore={addScore} roomData={roomData} />}
      {gameId === 'telepathy' && <GameTelepathy updateRoom={updateRoom} roomData={roomData} addScore={addScore} />}
      {gameId === 'distribute' && <GameDistribute updateRoom={updateRoom} roomData={roomData} />}
      {gameId === 'pharaoh' && <GamePharaoh updateRoom={updateRoom} roomData={roomData} />}
      {gameId === 'shakhlel' && <GameShakhlel updateRoom={updateRoom} />}
      {gameId === 'silent' && <GameSilent addScore={addScore} roomData={roomData} />}
    </div>
  );
}

function GameSpeed({ addScore, roomData }) {
  const [catIdx, setCatIdx] = useState(0);
  const [itemIdx, setItemIdx] = useState(0);
  const [time, setTime] = useState(40);
  const [running, setRunning] = useState(false);
  const [freeze, setFreeze] = useState(false);
  const [roundScore, setRoundScore] = useState(0);

  useEffect(() => {
    if (!running || freeze) return;
    if (time <= 0) { setRunning(false); sfx.buzzer(); return; }
    const t = setTimeout(() => { setTime((s) => s - 1); if (time <= 6) sfx.tick(); }, 1000);
    return () => clearTimeout(t);
  }, [running, time, freeze]);

  const cat = SPEED_CATEGORIES[catIdx];
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-6">
      <div className="flex flex-wrap justify-center gap-2">
        {SPEED_CATEGORIES.map((c, i) => (
          <button key={c.name} onClick={() => { setCatIdx(i); setItemIdx(0); setTime(40); setRunning(false); setRoundScore(0); }} className={`px-4 py-2 rounded-xl text-xs font-bold border ${catIdx === i ? 'bg-[#ff2e63] border-[#ff2e63]' : 'bg-[#0f0e17] border-white/10'}`}>{c.name}</button>
        ))}
      </div>
      <div className="flex items-center justify-center gap-8">
        <div><div className="text-xs text-white/50">الوقت</div><div className={`text-5xl font-black ${time <= 10 ? 'text-[#ff2e63]' : 'text-[#00f5d4]'}`}>{time}</div></div>
        <div><div className="text-xs text-white/50">النقاط</div><div className="text-5xl font-black text-[#ffbe0b]">{roundScore}</div></div>
      </div>
      <div className="py-10 px-6 rounded-3xl bg-[#0f0e17] border border-white/10 min-h-[160px] flex items-center justify-center">
        {freeze ? <div className="text-3xl font-black text-[#ff2e63] animate-pulse">تجميد 3 ثواني! (تمرير)</div> : <div className="text-4xl sm:text-5xl font-black">{cat.items[itemIdx % cat.items.length]}</div>}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => setRunning(!running)} className="px-6 py-3 rounded-2xl bg-[#7f5af0] font-black">{running ? 'إيقاف مؤقت' : 'ابدأ المؤقت'}</button>
        <button onClick={() => { sfx.correct(); setRoundScore((s) => s + 1); setItemIdx((i) => i + 1); }} className="px-6 py-3 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black">صح (+1)</button>
        <button onClick={() => { sfx.wrong(); setFreeze(true); setItemIdx((i) => i + 1); setTimeout(() => setFreeze(false), 3000); }} className="px-6 py-3 rounded-2xl bg-[#ff2e63] font-black">باس (تجميد 3ث)</button>
      </div>
      <div className="pt-4 border-t border-white/10 flex justify-center gap-3">
        <button onClick={() => addScore('team1', roundScore)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">إضافة {roundScore} لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', roundScore)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">إضافة {roundScore} لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

function GameScratch({ addScore, roomData }) {
  const [qIdx, setQIdx] = useState(0);
  const [revealed, setRevealed] = useState([]);
  const [wrongCount, setWrongCount] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const q = SCRATCH_QUESTIONS[qIdx];
  const currentPoints = wrongCount >= 3 ? 0 : Math.max(10, 70 - revealed.length * 10);

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs text-[#ffbe0b] font-bold">الفئة: {q.category}</span>
          <h3 className="text-2xl font-black">قيمة السؤال الآن: <span className="text-[#00f5d4]">{currentPoints} نقطة</span></h3>
        </div>
        <div className="flex items-center gap-2">
          {[0, 1, 2].map((i) => <div key={i} className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${i < wrongCount ? 'bg-[#ff2e63]' : 'bg-white/10 text-white/30'}`}>✕</div>)}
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
        <div className="flex gap-2">
          <button onClick={() => { sfx.wrong(); setWrongCount((w) => Math.min(3, w + 1)); }} className="px-4 py-2.5 rounded-xl bg-[#ff2e63] font-bold text-xs">إجابة خاطئة</button>
          <button onClick={() => { sfx.reveal(); setShowAnswer(true); }} className="px-4 py-2.5 rounded-xl bg-white/10 font-bold text-xs">كشف الإجابة</button>
          <button onClick={() => { setQIdx((i) => (i + 1) % SCRATCH_QUESTIONS.length); setRevealed([]); setWrongCount(0); setShowAnswer(false); }} className="px-4 py-2.5 rounded-xl bg-[#7f5af0] font-bold text-xs">السؤال التالي</button>
        </div>
        <div className="flex gap-2">
          <button onClick={() => addScore('team1', currentPoints)} className="px-4 py-2.5 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] font-bold text-xs">+{currentPoints} لـ {roomData.team1Name}</button>
          <button onClick={() => addScore('team2', currentPoints)} className="px-4 py-2.5 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] font-bold text-xs">+{currentPoints} لـ {roomData.team2Name}</button>
        </div>
      </div>
    </div>
  );
}

function GameAuction({ addScore, roomData }) {
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [time, setTime] = useState(30);
  const [running, setRunning] = useState(false);
  const [bid, setBid] = useState(5);

  useEffect(() => {
    if (!running) return;
    if (time <= 0) { setRunning(false); sfx.buzzer(); return; }
    const t = setTimeout(() => setTime((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [running, time]);

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-6">
      <div className="p-8 rounded-3xl bg-[#0f0e17] border border-white/10">
        {revealed ? <div className="text-3xl sm:text-4xl font-black text-[#ffbe0b]">{AUCTION_TOPICS[idx]}</div> : <div className="text-xl font-bold text-white/40">موضوع المزاد مخفي — اضغط "كشف الموضوع"</div>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-6">
        <div className="flex items-center gap-3 bg-[#0f0e17] px-4 py-2 rounded-2xl border border-white/10">
          <button onClick={() => setBid(Math.max(1, bid - 1))} className="p-2 rounded-lg bg-white/10"><Minus className="w-4 h-4" /></button>
          <div><div className="text-[10px] text-white/50">أعلى مزايدة</div><div className="text-3xl font-black text-[#7f5af0]">{bid}</div></div>
          <button onClick={() => setBid(bid + 1)} className="p-2 rounded-lg bg-[#7f5af0]"><Plus className="w-4 h-4" /></button>
        </div>
        <div className="text-5xl font-black text-[#00f5d4]">{time}s</div>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => { setRevealed(true); sfx.reveal(); }} className="px-5 py-3 rounded-2xl bg-[#ffbe0b] text-[#0f0e17] font-black">كشف الموضوع</button>
        <button onClick={() => setRunning(!running)} className="px-5 py-3 rounded-2xl bg-[#7f5af0] font-black">{running ? 'إيقاف' : 'ابدأ 30 ثانية'}</button>
        <button onClick={() => { setIdx((i) => (i + 1) % AUCTION_TOPICS.length); setRevealed(false); setTime(30); setRunning(false); }} className="px-5 py-3 rounded-2xl bg-white/10 font-bold">موضوع جديد</button>
      </div>
      <div className="pt-4 border-t border-white/10 flex justify-center gap-3">
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">نقطة لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">نقطة لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

function GameCipher({ updateRoom, roomData, addScore }) {
  const [idx, setIdx] = useState(0);
  const gs = roomData.gameState || {};
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-6 text-center">
      <div className="flex justify-center gap-3">
        <button onClick={() => { sfx.reveal(); updateRoom({ gameState: { secretWord: CIPHER_WORDS[idx], hint1: '', hint2: '' } }); }} className="px-6 py-3 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black">إرسال الكلمة للسباي ماستر</button>
        <button onClick={() => { setIdx((i) => (i + 1) % CIPHER_WORDS.length); updateRoom({ gameState: {} }); }} className="px-6 py-3 rounded-2xl bg-white/10 font-bold">كلمة جديدة</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/30"><div className="text-xs text-[#00f5d4] font-bold mb-2">تلميح {roomData.team1Name}</div><div className="text-2xl font-black">{gs.hint1 || '...'}</div></div>
        <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#ff2e63]/30"><div className="text-xs text-[#ff2e63] font-bold mb-2">تلميح {roomData.team2Name}</div><div className="text-2xl font-black">{gs.hint2 || '...'}</div></div>
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">نقطة لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">نقطة لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

function GameOscar({ addScore, roomData }) {
  const [listIdx, setListIdx] = useState(0);
  const [done, setDone] = useState([]);
  const [time, setTime] = useState(60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    if (time <= 0) { setRunning(false); sfx.buzzer(); return; }
    const t = setTimeout(() => setTime((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [running, time]);

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-5 text-center">
      <div className="text-5xl font-black text-[#ff6b6b]">{time}s</div>
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        {OSCAR_LISTS[listIdx].map((w, i) => (
          <button key={i} onClick={() => { sfx.correct(); setDone((d) => d.includes(i) ? d.filter((x) => x !== i) : [...d, i]); }} className={`p-4 rounded-2xl border font-bold text-sm ${done.includes(i) ? 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4] line-through' : 'bg-[#0f0e17] border-white/10'}`}>{w}</button>
        ))}
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => setRunning(!running)} className="px-6 py-3 rounded-2xl bg-[#7f5af0] font-black">{running ? 'إيقاف' : 'ابدأ 60 ثانية'}</button>
        <button onClick={() => { setListIdx((i) => (i + 1) % OSCAR_LISTS.length); setDone([]); setTime(60); setRunning(false); }} className="px-6 py-3 rounded-2xl bg-white/10 font-bold">قائمة جديدة</button>
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', done.length)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">إضافة {done.length} لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', done.length)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">إضافة {done.length} لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

function GameHidden({ addScore, roomData }) {
  const [idx, setIdx] = useState(0);
  const [openParts, setOpenParts] = useState([]);
  const [showAns, setShowAns] = useState(false);
  const p = HIDDEN_PROVERBS[idx];
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-5">
      <div className="text-center"><span className="px-3 py-1 rounded-full bg-[#2cb67d]/20 text-[#2cb67d] text-xs font-bold">{p.type}</span></div>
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
        <button onClick={() => { setIdx((i) => (i + 1) % HIDDEN_PROVERBS.length); setOpenParts([]); setShowAns(false); }} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">مثل جديد</button>
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+1 لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+1 لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

function GameTelepathy({ updateRoom, roomData, addScore }) {
  const [idx, setIdx] = useState(0);
  const [reveal, setReveal] = useState(false);
  const p = TELEPATHY_PROMPTS[idx];
  const gs = roomData.gameState || {};
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <div className="text-xs font-bold text-[#a855f7]">{p.mode === 'match' ? 'وضع: أنت معي ولا ضدي' : 'وضع: الاختلاف لا يفسد للود قضية'}</div>
      <div className="text-2xl sm:text-3xl font-black">{p.q}</div>
      <div className="flex justify-center gap-3">
        <button onClick={() => { setReveal(false); updateRoom({ gameState: { prompt: p.q, ans1: '', ans2: '' } }); }} className="px-5 py-2.5 rounded-xl bg-[#a855f7] font-black text-sm">إرسال السؤال للجوالات</button>
        <button onClick={() => { sfx.reveal(); setReveal(true); }} className="px-5 py-2.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-sm">كشف الإجابات</button>
        <button onClick={() => { setIdx((i) => (i + 1) % TELEPATHY_PROMPTS.length); setReveal(false); }} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">التالي</button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/30"><div className="text-xs text-[#00f5d4]">{roomData.team1Name}</div><div className="text-xl font-black">{reveal ? (gs.ans1 || 'لم يُرسل') : gs.ans1 ? 'جاهز ✓' : '...'}</div></div>
        <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#ff2e63]/30"><div className="text-xs text-[#ff2e63]">{roomData.team2Name}</div><div className="text-xl font-black">{reveal ? (gs.ans2 || 'لم يُرسل') : gs.ans2 ? 'جاهز ✓' : '...'}</div></div>
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => addScore('team1', 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+1 لـ {roomData.team1Name}</button>
        <button onClick={() => addScore('team2', 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+1 لـ {roomData.team2Name}</button>
      </div>
    </div>
  );
}

function GameDistribute({ updateRoom, roomData }) {
  const [idx, setIdx] = useState(0);
  const [reveal, setReveal] = useState(false);
  const r = DISTRIBUTE_ROUNDS[idx];
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 space-y-5 text-center">
      <div className="text-xl sm:text-2xl font-black">{r.q}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {r.options.map((opt, i) => <div key={i} className={`p-3 rounded-xl border text-xs font-bold ${reveal && i === r.correctIndex ? 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4]' : 'bg-[#0f0e17] border-white/10'}`}>{opt}</div>)}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={() => { setReveal(false); updateRoom({ gameState: { roundIndex: idx, options: r.options, coins1: [], coins2: [] } }); }} className="px-5 py-2.5 rounded-xl bg-[#f59e0b] text-[#0f0e17] font-black text-sm">إرسال الخيارات للجوالات</button>
        <button onClick={() => { sfx.reveal(); setReveal(true); }} className="px-5 py-2.5 rounded-xl bg-[#00f5d4] text-[#0f0e17] font-black text-sm">كشف الإجابة</button>
        <button onClick={() => { setIdx((i) => (i + 1) % DISTRIBUTE_ROUNDS.length); setReveal(false); }} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">الجولة التالية</button>
      </div>
    </div>
  );
}

function GamePharaoh({ updateRoom, roomData }) {
  const [idx, setIdx] = useState(0);
  const [reveal, setReveal] = useState(false);
  const q = PHARAOH_QUESTIONS[idx];
  const gs = roomData.gameState || {};
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <div className="text-2xl font-black">{q.q}</div>
      <div className="flex justify-center gap-3">
        <button onClick={() => { setReveal(false); updateRoom({ gameState: { question: q.q, guess1: null, guess2: null } }); }} className="px-5 py-2.5 rounded-xl bg-[#38bdf8] text-[#0f0e17] font-black text-sm">إرسال للجوالات</button>
        <button onClick={() => { sfx.reveal(); setReveal(true); }} className="px-5 py-2.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-sm">كشف الإجابة</button>
        <button onClick={() => { setIdx((i) => (i + 1) % PHARAOH_QUESTIONS.length); setReveal(false); }} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">التالي</button>
      </div>
      {reveal && <div className="text-4xl font-black text-[#00f5d4]">الجواب الصحيح: {q.answer}</div>}
      <div className="grid grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/30"><div className="text-xs text-[#00f5d4]">{roomData.team1Name}</div><div className="text-2xl font-black">{gs.guess1 ?? '...'}</div></div>
        <div className="p-4 rounded-2xl bg-[#0f0e17] border border-[#ff2e63]/30"><div className="text-xs text-[#ff2e63]">{roomData.team2Name}</div><div className="text-2xl font-black">{gs.guess2 ?? '...'}</div></div>
      </div>
    </div>
  );
}

function GameShakhlel({ updateRoom }) {
  const [idx, setIdx] = useState(0);
  const q = SHAKHLEL_QUESTIONS[idx];
  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-5">
      <div className="text-2xl font-black">{q.q}</div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {q.options.map((o, i) => <div key={i} className="p-3 rounded-xl bg-[#0f0e17] border border-white/10 text-sm font-bold">{o}</div>)}
      </div>
      <div className="flex justify-center gap-3">
        <button onClick={() => updateRoom({ gameState: { question: q.q, options: q.options } })} className="px-5 py-2.5 rounded-xl bg-[#ec4899] font-black text-sm">إرسال للجوالات</button>
        <button onClick={() => setIdx((i) => (i + 1) % SHAKHLEL_QUESTIONS.length)} className="px-5 py-2.5 rounded-xl bg-white/10 font-bold text-sm">سؤال جديد</button>
      </div>
    </div>
  );
}

function GameSilent({ addScore, roomData }) {
  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState(null);
  const [time, setTime] = useState(20);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    if (time <= 0) { setRunning(false); sfx.buzzer(); return; }
    const t = setTimeout(() => setTime((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [running, time]);

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-6 text-center space-y-6">
      {!mode ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
          <button onClick={() => { setMode('normal'); setTime(45); sfx.click(); }} className="p-6 rounded-2xl bg-[#10b981]/20 border border-[#10b981] font-black text-lg text-[#10b981]">عادي (نقطة واحدة)</button>
          <button onClick={() => { setMode('risk'); setTime(20); sfx.buzzer(); }} className="p-6 rounded-2xl bg-[#ff2e63]/20 border border-[#ff2e63] font-black text-lg text-[#ff2e63]">مخاطرة (20 ثانية • نقطتين!)</button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="text-5xl font-black text-[#ffbe0b]">{time}s</div>
          <div className="p-8 rounded-3xl bg-[#0f0e17] border border-white/10 text-4xl font-black">{SILENT_PROMPTS[idx]}</div>
          <div className="flex justify-center gap-3">
            <button onClick={() => setRunning(!running)} className="px-6 py-3 rounded-2xl bg-[#7f5af0] font-black">{running ? 'إيقاف' : 'ابدأ المؤقت'}</button>
            <button onClick={() => { setIdx((i) => (i + 1) % SILENT_PROMPTS.length); setMode(null); setRunning(false); }} className="px-6 py-3 rounded-2xl bg-white/10 font-bold">جولة جديدة</button>
          </div>
          <div className="flex justify-center gap-3">
            <button onClick={() => addScore('team1', mode === 'risk' ? 2 : 1)} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+{mode === 'risk' ? 2 : 1} لـ {roomData.team1Name}</button>
            <button onClick={() => addScore('team2', mode === 'risk' ? 2 : 1)} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+{mode === 'risk' ? 2 : 1} لـ {roomData.team2Name}</button>
          </div>
        </div>
      )}
    </div>
  );
}
