import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  serverTimestamp,
  deleteDoc,
} from 'firebase/firestore';
import {
  Sparkles, Users, Play, Copy, Check, QrCode, Zap, Unlock, Flame,
  Shield, Award, Radio, Coins, Sliders, Shuffle, AlertTriangle,
  Home, Smartphone, Monitor, RotateCcw, Plus, Minus, Volume2, VolumeX,
  Database, X, Upload, Maximize2, Lock, ChevronLeft
} from 'lucide-react';
import { DEFAULT_QUESTIONS } from './questionsBank';

// ---------- Firebase Config (Vite env vars) ----------
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const hasFirebaseConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
const app = hasFirebaseConfig ? (getApps().length ? getApps()[0] : initializeApp(firebaseConfig)) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;

// ---------- LocalStorage Keys ----------
const LS_KEYS = {
  room: 'mkrk_room',
  role: 'mkrk_role',
  name: 'mkrk_name',
  team: 'mkrk_team',
  playerRole: 'mkrk_player_role',
  playerId: 'mkrk_player_id',
  teamA: 'mkrk_team_a',
  teamB: 'mkrk_team_b',
  customBank: 'mkrk_custom_bank',
  usedQuestions: 'mkrk_used_questions',
};

const getOrCreatePlayerId = () => {
  let id = localStorage.getItem(LS_KEYS.playerId);
  if (!id) {
    id = `p_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(LS_KEYS.playerId, id);
  }
  return id;
};

const generateRoomCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
};

// ---------- Web Audio API Sound Effects ----------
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
    } catch {}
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

// ---------- 11 Original Mini-Games + Saudi Intro ----------
const GAMES_LIST = [
  { id: 'speed', title: 'تحدي السرعة', sub: '1 ضد 1 • 40 ثانية', color: '#ff2e63', icon: Zap, badge: 'سريع', intro: 'تحدي سرعة واحد لواحد 40 ثانية؛ جاوب بسرعة، وأي باس يجمّدكم 3 ثواني.' },
  { id: 'scratch', title: 'اقشط واخسر', sub: '70 نقطة • 6 تلميحات', color: '#ffbe0b', icon: Unlock, badge: 'ذكاء', intro: 'ابدأ بـ 70 نقطة واقشط التلميحات واحد ورا الثاني؛ كل تلميح ينقص 10 نقاط.' },
  { id: 'auction', title: 'ورط خويك', sub: 'مزاد • 30 ثانية', color: '#7f5af0', icon: Flame, badge: 'حماس', intro: 'نكشف الموضوع وتبدأ المزايدة؛ أعلى رقم يلتزم خلال 30 ثانية.' },
  { id: 'cipher', title: 'الشفرة', sub: 'سباي ماستر • كلمة سرية', color: '#00f5d4', icon: Shield, badge: 'جماعي', intro: 'السباي ماستر يشوف الكلمة السرية على جواله ويرسل تلميح من كلمة واحدة لفريقه.' },
  { id: 'oscar', title: 'الأوسكاري', sub: '60 ثانية • 5 كلمات تمثيل', color: '#ff6b6b', icon: Award, badge: 'تمثيل', intro: 'قدامكم 60 ثانية لتمثيل 5 كلمات بدون نطق الكلمة نفسها.' },
  { id: 'hidden', title: 'الجواب المستخبي', sub: 'مثل/فيلم • زر الإجابة', color: '#2cb67d', icon: Radio, badge: 'جرس', intro: 'نكشف الأجزاء حبة حبة، وأول فريق يضغط الجرس صح يكسب الجولة.' },
  { id: 'telepathy', title: 'التخاطر', sub: 'أنت معي ولا ضدي؟', color: '#a855f7', icon: Users, badge: 'توافق', intro: 'اكتبوا إجاباتكم سراً من الجوال، وشوفوا هل أنتم متفقين ولا مختلفين.' },
  { id: 'distribute', title: 'وزع يا ذيبان', sub: '7 خيارات • 10 عملات', color: '#f59e0b', icon: Coins, badge: 'تكتيك', intro: 'وزّعوا 10 عملات على 7 خيارات؛ العملات اللي على الجواب الصح تبقى لكم.' },
  { id: 'pharaoh', title: 'عون أو فرعون', sub: 'تخمين رقمي • رفع أو تثبيت', color: '#38bdf8', icon: Sliders, badge: 'تحدي', intro: 'أرسلوا تخمينكم الرقمي من الجوال، والأقرب للرقم الصحيح يكسب.' },
  { id: 'shakhlel', title: 'شخلل', sub: 'توقع خويك • 4 شرائح 25%', color: '#ec4899', icon: Shuffle, badge: 'نفسي', intro: 'وزّعوا 4 شرائح (كل شريحة 25%) على الخيارات حسب توقعكم لخويكم.' },
  { id: 'silent', title: 'بدون كلام (مخاطرة)', sub: 'عادي نقطة أو مخاطرة نقطتين', color: '#10b981', icon: AlertTriangle, badge: 'مخاطرة', intro: 'اختر عادي (نقطة) أو مخاطرة (20 ثانية بنقطتين) ومثّل بدون صوت.' },
];

// ---------- Fallback Banks (used if questionsBank lacks a key) ----------
const FALLBACK_BANKS = {
  speed: [
    { id: 'sp1', category: 'تطبيقات جوال', items: ['واتساب', 'سناب شات', 'إنستقرام', 'تيك توك', 'أبشر', 'جاهز', 'هنقرستيشن', 'تويتر X', 'يوتيوب', 'سبوتيفاي'] },
    { id: 'sp2', category: 'مطاعم مشهورة', items: ['البيك', 'ماكدونالدز', 'كنتاكي', 'هرفي', 'كودو', 'شاورمر', 'مايسترو', 'بيتزا هت', 'الطازج', 'دانكن'] },
  ],
  scratch: [
    { id: 'sc1', category: 'دولة', answer: 'اليابان', hints: ['عملتها الين', 'شرق آسيا', 'علمها أبيض بدائرة حمراء', 'عاصمتها طوكيو', 'السوشي والأنمي', 'جبل فوجي'] },
    { id: 'sc2', category: 'أكلة', answer: 'الكبسة', hints: ['طبق ولائم', 'أرز طويل الحبة', 'هيل ولومي', 'دقوس حارة', 'لحم أو دجاج', 'أشهر طبق سعودي'] },
  ],
  auction: [
    { id: 'au1', topic: 'وحدات قياس' },
    { id: 'au2', topic: 'عواصم أوروبية' },
    { id: 'au3', topic: 'أنهار حول العالم' },
  ],
  cipher: [
    { id: 'ci1', word: 'الصحراء' },
    { id: 'ci2', word: 'الغواصة' },
    { id: 'ci3', word: 'البوصلة' },
  ],
  oscar: [
    { id: 'os1', items: ['تمثيل أسنان تعورك', 'تقطيع بصل وتبكي', 'سواقة دباب في الزحمة', 'حارس يصد بلنتي', 'ميكانيكي يغير كفر'] },
  ],
  hidden: [
    {
      id: 'hi1',
      type: 'مثل شعبي',
      answer: 'اللي ما يعرف الصقر يشويه',
      parts: [
        { q: 'ضمير إشارة عامي', a: 'اللي' },
        { q: 'عكس يعرف مع نفي', a: 'ما يعرف' },
        { q: 'طائر جارح للصيد', a: 'الصقر' },
        { q: 'طبخ على الجمر', a: 'يشويه' },
      ],
    },
  ],
  telepathy: [
    { id: 'te1', q: 'أفضل وجبة سحور أو عشاء آخر الليل؟', mode: 'match' },
    { id: 'te2', q: 'أفضل لاعب كرة قدم في التاريخ؟', mode: 'diff' },
  ],
  distribute: [
    { id: 'di1', q: 'أي دولة تمتلك أكبر عدد من الجزر؟', options: ['السويد', 'إندونيسيا', 'الفلبين', 'اليابان', 'النرويج', 'كندا', 'المالديف'], correctIndex: 0 },
  ],
  pharaoh: [
    { id: 'ph1', q: 'كم ارتفاع برج خليفة بالمتر؟', answer: 828 },
    { id: 'ph2', q: 'في أي عام أُطلق أول آيفون؟', answer: 2007 },
  ],
  shakhlel: [
    { id: 'sh1', q: 'لو ربحت مليون ريال، أول شيء تسويه؟', options: ['أسافر', 'سيارة أحلامي', 'أستثمرها', 'أساعد أهلي', 'أخبيها'] },
  ],
  silent: [
    { id: 'si1', prompt: 'القطار السريع' },
    { id: 'si2', prompt: 'كشتة في البر' },
    { id: 'si3', prompt: 'حكم الفيديو VAR' },
  ],
};

const extractImage = (obj) => obj?.imageUrl || obj?.image || obj?.img || obj?.photo || '';

function getNextQuestion(gameId, bank) {
  const source = { ...FALLBACK_BANKS, ...(bank || {}) };
  const list = Array.isArray(source[gameId]) && source[gameId].length ? source[gameId] : FALLBACK_BANKS[gameId] || [];
  if (!list.length) return null;

  let usedAll = {};
  try {
    usedAll = JSON.parse(localStorage.getItem(LS_KEYS.usedQuestions) || '{}');
  } catch {
    usedAll = {};
  }
  const usedSet = new Set(usedAll[gameId] || []);
  let pool = list.filter((item, idx) => !usedSet.has(item.id ?? idx));
  if (!pool.length) {
    usedSet.clear();
    pool = [...list];
  }
  const picked = pool[Math.floor(Math.random() * pool.length)];
  const pickedKey = picked.id ?? list.indexOf(picked);
  usedSet.add(pickedKey);
  usedAll[gameId] = Array.from(usedSet);
  localStorage.setItem(LS_KEYS.usedQuestions, JSON.stringify(usedAll));
  return picked;
}

const THEME_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap');
  body, .font-sans { font-family: 'Cairo', sans-serif !important; }
  .neon-glow-purple { box-shadow: 0 0 28px rgba(127, 90, 240, 0.35); }
  .neon-glow-cyan { box-shadow: 0 0 24px rgba(0, 245, 212, 0.28); }
  .grid-bg {
    background-image: linear-gradient(to right, rgba(127, 90, 240, 0.07) 1px, transparent 1px),
                      linear-gradient(to bottom, rgba(127, 90, 240, 0.07) 1px, transparent 1px);
    background-size: 36px 36px;
  }
`;

// ============================================================================
// MAIN APP
// ============================================================================
export default function MkrkGameHub() {
  const [authReady, setAuthReady] = useState(!auth);
  const [authError, setAuthError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(!db);

  // Persisted Session (teams start empty)
  const [roomCode, setRoomCode] = useState(() => localStorage.getItem(LS_KEYS.room) || '');
  const [role, setRole] = useState(() => localStorage.getItem(LS_KEYS.role) || null); // 'host' | 'player'
  const [playerName, setPlayerName] = useState(() => localStorage.getItem(LS_KEYS.name) || '');
  const [playerTeam, setPlayerTeam] = useState(() => localStorage.getItem(LS_KEYS.team) || 'team1');
  const [playerRole, setPlayerRole] = useState(() => localStorage.getItem(LS_KEYS.playerRole) || 'player');
  const [team1Name, setTeam1Name] = useState(() => localStorage.getItem(LS_KEYS.teamA) ?? '');
  const [team2Name, setTeam2Name] = useState(() => localStorage.getItem(LS_KEYS.teamB) ?? '');
  const playerIdRef = useRef(getOrCreatePlayerId());

  // Join inputs
  const [joinCodeInput, setJoinCodeInput] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().slice(0, 4);
  });
  const [joinNameInput, setJoinNameInput] = useState(() => localStorage.getItem(LS_KEYS.name) || '');

  // Live Room & Players
  const [roomData, setRoomData] = useState(null);
  const [players, setPlayers] = useState([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showIntro, setShowIntro] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState('');

  // Question Bank
  const [questionsBank, setQuestionsBank] = useState(() => {
    try {
      const saved = localStorage.getItem(LS_KEYS.customBank);
      return saved ? { ...FALLBACK_BANKS, ...DEFAULT_QUESTIONS, ...JSON.parse(saved) } : { ...FALLBACK_BANKS, ...DEFAULT_QUESTIONS };
    } catch {
      return { ...FALLBACK_BANKS, ...DEFAULT_QUESTIONS };
    }
  });
  const [bankOpen, setBankOpen] = useState(false);
  const [bankText, setBankText] = useState('');

  useEffect(() => {
    sfx.enabled = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (roomCode) localStorage.setItem(LS_KEYS.room, roomCode);
    else localStorage.removeItem(LS_KEYS.room);
    if (role) localStorage.setItem(LS_KEYS.role, role);
    else localStorage.removeItem(LS_KEYS.role);
    if (playerName) localStorage.setItem(LS_KEYS.name, playerName);
    else localStorage.removeItem(LS_KEYS.name);
    localStorage.setItem(LS_KEYS.team, playerTeam);
    localStorage.setItem(LS_KEYS.playerRole, playerRole);
    localStorage.setItem(LS_KEYS.teamA, team1Name);
    localStorage.setItem(LS_KEYS.teamB, team2Name);
  }, [roomCode, role, playerName, playerTeam, playerRole, team1Name, team2Name]);

  // Anonymous Auth Gate
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      setIsDemoMode(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      try {
        if (!user) await signInAnonymously(auth);
        setAuthReady(true);
        setAuthError('');
      } catch (err) {
        setAuthError(`تعذر المصادقة: ${err.message}`);
        setIsDemoMode(true);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Firestore Listeners
  useEffect(() => {
    if (!authReady || !roomCode || isDemoMode || !db) return;
    const roomRef = doc(db, 'mkrk_rooms', roomCode);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (snap.exists()) {
          setRoomData(snap.data());
          setSyncError('');
        }
      },
      (err) => setSyncError(`خطأ المزامنة: ${err.message}`)
    );

    const playersCol = collection(db, 'mkrk_rooms', roomCode, 'players');
    const unsubPlayers = onSnapshot(
      playersCol,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setPlayers(list);
      },
      (err) => setSyncError(`خطأ اللاعبين: ${err.message}`)
    );

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [authReady, roomCode, isDemoMode]);

  const updateRoom = useCallback(
    async (patch) => {
      setRoomData((prev) => (prev ? { ...prev, ...patch } : prev));
      if (!isDemoMode && db && roomCode) {
        try {
          await updateDoc(doc(db, 'mkrk_rooms', roomCode), patch);
        } catch (err) {
          setSyncError(`فشل التحديث: ${err.message}`);
        }
      }
    },
    [isDemoMode, roomCode]
  );

  const activeGame = useMemo(
    () => GAMES_LIST.find((g) => g.id === roomData?.activeGame) || null,
    [roomData?.activeGame]
  );

  useEffect(() => {
    if (roomData?.activeGame) setShowIntro(true);
  }, [roomData?.activeGame, roomData?.roundKey]);

  // Re-ensure player presence after refresh
  useEffect(() => {
    if (!authReady || role !== 'player' || !roomCode || !playerName || isDemoMode || !db) return;
    const pRef = doc(db, 'mkrk_rooms', roomCode, 'players', playerIdRef.current);
    setDoc(
      pRef,
      { name: playerName, team: playerTeam, role: playerRole, connected: true, lastSeen: serverTimestamp() },
      { merge: true }
    ).catch(() => {});
  }, [authReady, role, roomCode, playerName, playerTeam, playerRole, isDemoMode]);

  const handleCreateRoom = async (demo = false) => {
    sfx.click();
    const code = generateRoomCode();
    const initialRoom = {
      code,
      team1Name: team1Name.trim(),
      team2Name: team2Name.trim(),
      team1Score: 0,
      team2Score: 0,
      activeGame: null,
      roundKey: 0,
      question: null,
      imageUrl: '',
      buzzer: null,
      gameState: {},
      createdAt: Date.now(),
    };
    setRoomCode(code);
    setRoomData(initialRoom);
    setRole('host');
    setIsDemoMode(demo || !db);

    if (demo || !db) {
      setPlayers([
        { id: 'd1', name: 'لاعب 1', team: 'team1', role: 'spymaster' },
        { id: 'd2', name: 'لاعب 2', team: 'team2', role: 'spymaster' },
      ]);
      return;
    }
    try {
      await setDoc(doc(db, 'mkrk_rooms', code), { ...initialRoom, createdAt: serverTimestamp() });
      setSyncError('');
    } catch (err) {
      setSyncError(`تعذر إنشاء الغرفة: ${err.message}`);
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    sfx.click();
    const code = joinCodeInput.trim().toUpperCase();
    const name = joinNameInput.trim();
    if (code.length < 4 || !name) {
      setSyncError('أدخل رمز الغرفة (4 خانات) واسمك.');
      return;
    }
    setRoomCode(code);
    setPlayerName(name);
    setRole('player');
    setSyncError('');

    if (!isDemoMode && db) {
      try {
        await setDoc(
          doc(db, 'mkrk_rooms', code, 'players', playerIdRef.current),
          { name, team: playerTeam, role: playerRole, connected: true, joinedAt: serverTimestamp() },
          { merge: true }
        );
      } catch (err) {
        setSyncError(`تعذر الانضمام: ${err.message}`);
      }
    }
  };

  const handleLeaveRoom = () => {
    sfx.click();
    localStorage.removeItem(LS_KEYS.room);
    localStorage.removeItem(LS_KEYS.role);
    setRoomCode('');
    setRole(null);
    setRoomData(null);
    setPlayers([]);
    setShowIntro(false);
  };

  const handleSelectGame = async (gameId) => {
    sfx.click();
    const q = getNextQuestion(gameId, questionsBank);
    const nextRound = (roomData?.roundKey || 0) + 1;
    await updateRoom({
      activeGame: gameId,
      roundKey: nextRound,
      question: q,
      imageUrl: extractImage(q),
      buzzer: null,
      gameState: {},
    });
  };

  const handleNextQuestion = async () => {
    if (!roomData?.activeGame) return;
    sfx.reveal();
    const q = getNextQuestion(roomData.activeGame, questionsBank);
    const nextRound = (roomData.roundKey || 0) + 1;
    await updateRoom({
      roundKey: nextRound,
      question: q,
      imageUrl: extractImage(q) || roomData.imageUrl || '',
      buzzer: null,
      gameState: {},
    });
  };

  const handleUploadImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 750 * 1024) {
      setSyncError('حجم الصورة كبير، اختر صورة أصغر من 750KB للمزامنة المباشرة.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateRoom({ imageUrl: String(reader.result || '') });
      setSyncError('');
    };
    reader.readAsDataURL(file);
  };

  const addScore = (team, delta) => {
    if (delta > 0) sfx.correct();
    else sfx.wrong();
    const key = team === 'team1' ? 'team1Score' : 'team2Score';
    updateRoom({ [key]: Math.max(0, (roomData?.[key] || 0) + delta) });
  };

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined' || !roomCode) return '';
    return `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
  }, [roomCode]);

  const qrImageUrl = joinUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&bgcolor=16161a&color=00f5d4&data=${encodeURIComponent(joinUrl)}`
    : '';

  const copyJoinLink = () => {
    if (!joinUrl) return;
    navigator.clipboard?.writeText(joinUrl).catch(() => {});
    setCopiedLink(true);
    sfx.click();
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // ---------- Landing ----------
  if (!roomCode || !role) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans overflow-x-hidden">
        <style>{THEME_STYLES}</style>
        <div className="min-h-screen grid-bg flex flex-col items-center justify-center p-4 sm:p-6 relative">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="absolute top-4 left-4 p-3 rounded-xl bg-[#16161a] border border-white/10 text-white/80 hover:text-[#00f5d4]"
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <div className="text-center mb-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#7f5af0]/20 border border-[#7f5af0]/40 text-[#00f5d4] text-sm font-bold mb-4">
              <Sparkles className="w-4 h-4" />
              {authReady ? 'متصل وجاهز للعب' : 'جاري الاتصال...'}
            </div>
            <h1 className="text-5xl sm:text-7xl font-black mb-3 bg-gradient-to-l from-[#00f5d4] via-[#7f5af0] to-[#ff2e63] bg-clip-text text-transparent">
              مكرك • MKRK
            </h1>
            <p className="text-white/70 text-base sm:text-lg">
              11 لعبة جماعية أصلية بمزامنة لحظية، تحكم تفاعلي على الجوال يتغير مع كل سؤال، وبنك أسئلة بدون تكرار.
            </p>
          </div>

          {(authError || syncError) && (
            <div className="w-full max-w-4xl mb-5 p-3 rounded-2xl bg-[#ff2e63]/20 border border-[#ff2e63]/40 text-[#ff2e63] text-sm font-bold text-center">
              {authError || syncError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">
            {/* HOST */}
            <div className="bg-[#16161a]/90 border border-[#7f5af0]/40 rounded-3xl p-6 sm:p-8 neon-glow-purple flex flex-col justify-between">
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#7f5af0]/20 text-[#7f5af0] flex items-center justify-center mb-4">
                  <Monitor className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-black mb-2">إنشاء غرفة (شاشة الهوست)</h2>
                <p className="text-white/60 text-sm mb-6">اكتب أسماء الفرق وابدأ الغرفة مع باركود QR فوري.</p>
                <div className="grid grid-cols-2 gap-3 mb-6">
                  <div>
                    <label className="text-xs text-white/60 mb-1 block">الفريق الأول</label>
                    <input
                      value={team1Name}
                      onChange={(e) => setTeam1Name(e.target.value)}
                      placeholder="اكتب اسم الفريق الأول"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#00f5d4] outline-none text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-white/60 mb-1 block">الفريق الثاني</label>
                    <input
                      value={team2Name}
                      onChange={(e) => setTeam2Name(e.target.value)}
                      placeholder="اكتب اسم الفريق الثاني"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#ff2e63] outline-none text-sm font-bold"
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-2.5">
                <button
                  onClick={() => handleCreateRoom(false)}
                  disabled={!authReady}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-[#7f5af0] to-[#ff2e63] font-black text-base flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Play className="w-5 h-5 fill-current" />
                  إنشاء غرفة أونلاين
                </button>
                <button
                  onClick={() => handleCreateRoom(true)}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold"
                >
                  تجربة فورية (وضع محلي)
                </button>
              </div>
            </div>

            {/* PLAYER */}
            <form onSubmit={handleJoinRoom} className="bg-[#16161a]/90 border border-[#00f5d4]/30 rounded-3xl p-6 sm:p-8 neon-glow-cyan flex flex-col justify-between">
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#00f5d4]/15 text-[#00f5d4] flex items-center justify-center mb-4">
                  <Smartphone className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-black mb-2">انضمام كلاعب (من الجوال)</h2>
                <p className="text-white/60 text-sm mb-4">واجهة الجوال تتغير تلقائياً حسب اللعبة والسؤال.</p>
                <div className="space-y-3 mb-5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase().slice(0, 4))}
                      placeholder="رمز الغرفة"
                      className="px-3 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#00f5d4] outline-none text-center font-black tracking-widest uppercase"
                    />
                    <input
                      value={joinNameInput}
                      onChange={(e) => setJoinNameInput(e.target.value)}
                      placeholder="اسمك"
                      className="px-3 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#00f5d4] outline-none font-bold text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPlayerTeam('team1')}
                      className={`py-2 rounded-xl text-xs font-bold border ${playerTeam === 'team1' ? 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4]' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}
                    >
                      الفريق الأول
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayerTeam('team2')}
                      className={`py-2 rounded-xl text-xs font-bold border ${playerTeam === 'team2' ? 'bg-[#ff2e63]/20 border-[#ff2e63] text-[#ff2e63]' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}
                    >
                      الفريق الثاني
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPlayerRole('player')}
                      className={`py-2 rounded-xl text-xs font-bold border ${playerRole === 'player' ? 'bg-[#7f5af0]/20 border-[#7f5af0] text-white' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}
                    >
                      لاعب
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayerRole('spymaster')}
                      className={`py-2 rounded-xl text-xs font-bold border ${playerRole === 'spymaster' ? 'bg-[#ffbe0b]/20 border-[#ffbe0b] text-[#ffbe0b]' : 'bg-[#0f0e17] border-white/10 text-white/60'}`}
                    >
                      سباي ماستر
                    </button>
                  </div>
                </div>
              </div>
              <button
                type="submit"
                disabled={!authReady}
                className="w-full py-3.5 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black text-base flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <QrCode className="w-5 h-5" />
                دخول الغرفة الآن
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Player Controller (Interactive per Game & Question) ----------
  if (role === 'player') {
    return (
      <PlayerController
        roomCode={roomCode}
        roomData={roomData}
        playerName={playerName}
        playerTeam={playerTeam}
        playerRole={playerRole}
        playerId={playerIdRef.current}
        activeGame={activeGame}
        showIntro={showIntro}
        setShowIntro={setShowIntro}
        updateRoom={updateRoom}
        onLeave={handleLeaveRoom}
        soundEnabled={soundEnabled}
        setSoundEnabled={setSoundEnabled}
        syncError={syncError}
      />
    );
  }

  // ---------- Host View ----------
  return (
    <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans flex flex-col">
      <style>{THEME_STYLES}</style>

      <header className="sticky top-0 z-40 bg-[#16161a]/95 backdrop-blur-md border-b border-white/10 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button onClick={handleLeaveRoom} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[#ff2e63]">
              <Home className="w-5 h-5" />
            </button>
            {activeGame && (
              <button
                onClick={() => updateRoom({ activeGame: null, buzzer: null, gameState: {} })}
                className="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#7f5af0]/20 border border-[#7f5af0]/40 text-xs font-bold text-[#00f5d4]"
              >
                <ChevronLeft className="w-4 h-4 rotate-180" />
                الألعاب
              </button>
            )}
            <div className="px-3 py-1.5 rounded-xl bg-[#0f0e17] border border-white/10 text-xs font-black text-[#00f5d4] tracking-widest">
              {roomCode}
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5 mx-auto">
            <div className="flex items-center gap-2 bg-[#00f5d4]/10 border border-[#00f5d4]/30 px-3 py-1.5 rounded-2xl">
              <button onClick={() => addScore('team1', -1)} className="p-1 rounded-lg hover:bg-white/10"><Minus className="w-3.5 h-3.5" /></button>
              <div className="text-center min-w-[80px]">
                <input
                  value={team1Name}
                  onChange={(e) => setTeam1Name(e.target.value)}
                  onBlur={() => updateRoom({ team1Name: team1Name.trim() })}
                  placeholder="الفريق الأول"
                  className="bg-transparent text-center text-[10px] font-bold text-[#00f5d4] outline-none w-[85px]"
                />
                <div className="text-xl font-black leading-none">{roomData?.team1Score || 0}</div>
              </div>
              <button onClick={() => addScore('team1', 1)} className="p-1 rounded-lg bg-[#00f5d4]/20 text-[#00f5d4]"><Plus className="w-3.5 h-3.5" /></button>
            </div>

            <span className="text-white/30 font-black text-sm">VS</span>

            <div className="flex items-center gap-2 bg-[#ff2e63]/10 border border-[#ff2e63]/30 px-3 py-1.5 rounded-2xl">
              <button onClick={() => addScore('team2', -1)} className="p-1 rounded-lg hover:bg-white/10"><Minus className="w-3.5 h-3.5" /></button>
              <div className="text-center min-w-[80px]">
                <input
                  value={team2Name}
                  onChange={(e) => setTeam2Name(e.target.value)}
                  onBlur={() => updateRoom({ team2Name: team2Name.trim() })}
                  placeholder="الفريق الثاني"
                  className="bg-transparent text-center text-[10px] font-bold text-[#ff2e63] outline-none w-[85px]"
                />
                <div className="text-xl font-black leading-none">{roomData?.team2Score || 0}</div>
              </div>
              <button onClick={() => addScore('team2', 1)} className="p-1 rounded-lg bg-[#ff2e63]/20 text-[#ff2e63]"><Plus className="w-3.5 h-3.5" /></button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => { setBankText(JSON.stringify(questionsBank, null, 2)); setBankOpen(true); }}
              className="px-3 py-2 rounded-xl bg-white/5 border border-[#ffbe0b]/30 text-[#ffbe0b] text-xs font-bold flex items-center gap-1.5"
            >
              <Database className="w-4 h-4" />
              بنك الأسئلة
            </button>
            <button onClick={() => setSoundEnabled(!soundEnabled)} className="p-2 rounded-xl bg-white/5 border border-white/10">
              {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {syncError && (
          <div className="p-3 rounded-2xl bg-[#ff2e63]/20 border border-[#ff2e63]/40 text-[#ff2e63] text-sm font-bold text-center">
            {syncError}
          </div>
        )}

        {roomData?.buzzer && (
          <div className="p-4 rounded-2xl bg-gradient-to-l from-[#ffbe0b] to-[#ff6b6b] text-[#0f0e17] font-black text-center text-lg flex items-center justify-center gap-3">
            <Radio className="w-5 h-5" />
            أسرع ضغطة: {roomData.buzzer.playerName}
            <button onClick={() => updateRoom({ buzzer: null })} className="px-3 py-1 rounded-lg bg-[#0f0e17] text-[#ffbe0b] text-xs flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" />
              تصفير
            </button>
          </div>
        )}

        {!activeGame ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-[#16161a] border border-white/10 rounded-3xl p-5 text-center">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00f5d4] mb-2">
                  <QrCode className="w-4 h-4" />
                  امسح الباركود للانضمام من جوالك
                </div>
                <div className="bg-[#0f0e17] p-3 rounded-2xl inline-block border border-[#00f5d4]/30 mb-3">
                  {qrImageUrl && <img src={qrImageUrl} alt="QR Code" className="w-44 h-44 rounded-xl" />}
                </div>
                <div className="text-3xl font-black tracking-[0.25em] text-[#ffbe0b] mb-3">{roomCode}</div>
                <button onClick={copyJoinLink} className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center justify-center gap-2">
                  {copiedLink ? <Check className="w-4 h-4 text-[#00f5d4]" /> : <Copy className="w-4 h-4" />}
                  {copiedLink ? 'تم نسخ الرابط!' : 'نسخ رابط الانضمام'}
                </button>
              </div>

              <div className="bg-[#16161a] border border-white/10 rounded-3xl p-5">
                <h3 className="font-black text-sm flex items-center gap-2 mb-3">
                  <Users className="w-4 h-4 text-[#7f5af0]" />
                  اللاعبون المتصلين ({players.length})
                </h3>
                {players.length === 0 ? (
                  <p className="text-xs text-white/40 text-center py-4">في انتظار دخول الشباب...</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {players.map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0f0e17] border border-white/5 text-xs">
                        <span className="font-bold">{p.name}</span>
                        <div className="flex items-center gap-2">
                          {p.role === 'spymaster' && <span className="px-1.5 py-0.5 rounded bg-[#ffbe0b]/20 text-[#ffbe0b] text-[10px]">سباي</span>}
                          {!isDemoMode && db && (
                            <button onClick={() => deleteDoc(doc(db, 'mkrk_rooms', roomCode, 'players', p.id))} className="text-[#ff2e63]">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-8">
              <h2 className="text-2xl font-black mb-1">اختر اللعبة من قائمة مكرك</h2>
              <p className="text-xs text-white/50 mb-4">الألعاب الـ 11 الأصلية جاهزة بالكامل</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {GAMES_LIST.map((g) => {
                  const Icon = g.icon;
                  return (
                    <button
                      key={g.id}
                      onClick={() => handleSelectGame(g.id)}
                      className="group text-right bg-[#16161a] hover:bg-[#1e1e26] border border-white/10 hover:border-white/25 rounded-2xl p-4 transition relative overflow-hidden"
                    >
                      <div className="absolute top-0 left-0 w-1.5 h-full" style={{ backgroundColor: g.color }} />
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
          <ActiveHostGame
            game={activeGame}
            roomData={roomData}
            showIntro={showIntro}
            setShowIntro={setShowIntro}
            updateRoom={updateRoom}
            addScore={addScore}
            onNextQuestion={handleNextQuestion}
            onUploadImage={handleUploadImage}
            onOpenLightbox={(url) => setLightboxUrl(url)}
          />
        )}
      </main>

      {/* Lightbox */}
      {lightboxUrl && (
        <div onClick={() => setLightboxUrl('')} className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <button onClick={() => setLightboxUrl('')} className="absolute top-5 left-5 p-3 rounded-2xl bg-[#16161a] border border-white/15">
            <X className="w-6 h-6" />
          </button>
          <img src={lightboxUrl} alt="مكبر" onClick={(e) => e.stopPropagation()} className="max-w-full max-h-[90vh] object-contain rounded-2xl" />
        </div>
      )}

      {/* Bank Editor Modal */}
      {bankOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-3xl bg-[#16161a] border border-[#7f5af0]/40 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[#00f5d4]">تعديل بنك الأسئلة (JSON)</h3>
              <button onClick={() => setBankOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <textarea
              value={bankText}
              onChange={(e) => setBankText(e.target.value)}
              rows={15}
              dir="ltr"
              className="w-full p-3 rounded-2xl bg-[#0f0e17] border border-white/10 font-mono text-xs outline-none"
            />
            <div className="flex flex-wrap justify-between gap-2">
              <button
                onClick={() => {
                  const fresh = { ...FALLBACK_BANKS, ...DEFAULT_QUESTIONS };
                  setQuestionsBank(fresh);
                  localStorage.removeItem(LS_KEYS.customBank);
                  localStorage.removeItem(LS_KEYS.usedQuestions);
                  setBankText(JSON.stringify(fresh, null, 2));
                }}
                className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold"
              >
                استعادة الافتراضي
              </button>
              <div className="flex gap-2">
                <button onClick={() => setBankOpen(false)} className="px-4 py-2 rounded-xl bg-white/5 text-xs font-bold">إلغاء</button>
                <button
                  onClick={() => {
                    try {
                      const parsed = JSON.parse(bankText);
                      const merged = { ...FALLBACK_BANKS, ...parsed };
                      setQuestionsBank(merged);
                      localStorage.setItem(LS_KEYS.customBank, JSON.stringify(merged));
                      setBankOpen(false);
                    } catch {
                      alert('صيغة JSON غير صحيحة.');
                    }
                  }}
                  className="px-5 py-2 rounded-xl bg-[#00f5d4] text-[#0f0e17] text-xs font-black"
                >
                  حفظ البنك
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// PLAYER CONTROLLER (Changes per game AND per roundKey)
// ============================================================================
function PlayerController({
  roomCode, roomData, playerName, playerTeam, playerRole, playerId,
  activeGame, showIntro, setShowIntro, updateRoom, onLeave, soundEnabled, setSoundEnabled, syncError,
}) {
  const gs = roomData?.gameState || {};
  const roundKey = roomData?.roundKey || 0;
  const gameId = roomData?.activeGame;

  const [textInput, setTextInput] = useState('');
  const [numberInput, setNumberInput] = useState('');
  const [coins, setCoins] = useState([0, 0, 0, 0, 0, 0, 0]);
  const [chips, setChips] = useState([0, 0, 0, 0, 0]);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setTextInput('');
    setNumberInput('');
    setCoins([0, 0, 0, 0, 0, 0, 0]);
    setChips([0, 0, 0, 0, 0]);
    setSubmitted(false);
  }, [gameId, roundKey]);

  const teamKey = playerTeam === 'team1' ? '1' : '2';
  const teamLabel = playerTeam === 'team1' ? (roomData?.team1Name || 'الفريق الأول') : (roomData?.team2Name || 'الفريق الثاني');

  const sendStatePatch = (patch) => {
    sfx.correct();
    setSubmitted(true);
    updateRoom({ gameState: { ...gs, ...patch } });
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans p-4 flex flex-col">
      <style>{THEME_STYLES}</style>
      <header className="flex items-center justify-between mb-4">
        <button onClick={onLeave} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-[#ff2e63]">
          <Home className="w-4 h-4" />
          خروج
        </button>
        <div className="font-black text-[#00f5d4]">مكرك • {roomCode}</div>
        <button onClick={() => setSoundEnabled(!soundEnabled)} className="p-2 rounded-xl bg-white/5 border border-white/10">
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </header>

      <div className="max-w-md w-full mx-auto flex-1 flex flex-col gap-4">
        <div className="bg-[#16161a] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="font-black text-base">{playerName}</div>
            <div className={`text-xs font-bold ${playerTeam === 'team1' ? 'text-[#00f5d4]' : 'text-[#ff2e63]'}`}>
              {teamLabel} • {playerRole === 'spymaster' ? 'سباي ماستر' : 'لاعب'}
            </div>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#0f0e17] border border-white/10 text-xs font-black text-[#ffbe0b]">
            {activeGame?.title || 'اللوبي'}
          </div>
        </div>

        {syncError && <div className="p-3 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold text-center">{syncError}</div>}

        {activeGame && showIntro && (
          <div className="p-4 rounded-2xl bg-[#16161a] border border-[#ffbe0b]/40 space-y-2.5 text-right">
            <div className="font-black text-[#ffbe0b]">{activeGame.title}</div>
            <p className="text-sm text-white/90">{activeGame.intro}</p>
            <button onClick={() => setShowIntro(false)} className="px-4 py-1.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-xs">
              ابدأ اللعب
            </button>
          </div>
        )}

        <div className="flex-1 bg-[#16161a] border border-white/10 rounded-3xl p-5 flex flex-col justify-center items-center text-center gap-4">
          {!gameId && (
            <div className="space-y-2">
              <Sparkles className="w-12 h-12 text-[#7f5af0] mx-auto animate-pulse" />
              <div className="font-black text-lg">بانتظار الهوست يختار اللعبة</div>
            </div>
          )}

          {/* Buzzer ONLY for hidden proverb */}
          {gameId === 'hidden' && (
            <>
              <button
                onClick={() => {
                  if (roomData?.buzzer) return;
                  sfx.buzzer();
                  updateRoom({ buzzer: { id: playerId, team: playerTeam, playerName, at: Date.now() } });
                }}
                disabled={Boolean(roomData?.buzzer)}
                className={`w-56 h-56 rounded-full font-black text-3xl flex flex-col items-center justify-center gap-2 border-8 transition active:scale-95 ${
                  roomData?.buzzer
                    ? 'bg-white/10 border-white/20 text-white/40'
                    : 'bg-gradient-to-b from-[#2cb67d] to-[#15803d] border-[#2cb67d]/40 text-white shadow-[0_0_45px_rgba(44,182,125,0.45)]'
                }`}
              >
                <Radio className="w-12 h-12" />
                {roomData?.buzzer ? 'مغلق' : 'الجرس!'}
              </button>
              {roomData?.buzzer && <div className="text-sm font-bold text-[#ffbe0b]">أسرع ضغطة: {roomData.buzzer.playerName}</div>}
            </>
          )}

          {/* Cipher */}
          {gameId === 'cipher' && (
            playerRole === 'spymaster' ? (
              <div className="w-full space-y-3">
                <div className="text-xs text-[#00f5d4] font-bold">الكلمة السرية (لك فقط)</div>
                <div className="text-3xl font-black py-4 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/40 text-[#ffbe0b]">
                  {roomData?.question?.word || 'بانتظار الكلمة...'}
                </div>
                <input
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="تلميح من كلمة واحدة..."
                  className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center font-bold"
                />
                <button
                  onClick={() => textInput.trim() && sendStatePatch({ [`hint${teamKey}`]: textInput.trim() })}
                  className="w-full py-3 rounded-xl bg-[#00f5d4] text-[#0f0e17] font-black"
                >
                  {submitted ? 'تم الإرسال ✓' : 'إرسال التلميح'}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <Shield className="w-12 h-12 text-[#00f5d4] mx-auto" />
                <div className="font-black">انتظر تلميح السباي ماستر</div>
              </div>
            )
          )}

          {/* Telepathy */}
          {gameId === 'telepathy' && (
            <div className="w-full space-y-3">
              <div className="text-base font-black text-[#a855f7]">{roomData?.question?.q || 'بانتظار السؤال...'}</div>
              <input
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="اكتب إجابتك السرية..."
                className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center font-bold"
              />
              <button
                onClick={() => textInput.trim() && sendStatePatch({ [`ans${teamKey}`]: textInput.trim() })}
                className="w-full py-3 rounded-xl bg-[#a855f7] font-black"
              >
                {submitted ? 'تم الإرسال ✓' : 'إرسال سري'}
              </button>
            </div>
          )}

          {/* Distribute (10 coins across 7 options) */}
          {gameId === 'distribute' && Array.isArray(roomData?.question?.options) && (
            <div className="w-full space-y-2 text-right">
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-[#ffbe0b]">المتبقي: {10 - coins.reduce((a, b) => a + b, 0)} عملات</span>
                <span className="text-white/50">وزّع 10 عملات</span>
              </div>
              {roomData.question.options.map((opt, idx) => (
                <div key={idx} className="flex items-center justify-between bg-[#0f0e17] px-3 py-2 rounded-xl border border-white/10">
                  <span className="text-xs font-bold">{opt}</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setCoins((c) => c.map((v, i) => (i === idx ? Math.max(0, v - 1) : v)))} className="w-7 h-7 rounded-lg bg-white/10 font-bold">-</button>
                    <span className="w-5 text-center font-black text-[#ffbe0b]">{coins[idx] || 0}</span>
                    <button
                      onClick={() => {
                        if (coins.reduce((a, b) => a + b, 0) < 10) {
                          setCoins((c) => c.map((v, i) => (i === idx ? v + 1 : v)));
                        }
                      }}
                      className="w-7 h-7 rounded-lg bg-[#ffbe0b] text-[#0f0e17] font-bold"
                    >+</button>
                  </div>
                </div>
              ))}
              <button onClick={() => sendStatePatch({ [`coins${teamKey}`]: coins })} className="w-full py-3 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black mt-2">
                {submitted ? 'تم التثبيت ✓' : 'تأكيد التوزيع'}
              </button>
            </div>
          )}

          {/* Pharaoh */}
          {gameId === 'pharaoh' && (
            <div className="w-full space-y-3">
              <div className="text-base font-black text-[#38bdf8]">{roomData?.question?.q || 'بانتظار السؤال الرقمي...'}</div>
              <input
                type="number"
                value={numberInput}
                onChange={(e) => setNumberInput(e.target.value)}
                placeholder="اكتب الرقم..."
                className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 text-center text-2xl font-black"
              />
              <button
                onClick={() => numberInput !== '' && sendStatePatch({ [`guess${teamKey}`]: Number(numberInput) })}
                className="w-full py-3 rounded-xl bg-[#38bdf8] text-[#0f0e17] font-black"
              >
                {submitted ? 'تم الإرسال ✓' : 'إرسال الرقم'}
              </button>
            </div>
          )}

          {/* Shakhlel (4 chips x 25%) */}
          {gameId === 'shakhlel' && Array.isArray(roomData?.question?.options) && (
            <div className="w-full space-y-2 text-right">
              <div className="text-xs font-bold text-[#ec4899] text-center mb-2">
                {roomData.question.q} • المتبقي: {(4 - chips.reduce((a, b) => a + b, 0)) * 25}%
              </div>
              {roomData.question.options.map((opt, idx) => (
                <div key={idx} className="flex items-center justify-between bg-[#0f0e17] px-3 py-2 rounded-xl border border-white/10">
                  <span className="text-xs font-bold">{opt}</span>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => setChips((c) => c.map((v, i) => (i === idx ? Math.max(0, v - 1) : v)))} className="px-2 py-1 rounded bg-white/10 text-xs">-</button>
                    <span className="px-2 py-1 rounded bg-[#ec4899]/20 text-[#ec4899] text-xs font-black">{(chips[idx] || 0) * 25}%</span>
                    <button
                      onClick={() => {
                        if (chips.reduce((a, b) => a + b, 0) < 4) {
                          setChips((c) => c.map((v, i) => (i === idx ? v + 1 : v)));
                        }
                      }}
                      className="px-2 py-1 rounded bg-[#ec4899] text-white text-xs font-black"
                    >+</button>
                  </div>
                </div>
              ))}
              <button onClick={() => sendStatePatch({ [`chips${teamKey}`]: chips })} className="w-full py-3 rounded-xl bg-[#ec4899] font-black mt-2">
                {submitted ? 'تم الإرسال ✓' : 'تأكيد التوقعات'}
              </button>
            </div>
          )}

          {/* Scratch hints view on mobile */}
          {gameId === 'scratch' && (
            <div className="w-full space-y-2 text-right">
              <div className="text-xs font-bold text-[#ffbe0b] text-center">الفئة: {roomData?.question?.category || '—'}</div>
              {(gs.revealedHints || []).length === 0 ? (
                <div className="text-xs text-white/50 text-center py-6">بانتظار الهوست يكشف التلميحات...</div>
              ) : (
                (gs.revealedHints || []).map((h, i) => (
                  <div key={i} className="p-3 rounded-xl bg-[#0f0e17] border border-[#ffbe0b]/30 text-sm font-bold">{h}</div>
                ))
              )}
            </div>
          )}

          {/* Speed / Auction / Oscar / Silent */}
          {['speed', 'auction', 'oscar', 'silent'].includes(gameId) && (
            <div className="space-y-2">
              <Flame className="w-12 h-12 text-[#ffbe0b] mx-auto" />
              <div className="font-black text-lg">تابع شاشة الهوست</div>
              <div className="text-xs text-white/60">
                {gameId === 'speed' && (roomData?.question?.category || 'تحدي السرعة')}
                {gameId === 'auction' && (gs.revealed ? roomData?.question?.topic : 'المزاد مخفي')}
                {gameId === 'oscar' && 'تمثيل الكلمات 60 ثانية'}
                {gameId === 'silent' && (gs.mode ? `الوضع: ${gs.mode === 'risk' ? 'مخاطرة (2)' : 'عادي (1)'}` : 'بانتظار اختيار الوضع')}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// HOST ACTIVE GAME STAGE (All 11 Original Games)
// ============================================================================
function ActiveHostGame({ game, roomData, showIntro, setShowIntro, updateRoom, addScore, onNextQuestion, onUploadImage, onOpenLightbox }) {
  const q = roomData?.question || {};
  const gs = roomData?.gameState || {};
  const [time, setTime] = useState(40);
  const [running, setRunning] = useState(false);
  const [freeze, setFreeze] = useState(false);
  const [roundScore, setRoundScore] = useState(0);
  const [revealedHintCount, setRevealedHintCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [doneOscar, setDoneOscar] = useState([]);
  const [openParts, setOpenParts] = useState([]);
  const [revealSecret, setRevealSecret] = useState(false);

  useEffect(() => {
    setRunning(false);
    setFreeze(false);
    setRoundScore(0);
    setRevealedHintCount(0);
    setWrongCount(0);
    setShowAnswer(false);
    setDoneOscar([]);
    setOpenParts([]);
    setRevealSecret(false);
    if (game.id === 'speed') setTime(40);
    else if (game.id === 'auction') setTime(30);
    else if (game.id === 'oscar') setTime(60);
    else if (game.id === 'silent') setTime(20);
  }, [game.id, roomData?.roundKey]);

  useEffect(() => {
    if (!running || freeze) return;
    if (time <= 0) {
      setRunning(false);
      sfx.buzzer();
      return;
    }
    const t = setTimeout(() => {
      setTime((s) => s - 1);
      if (time <= 5) sfx.tick();
    }, 1000);
    return () => clearTimeout(t);
  }, [running, time, freeze]);

  const t1 = roomData?.team1Name || 'الفريق الأول';
  const t2 = roomData?.team2Name || 'الفريق الثاني';

  return (
    <div className="bg-[#16161a] border border-white/10 rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${game.color}22`, color: game.color }}>
            <game.icon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black">{game.title}</h2>
            <p className="text-xs text-white/50">{game.sub}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setShowIntro((v) => !v)} className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold">
            {showIntro ? 'إخفاء الشرح' : 'عرض الشرح'}
          </button>
          <label className="px-3 py-2 rounded-xl bg-[#7f5af0]/20 border border-[#7f5af0]/40 text-xs font-black cursor-pointer flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            رفع صورة
            <input type="file" accept="image/*" onChange={onUploadImage} className="hidden" />
          </label>
          <button onClick={onNextQuestion} className="px-4 py-2 rounded-xl bg-[#00f5d4] text-[#0f0e17] text-xs font-black">
            سؤال جديد
          </button>
        </div>
      </div>

      {showIntro && (
        <div className="rounded-2xl bg-[#0f0e17] border border-[#ffbe0b]/40 p-4 space-y-3">
          <p className="text-base text-white/90">{game.intro}</p>
          <button onClick={() => setShowIntro(false)} className="px-5 py-2 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-xs">
            ابدأ اللعب
          </button>
        </div>
      )}

      {/* Expanded image stage once intro is dismissed */}
      {!showIntro && roomData?.imageUrl && (
        <div className="relative rounded-3xl bg-[#0f0e17] border border-white/10 p-3 flex items-center justify-center max-h-[72vh]">
          <img
            src={roomData.imageUrl}
            alt="محتوى الجولة"
            onClick={() => onOpenLightbox(roomData.imageUrl)}
            className="max-w-full max-h-[68vh] object-contain rounded-2xl cursor-zoom-in"
          />
          <button
            onClick={() => onOpenLightbox(roomData.imageUrl)}
            className="absolute bottom-4 left-4 px-3 py-1.5 rounded-xl bg-[#16161a]/90 border border-white/15 text-xs font-black flex items-center gap-1"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#00f5d4]" />
            تكبير
          </button>
        </div>
      )}

      {/* 1. Speed */}
      {game.id === 'speed' && (
        <div className="space-y-4 text-center">
          <div className="flex justify-center gap-8">
            <div><div className="text-xs text-white/50">الوقت</div><div className="text-5xl font-black text-[#00f5d4]">{time}</div></div>
            <div><div className="text-xs text-white/50">النقاط</div><div className="text-5xl font-black text-[#ffbe0b]">{roundScore}</div></div>
          </div>
          <div className="text-xs font-bold text-[#ff2e63]">{q.category}</div>
          <div className="py-10 rounded-3xl bg-[#0f0e17] border border-white/10 text-4xl font-black">
            {freeze ? 'تجميد 3 ثواني!' : (q.items?.[roundScore % (q.items?.length || 1)] || '—')}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={() => setRunning(!running)} className="px-5 py-2.5 rounded-xl bg-[#7f5af0] font-black">{running ? 'إيقاف' : 'ابدأ'}</button>
            <button onClick={() => { sfx.correct(); setRoundScore((s) => s + 1); }} className="px-5 py-2.5 rounded-xl bg-[#00f5d4] text-[#0f0e17] font-black">صح (+1)</button>
            <button onClick={() => { sfx.wrong(); setFreeze(true); setTimeout(() => setFreeze(false), 3000); }} className="px-5 py-2.5 rounded-xl bg-[#ff2e63] font-black">باس (تجميد 3ث)</button>
            <button onClick={() => addScore('team1', roundScore)} className="px-4 py-2.5 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">+{roundScore} لـ {t1}</button>
            <button onClick={() => addScore('team2', roundScore)} className="px-4 py-2.5 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">+{roundScore} لـ {t2}</button>
          </div>
        </div>
      )}

      {/* 2. Scratch */}
      {game.id === 'scratch' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-black text-lg">
              النقاط الحالية: <span className="text-[#00f5d4]">{wrongCount >= 3 ? 0 : Math.max(10, 70 - revealedHintCount * 10)}</span>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { sfx.wrong(); setWrongCount((w) => Math.min(3, w + 1)); }} className="px-3 py-1.5 rounded-xl bg-[#ff2e63] text-xs font-bold">خطأ ({wrongCount}/3)</button>
              <button onClick={() => { sfx.reveal(); setShowAnswer(true); }} className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold">كشف الجواب</button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(q.hints || []).map((h, i) => {
              const open = i < revealedHintCount;
              return (
                <button
                  key={i}
                  onClick={() => {
                    if (!open) {
                      sfx.reveal();
                      const nextCount = i + 1;
                      setRevealedHintCount(nextCount);
                      updateRoom({ gameState: { ...gs, revealedHints: (q.hints || []).slice(0, nextCount) } });
                    }
                  }}
                  className={`p-4 rounded-2xl border min-h-[96px] text-right ${open ? 'bg-[#0f0e17] border-[#ffbe0b]/50 font-bold text-sm' : 'bg-[#7f5af0]/15 border-[#7f5af0]/30 text-center flex flex-col items-center justify-center'}`}
                >
                  {open ? h : <><Lock className="w-5 h-5 text-[#7f5af0] mb-1" /><span className="text-xs font-black">اقشط {i + 1} (-10)</span></>}
                </button>
              );
            })}
          </div>
          {showAnswer && <div className="p-4 rounded-2xl bg-[#00f5d4]/20 border border-[#00f5d4] text-center text-2xl font-black text-[#00f5d4]">الجواب: {q.answer}</div>}
          <div className="flex gap-2 justify-center">
            <button onClick={() => addScore('team1', wrongCount >= 3 ? 0 : Math.max(10, 70 - revealedHintCount * 10))} className="px-4 py-2 rounded-xl bg-[#00f5d4]/20 text-[#00f5d4] text-xs font-bold">منح لـ {t1}</button>
            <button onClick={() => addScore('team2', wrongCount >= 3 ? 0 : Math.max(10, 70 - revealedHintCount * 10))} className="px-4 py-2 rounded-xl bg-[#ff2e63]/20 text-[#ff2e63] text-xs font-bold">منح لـ {t2}</button>
          </div>
        </div>
      )}

      {/* 3. Auction */}
      {game.id === 'auction' && (
        <div className="space-y-4 text-center">
          <div className="py-8 rounded-3xl bg-[#0f0e17] border border-white/10 text-3xl font-black text-[#ffbe0b]">
            {gs.revealed ? q.topic : 'موضوع المزاد مخفي'}
          </div>
          <div className="flex items-center justify-center gap-6">
            <div className="text-4xl font-black text-[#00f5d4]">{time}s</div>
            <div className="flex items-center gap-2 bg-[#0f0e17] px-4 py-2 rounded-2xl border border-white/10">
              <button onClick={() => updateRoom({ gameState: { ...gs, bid: Math.max(1, (gs.bid || 5) - 1) } })} className="p-1.5 rounded bg-white/10"><Minus className="w-4 h-4" /></button>
              <span className="text-2xl font-black text-[#7f5af0] px-2">{gs.bid || 5}</span>
              <button onClick={() => updateRoom({ gameState: { ...gs, bid: (gs.bid || 5) + 1 } })} className="p-1.5 rounded bg-[#7f5af0]"><Plus className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="flex justify-center gap-2">
            <button onClick={() => { sfx.reveal(); updateRoom({ gameState: { ...gs, revealed: true } }); }} className="px-5 py-2.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black">كشف الموضوع</button>
            <button onClick={() => setRunning(!running)} className="px-5 py-2.5 rounded-xl bg-[#7f5af0] font-black">{running ? 'إيقاف' : 'ابدأ 30ث'}</button>
          </div>
        </div>
      )}

      {/* 4. Cipher */}
      {game.id === 'cipher' && (
        <div className="grid grid-cols-2 gap-4 text-center">
          <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/30">
            <div className="text-xs text-[#00f5d4] mb-1">تلميح {t1}</div>
            <div className="text-2xl font-black">{gs.hint1 || '...'}</div>
          </div>
          <div className="p-5 rounded-2xl bg-[#0f0e17] border border-[#ff2e63]/30">
            <div className="text-xs text-[#ff2e63] mb-1">تلميح {t2}</div>
            <div className="text-2xl font-black">{gs.hint2 || '...'}</div>
          </div>
        </div>
      )}

      {/* 5. Oscar */}
      {game.id === 'oscar' && (
        <div className="space-y-4 text-center">
          <div className="text-5xl font-black text-[#ff6b6b]">{time}s</div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            {(q.items || []).map((w, i) => (
              <button
                key={i}
                onClick={() => { sfx.correct(); setDoneOscar((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i])); }}
                className={`p-4 rounded-2xl border text-sm font-bold ${doneOscar.includes(i) ? 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4] line-through' : 'bg-[#0f0e17] border-white/10'}`}
              >
                {w}
              </button>
            ))}
          </div>
          <button onClick={() => setRunning(!running)} className="px-6 py-2.5 rounded-xl bg-[#7f5af0] font-black">{running ? 'إيقاف' : 'ابدأ 60ث'}</button>
        </div>
      )}

      {/* 6. Hidden */}
      {game.id === 'hidden' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(q.parts || []).map((part, i) => (
              <div key={i} className="p-4 rounded-2xl bg-[#0f0e17] border border-white/10 flex flex-col justify-between gap-2">
                <div className="text-sm font-bold">{part.q}</div>
                <button onClick={() => { sfx.reveal(); setOpenParts((o) => [...o, i]); }} className="py-2 rounded-xl bg-white/5 text-xs font-black text-[#2cb67d]">
                  {openParts.includes(i) ? part.a : 'كشف الكلمة'}
                </button>
              </div>
            ))}
          </div>
          <div className="text-center">
            <button onClick={() => { sfx.reveal(); setShowAnswer(true); }} className="px-5 py-2.5 rounded-xl bg-[#2cb67d] text-[#0f0e17] font-black text-sm">
              {showAnswer ? q.answer : 'كشف المثل كامل'}
            </button>
          </div>
        </div>
      )}

      {/* 7. Telepathy */}
      {game.id === 'telepathy' && (
        <div className="space-y-4 text-center">
          <div className="text-2xl font-black">{q.q}</div>
          <button onClick={() => { sfx.reveal(); setRevealSecret(true); }} className="px-5 py-2.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-sm">كشف الإجابات</button>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/30">
              <div className="text-xs text-[#00f5d4]">{t1}</div>
              <div className="text-xl font-black">{revealSecret ? (gs.ans1 || '—') : gs.ans1 ? 'جاهز ✓' : '...'}</div>
            </div>
            <div className="p-4 rounded-2xl bg-[#0f0e17] border border-[#ff2e63]/30">
              <div className="text-xs text-[#ff2e63]">{t2}</div>
              <div className="text-xl font-black">{revealSecret ? (gs.ans2 || '—') : gs.ans2 ? 'جاهز ✓' : '...'}</div>
            </div>
          </div>
        </div>
      )}

      {/* 8. Distribute */}
      {game.id === 'distribute' && (
        <div className="space-y-4 text-center">
          <div className="text-xl font-black">{q.q}</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(q.options || []).map((opt, i) => (
              <div key={i} className={`p-3 rounded-xl border text-xs font-bold ${showAnswer && i === q.correctIndex ? 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4]' : 'bg-[#0f0e17] border-white/10'}`}>
                {opt}
              </div>
            ))}
          </div>
          <button onClick={() => { sfx.reveal(); setShowAnswer(true); }} className="px-5 py-2.5 rounded-xl bg-[#00f5d4] text-[#0f0e17] font-black text-sm">كشف الإجابة</button>
        </div>
      )}

      {/* 9. Pharaoh */}
      {game.id === 'pharaoh' && (
        <div className="space-y-4 text-center">
          <div className="text-2xl font-black">{q.q}</div>
          <button onClick={() => { sfx.reveal(); setShowAnswer(true); }} className="px-5 py-2.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-sm">كشف الرقم</button>
          {showAnswer && <div className="text-4xl font-black text-[#00f5d4]">{q.answer}</div>}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[#0f0e17] border border-[#00f5d4]/30"><div className="text-xs text-[#00f5d4]">{t1}</div><div className="text-2xl font-black">{gs.guess1 ?? '...'}</div></div>
            <div className="p-4 rounded-2xl bg-[#0f0e17] border border-[#ff2e63]/30"><div className="text-xs text-[#ff2e63]">{t2}</div><div className="text-2xl font-black">{gs.guess2 ?? '...'}</div></div>
          </div>
        </div>
      )}

      {/* 10. Shakhlel */}
      {game.id === 'shakhlel' && (
        <div className="space-y-4 text-center">
          <div className="text-2xl font-black">{q.q}</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(q.options || []).map((o, i) => <div key={i} className="p-3 rounded-xl bg-[#0f0e17] border border-white/10 text-sm font-bold">{o}</div>)}
          </div>
        </div>
      )}

      {/* 11. Silent */}
      {game.id === 'silent' && (
        <div className="space-y-4 text-center">
          {!gs.mode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
              <button onClick={() => { setTime(45); updateRoom({ gameState: { ...gs, mode: 'normal' } }); }} className="p-5 rounded-2xl bg-[#10b981]/20 border border-[#10b981] font-black text-[#10b981]">عادي (+1)</button>
              <button onClick={() => { setTime(20); sfx.buzzer(); updateRoom({ gameState: { ...gs, mode: 'risk' } }); }} className="p-5 rounded-2xl bg-[#ff2e63]/20 border border-[#ff2e63] font-black text-[#ff2e63]">مخاطرة (+2)</button>
            </div>
          ) : (
            <>
              <div className="text-5xl font-black text-[#ffbe0b]">{time}s</div>
              <div className="py-8 rounded-3xl bg-[#0f0e17] border border-white/10 text-4xl font-black">{q.prompt}</div>
              <button onClick={() => setRunning(!running)} className="px-6 py-2.5 rounded-xl bg-[#7f5af0] font-black">{running ? 'إيقاف' : 'ابدأ'}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
