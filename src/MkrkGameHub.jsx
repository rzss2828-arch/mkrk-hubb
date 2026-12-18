import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Home, Smartphone, Monitor, RotateCcw, Plus, Minus, CheckCircle2,
  Database, Shuffle as PickIcon, X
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

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ---------- LocalStorage Keys ----------
const LS_KEYS = {
  room: 'mkrk_room',
  role: 'mkrk_role',
  name: 'mkrk_name',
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

function getNextQuestion(gameId, bank) {
  const list = bank[gameId] || [];
  if (!list.length) return null;

  let usedAll = {};
  try {
    usedAll = JSON.parse(localStorage.getItem(LS_KEYS.usedQuestions) || '{}');
  } catch {
    usedAll = {};
  }

  const usedIds = new Set(usedAll[gameId] || []);
  let available = list.filter((item) => !usedIds.has(item.id));

  if (available.length === 0) {
    usedIds.clear();
    available = [...list];
  }

  const picked = available[Math.floor(Math.random() * available.length)];
  usedIds.add(picked.id);
  usedAll[gameId] = Array.from(usedIds);
  localStorage.setItem(LS_KEYS.usedQuestions, JSON.stringify(usedAll));
  return picked;
}

// ---------- 11 Mini-Games + Design Tokens + Saudi Intro ----------
const GAMES = [
  {
    id: 'photo_challenge',
    title: 'تحدي الصور',
    sub: 'صورة كاملة • أسرع إجابة',
    badge: 'صور',
    color: '#ff2e63',
    icon: Zap,
    intro: 'شوفوا الصورة زين وخلّوا العيون تشتغل، أسرع فريق يطلّع الجواب الصح يكسب النقطة.',
  },
  {
    id: 'buzzer_blitz',
    title: 'سباق الجرس',
    sub: 'أسرع ضغطة • جرس مباشر',
    badge: 'سريع',
    color: '#ffbe0b',
    icon: Radio,
    intro: 'السؤال بينزل قدامكم، اللي يضغط الجرس أول يجاوب، لو غلط تروح الفرصة للفريق الثاني.',
  },
  {
    id: 'whoami',
    title: 'من أنا؟',
    sub: 'تلميحات متدرجة • ذكاء',
    badge: 'ذكاء',
    color: '#7f5af0',
    icon: Unlock,
    intro: 'بنعطيكم تلميحات وحدة وحدة، وحاولوا تعرفون الشخصية أو الشيء بأقل تلميحات ممكنة.',
  },
  {
    id: 'odd_one_out',
    title: 'الدخيل',
    sub: '4 خيارات • واحد مختلف',
    badge: 'تركيز',
    color: '#00f5d4',
    icon: Shield,
    intro: 'قدامكم أربع خيارات، ثلاثة منها تربطهم علاقة وواحد داش عرض، طلّعوه بسرعة.',
  },
  {
    id: 'emoji_decode',
    title: 'فكّ الإيموجي',
    sub: 'رموز • فيلم أو مثل',
    badge: 'تحدي',
    color: '#ff6b6b',
    icon: Award,
    intro: 'اجمعوا الإيموجيز في راسكم وطلّعوا اسم الفيلم أو المثل أو الكلمة المطلوبة.',
  },
  {
    id: 'true_false',
    title: 'صح ولا خطأ',
    sub: 'معلومة سريعة • حسم',
    badge: 'جرس',
    color: '#2cb67d',
    icon: CheckCircle2,
    intro: 'معلومة سريعة قدامكم، جاوبوا صح ولا خطأ قبل ما يخلّص الوقت، لا تفكّرون واجد.',
  },
  {
    id: 'order_it',
    title: 'رتّبها صح',
    sub: 'ترتيب زمني أو منطقي',
    badge: 'تكتيك',
    color: '#a855f7',
    icon: Sliders,
    intro: 'عندكم أشياء ملخبطة، رتّبوها بالترتيب الصح من الأول للأخير قبل الفريق الثاني.',
  },
  {
    id: 'fill_blank',
    title: 'كمّل الفراغ',
    sub: 'أمثال وجمل مشهورة',
    badge: 'شعبي',
    color: '#f59e0b',
    icon: Coins,
    intro: 'جملة أو مثل ناقص كلمة، كمّلوه بأسرع وقت عشان تاخذون النقطة.',
  },
  {
    id: 'audio_guess',
    title: 'خمّن الصوت',
    sub: 'تركيز سمعي • جرس',
    badge: 'سمعي',
    color: '#38bdf8',
    icon: Flame,
    intro: 'ركّزوا بآذانكم زين، أول فريق يعرف وش الصوت هذا يفوز بالجولة.',
  },
  {
    id: 'rapid_fire',
    title: 'قصف أسئلة',
    sub: 'أسئلة متتالية • سرعة',
    badge: 'حماس',
    color: '#ec4899',
    icon: Shuffle,
    intro: 'أسئلة ورا بعض بوقت قصير، اللي يجمّع أكبر عدد إجابات صح هو البطل.',
  },
  {
    id: 'final_round',
    title: 'الجولة الحاسمة',
    sub: 'نقاط مضاعفة • النهائي',
    badge: 'مخاطرة',
    color: '#10b981',
    icon: AlertTriangle,
    intro: 'هذي جولة النقاط المضاعفة، ركّزوا زين لأنها تقلب الطاولة وتحدد الفايز.',
  },
];

// ---------- Shared Theme Styles ----------
const THEME_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap');
  body, .font-sans { font-family: 'Cairo', sans-serif !important; }
  .neon-glow-purple { box-shadow: 0 0 28px rgba(127, 90, 240, 0.35); }
  .neon-glow-pink { box-shadow: 0 0 28px rgba(255, 46, 99, 0.35); }
  .neon-glow-cyan { box-shadow: 0 0 24px rgba(0, 245, 212, 0.28); }
  .grid-bg {
    background-image: linear-gradient(to right, rgba(127, 90, 240, 0.07) 1px, transparent 1px),
                      linear-gradient(to bottom, rgba(127, 90, 240, 0.07) 1px, transparent 1px);
    background-size: 36px 36px;
  }
`;

// ---------- Main Component ----------
export default function MkrkGameHub() {
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  // Persisted session state (teams start empty)
  const [roomCode, setRoomCode] = useState(() => localStorage.getItem(LS_KEYS.room) || '');
  const [role, setRole] = useState(() => localStorage.getItem(LS_KEYS.role) || null);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem(LS_KEYS.name) || '');
  const [teamAName, setTeamAName] = useState(() => localStorage.getItem(LS_KEYS.teamA) ?? '');
  const [teamBName, setTeamBName] = useState(() => localStorage.getItem(LS_KEYS.teamB) ?? '');
  const playerIdRef = useRef(getOrCreatePlayerId());

  // Questions Bank
  const [questionsBank, setQuestionsBank] = useState(() => {
    try {
      const saved = localStorage.getItem(LS_KEYS.customBank);
      return saved ? JSON.parse(saved) : DEFAULT_QUESTIONS;
    } catch {
      return DEFAULT_QUESTIONS;
    }
  });
  const [bankOpen, setBankOpen] = useState(false);
  const [bankText, setBankText] = useState('');
  const [revealAnswer, setRevealAnswer] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Join inputs
  const [joinCodeInput, setJoinCodeInput] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase();
  });
  const [joinNameInput, setJoinNameInput] = useState(() => localStorage.getItem(LS_KEYS.name) || '');

  // Live Firestore state
  const [roomData, setRoomData] = useState(null);
  const [players, setPlayers] = useState([]);
  const [syncError, setSyncError] = useState('');
  const [showIntro, setShowIntro] = useState(false);
  const [pickedPlayer, setPickedPlayer] = useState(null);

  useEffect(() => {
    if (roomCode) localStorage.setItem(LS_KEYS.room, roomCode);
    else localStorage.removeItem(LS_KEYS.room);

    if (role) localStorage.setItem(LS_KEYS.role, role);
    else localStorage.removeItem(LS_KEYS.role);

    if (playerName) localStorage.setItem(LS_KEYS.name, playerName);
    else localStorage.removeItem(LS_KEYS.name);

    localStorage.setItem(LS_KEYS.teamA, teamAName);
    localStorage.setItem(LS_KEYS.teamB, teamBName);
  }, [roomCode, role, playerName, teamAName, teamBName]);

  // 1) Anonymous Auth Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      try {
        if (!user) await signInAnonymously(auth);
        setAuthReady(true);
        setAuthError('');
      } catch (err) {
        setAuthError(`خطأ المصادقة: ${err.message}`);
      }
    });
    return () => unsub();
  }, []);

  // 2) Live Room & Players Listeners
  useEffect(() => {
    if (!authReady || !roomCode) return;

    const roomRef = doc(db, 'mkrk_rooms', roomCode);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (snap.exists()) {
          setRoomData(snap.data());
          setSyncError('');
        } else {
          setRoomData(null);
        }
      },
      (err) => setSyncError(`خطأ المزامنة: ${err.message}`)
    );

    const playersCol = collection(db, 'mkrk_rooms', roomCode, 'players');
    const unsubPlayers = onSnapshot(
      playersCol,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (b.score || 0) - (a.score || 0));
        setPlayers(list);
      },
      (err) => setSyncError(`خطأ قائمة اللاعبين: ${err.message}`)
    );

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [authReady, roomCode]);

  const activeGame = useMemo(
    () => GAMES.find((g) => g.id === roomData?.currentGameId) || null,
    [roomData?.currentGameId]
  );

  useEffect(() => {
    if (roomData?.currentGameId) {
      setShowIntro(true);
      setRevealAnswer(false);
    }
  }, [roomData?.currentGameId]);

  // Re-ensure player document exists after refresh
  useEffect(() => {
    if (!authReady || role !== 'player' || !roomCode || !playerName) return;
    const pRef = doc(db, 'mkrk_rooms', roomCode, 'players', playerIdRef.current);
    setDoc(
      pRef,
      { name: playerName, connected: true, lastSeen: serverTimestamp() },
      { merge: true }
    ).catch((err) => setSyncError(`تعذر تحديث حالة اللاعب: ${err.message}`));
  }, [authReady, role, roomCode, playerName]);

  // ---------- Actions ----------
  const handleCreateRoom = async () => {
    if (!authReady) return;
    const code = generateRoomCode();
    const tA = teamAName.trim();
    const tB = teamBName.trim();

    try {
      await setDoc(doc(db, 'mkrk_rooms', code), {
        code,
        status: 'lobby',
        currentGameId: null,
        currentQuestion: null,
        teamAName: tA,
        teamBName: tB,
        teamAScore: 0,
        teamBScore: 0,
        currentImageUrl: '',
        buzzedBy: null,
        createdAt: serverTimestamp(),
      });
      setRoomCode(code);
      setRole('host');
      setSyncError('');
    } catch (err) {
      setSyncError(`تعذر إنشاء الغرفة: ${err.message}`);
    }
  };

  const handleJoinRoom = async () => {
    if (!authReady) return;
    const code = joinCodeInput.trim().toUpperCase();
    const name = joinNameInput.trim();
    if (!code || !name) {
      setSyncError('أدخل رمز الغرفة واسمك.');
      return;
    }

    try {
      const pRef = doc(db, 'mkrk_rooms', code, 'players', playerIdRef.current);
      await setDoc(
        pRef,
        { name, score: 0, team: null, connected: true, joinedAt: serverTimestamp() },
        { merge: true }
      );
      setPlayerName(name);
      setRoomCode(code);
      setRole('player');
      setSyncError('');
    } catch (err) {
      setSyncError(`تعذر الانضمام: ${err.message}`);
    }
  };

  const handleLeaveRoom = () => {
    localStorage.removeItem(LS_KEYS.room);
    localStorage.removeItem(LS_KEYS.role);
    setRoomCode('');
    setRole(null);
    setRoomData(null);
    setPlayers([]);
    setPickedPlayer(null);
    setShowIntro(false);
  };

  const handleSelectGame = async (gameId) => {
    if (!roomCode) return;
    const firstQ = getNextQuestion(gameId, questionsBank);
    setRevealAnswer(false);
    await updateDoc(doc(db, 'mkrk_rooms', roomCode), {
      status: 'playing',
      currentGameId: gameId,
      currentQuestion: firstQ || null,
      currentImageUrl: firstQ?.imageUrl || '',
      buzzedBy: null,
    });
  };

  const handleDrawNextQuestion = async () => {
    if (!roomCode || !activeGame) return;
    const nextQ = getNextQuestion(activeGame.id, questionsBank);
    setRevealAnswer(false);
    await updateDoc(doc(db, 'mkrk_rooms', roomCode), {
      currentQuestion: nextQ || null,
      currentImageUrl: nextQ?.imageUrl || roomData?.currentImageUrl || '',
      buzzedBy: null,
    });
  };

  const handleUpdateScore = async (field, delta) => {
    if (!roomCode || !roomData) return;
    await updateDoc(doc(db, 'mkrk_rooms', roomCode), {
      [field]: Math.max(0, (roomData[field] || 0) + delta),
    });
  };

  const handleUpdateTeamNames = async () => {
    if (!roomCode) return;
    await updateDoc(doc(db, 'mkrk_rooms', roomCode), {
      teamAName: teamAName.trim(),
      teamBName: teamBName.trim(),
    });
  };

  const handleBuzz = async () => {
    if (!roomCode || !playerName) return;
    await updateDoc(doc(db, 'mkrk_rooms', roomCode), {
      buzzedBy: { id: playerIdRef.current, name: playerName, at: Date.now() },
    });
  };

  const handleClearBuzz = async () => {
    if (!roomCode) return;
    await updateDoc(doc(db, 'mkrk_rooms', roomCode), { buzzedBy: null });
  };

  const handleRandomPick = () => {
    if (!players.length) return;
    setPickedPlayer(players[Math.floor(Math.random() * players.length)]);
  };

  const handleRemovePlayer = async (id) => {
    if (!roomCode) return;
    await deleteDoc(doc(db, 'mkrk_rooms', roomCode, 'players', id));
  };

  const openBankEditor = () => {
    setBankText(JSON.stringify(questionsBank, null, 2));
    setBankOpen(true);
  };

  const saveBankEditor = () => {
    try {
      const parsed = JSON.parse(bankText);
      setQuestionsBank(parsed);
      localStorage.setItem(LS_KEYS.customBank, JSON.stringify(parsed));
      setBankOpen(false);
    } catch {
      alert('صيغة JSON فيها غلطة، تأكد من الفواصل والأقواس.');
    }
  };

  const resetBankDefault = () => {
    setQuestionsBank(DEFAULT_QUESTIONS);
    localStorage.removeItem(LS_KEYS.customBank);
    localStorage.removeItem(LS_KEYS.usedQuestions);
    setBankText(JSON.stringify(DEFAULT_QUESTIONS, null, 2));
  };

  const joinUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
  const qrImageUrl = roomCode
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&bgcolor=16161a&color=00f5d4&data=${encodeURIComponent(joinUrl)}`
    : '';
  const currentQ = roomData?.currentQuestion || null;

  const copyJoinLink = () => {
    if (!joinUrl) return;
    navigator.clipboard?.writeText(joinUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // ---------- Render: Landing ----------
  if (!roomCode || !role) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#0f0e17] text-white font-sans selection:bg-[#7f5af0] selection:text-white overflow-x-hidden"
      >
        <style>{THEME_STYLES}</style>
        <div className="min-h-screen grid-bg flex flex-col items-center justify-center p-4 sm:p-6 relative">
          {/* Hero Logo */}
          <div className="text-center mb-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#7f5af0]/20 border border-[#7f5af0]/40 text-[#00f5d4] text-sm font-bold mb-4">
              <Sparkles className="w-4 h-4" />
              {authReady ? 'متصل بالسيرفر وجاهز للعب' : 'جاري الاتصال بالسيرفر...'}
            </div>
            <h1 className="text-5xl sm:text-7xl font-black tracking-tight mb-3 bg-gradient-to-l from-[#00f5d4] via-[#7f5af0] to-[#ff2e63] bg-clip-text text-transparent">
              مكرك • MKRK
            </h1>
            <p className="text-white/70 text-base sm:text-lg leading-relaxed">
              منصة ألعاب التجمعات والتحديات الجماعية المباشرة — افتح شاشة الهوست، خل الشباب يمسحون الباركود بجوالاتهم، وابدأ الحماس مع 11 لعبة كاملة!
            </p>
          </div>

          {(authError || syncError) && (
            <div className="w-full max-w-4xl mb-6 p-3 rounded-2xl bg-[#ff2e63]/20 border border-[#ff2e63]/40 text-[#ff2e63] text-sm font-bold text-center">
              {authError || syncError}
            </div>
          )}

          {/* Two Main Entry Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">
            {/* HOST CARD */}
            <div className="bg-[#16161a]/90 backdrop-blur-xl border border-[#7f5af0]/40 rounded-3xl p-6 sm:p-8 neon-glow-purple flex flex-col justify-between">
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#7f5af0]/20 text-[#7f5af0] flex items-center justify-center mb-4">
                  <Monitor className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-black mb-2">إنشاء غرفة (شاشة الهوست)</h2>
                <p className="text-white/60 text-sm mb-6">
                  للشاشة الكبيرة أو الكمبيوتر. أنشئ غرفة مع باركود QR فوري وتحكم بكل الألعاب والنتائج.
                </p>

                <div className="grid grid-cols-2 gap-3 mb-6">
                  <div>
                    <label className="text-xs text-white/60 mb-1 block">اسم الفريق الأول</label>
                    <input
                      value={teamAName}
                      onChange={(e) => setTeamAName(e.target.value)}
                      placeholder="اسم الفريق الأول"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#00f5d4] outline-none text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-white/60 mb-1 block">اسم الفريق الثاني</label>
                    <input
                      value={teamBName}
                      onChange={(e) => setTeamBName(e.target.value)}
                      placeholder="اسم الفريق الثاني"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#ff2e63] outline-none text-sm font-bold"
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={handleCreateRoom}
                disabled={!authReady}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-[#7f5af0] to-[#ff2e63] font-black text-base hover:opacity-95 active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Play className="w-5 h-5 fill-current" />
                إنشاء غرفة أونلاين (باركود)
              </button>
            </div>

            {/* PLAYER CARD */}
            <div className="bg-[#16161a]/90 backdrop-blur-xl border border-[#00f5d4]/30 rounded-3xl p-6 sm:p-8 neon-glow-cyan flex flex-col justify-between">
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#00f5d4]/15 text-[#00f5d4] flex items-center justify-center mb-4">
                  <Smartphone className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-black mb-2">انضمام كلاعب (من الجوال)</h2>
                <p className="text-white/60 text-sm mb-6">
                  امسح الباركود الظاهر على شاشة الهوست أو أدخل رمز الغرفة لتستخدم جوالك في الإجابة والضغط على الجرس.
                </p>
                <div className="space-y-3 mb-6">
                  <input
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="رمز الغرفة (4 خانات)"
                    maxLength={6}
                    className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#00f5d4] outline-none text-center text-xl font-black tracking-widest uppercase"
                  />
                  <input
                    value={joinNameInput}
                    onChange={(e) => setJoinNameInput(e.target.value)}
                    placeholder="اكتب اسمك..."
                    className="w-full px-4 py-3 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#00f5d4] outline-none font-bold"
                  />
                </div>
              </div>

              <button
                onClick={handleJoinRoom}
                disabled={!authReady}
                className="w-full py-3.5 rounded-2xl bg-[#00f5d4] text-[#0f0e17] font-black text-base hover:opacity-90 active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <QrCode className="w-5 h-5" />
                دخول الغرفة الآن
              </button>
            </div>
          </div>

          <p className="mt-8 text-xs text-white/40 text-center">
            11 لعبة جماعية • مزامنة لحظية • حفظ تلقائي للجلسة • متوافق مع الجوال والكمبيوتر
          </p>
        </div>
      </div>
    );
  }

  // ---------- Render: Player Controller ----------
  if (role === 'player') {
    return (
      <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans p-4 flex flex-col">
        <style>{THEME_STYLES}</style>

        <header className="flex items-center justify-between mb-6">
          <button
            onClick={handleLeaveRoom}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-[#ff2e63]"
          >
            <Home className="w-4 h-4" />
            خروج
          </button>
          <div className="text-lg font-black text-[#00f5d4]">مكرك • الجوال</div>
          <div className="px-3 py-1.5 rounded-xl bg-[#16161a] border border-white/10 text-xs font-black tracking-widest text-[#ffbe0b]">
            {roomCode}
          </div>
        </header>

        <div className="max-w-md w-full mx-auto flex-1 flex flex-col gap-4">
          {/* Player Badge */}
          <div className="bg-[#16161a] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="font-black text-lg text-[#00f5d4]">{playerName}</div>
              <div className="text-xs text-white/50">متصل بغرفة {roomCode}</div>
            </div>
            <div className="text-center bg-[#0f0e17] px-3 py-1.5 rounded-xl border border-white/10">
              <div className="text-[10px] text-white/50">اللعبة الحالية</div>
              <div className="text-xs font-black text-[#ffbe0b]">
                {activeGame?.title || 'اللوبي'}
              </div>
            </div>
          </div>

          {syncError && (
            <div className="p-3 rounded-xl bg-[#ff2e63]/20 border border-[#ff2e63]/40 text-[#ff2e63] text-xs font-bold text-center">
              {syncError}
            </div>
          )}

          {activeGame && showIntro && (
            <div className="p-4 rounded-2xl bg-[#16161a] border border-[#ffbe0b]/40 space-y-2.5 text-right">
              <div className="font-black text-[#ffbe0b]">{activeGame.title}</div>
              <p className="text-sm leading-relaxed text-white/90">{activeGame.intro}</p>
              <button
                onClick={() => setShowIntro(false)}
                className="px-4 py-1.5 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-xs"
              >
                ابدأ اللعب
              </button>
            </div>
          )}

          {roomData?.currentGameId === 'photo_challenge' && roomData?.currentImageUrl && (
            <div className="w-full max-h-[65vh] flex items-center justify-center bg-[#16161a] border border-white/10 rounded-2xl overflow-hidden p-2">
              <img
                src={roomData.currentImageUrl}
                alt="تحدي الصور"
                className="max-w-full max-h-[60vh] w-auto h-auto object-contain rounded-xl"
              />
            </div>
          )}

          {/* Main Buzzer Area */}
          <div className="flex-1 bg-[#16161a] border border-white/10 rounded-3xl p-5 flex flex-col justify-center items-center text-center gap-4">
            {roomData?.buzzedBy?.id === playerIdRef.current ? (
              <div className="w-full aspect-square max-w-[240px] mx-auto rounded-full bg-[#ffbe0b] text-[#0f0e17] font-black text-2xl flex flex-col items-center justify-center gap-2 border-8 border-[#ffbe0b]/40 shadow-[0_0_50px_rgba(255,190,11,0.45)]">
                <Radio className="w-12 h-12" />
                أنت الأول!
              </div>
            ) : (
              <button
                onClick={handleBuzz}
                disabled={Boolean(roomData?.buzzedBy)}
                className={`w-full aspect-square max-w-[240px] mx-auto rounded-full font-black text-3xl flex flex-col items-center justify-center gap-2 transition active:scale-95 border-8 ${
                  roomData?.buzzedBy
                    ? 'bg-white/10 border-white/20 text-white/40 cursor-not-allowed'
                    : 'bg-gradient-to-b from-[#00f5d4] to-[#00a896] border-[#00f5d4]/40 text-[#0f0e17] shadow-[0_0_50px_rgba(0,245,212,0.5)]'
                }`}
              >
                <Radio className="w-12 h-12" />
                {roomData?.buzzedBy ? 'مغلق!' : 'اضغط!'}
              </button>
            )}
            {roomData?.buzzedBy && (
              <div className="p-3 rounded-xl bg-[#ffbe0b]/20 border border-[#ffbe0b]/40 text-[#ffbe0b] text-sm font-bold w-full">
                أسرع ضغطة: {roomData.buzzedBy.name}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------- Render: Host Screen ----------
  return (
    <div dir="rtl" className="min-h-screen bg-[#0f0e17] text-white font-sans flex flex-col">
      <style>{THEME_STYLES}</style>

      {/* Top Scoreboard Bar */}
      <header className="sticky top-0 z-40 bg-[#16161a]/95 backdrop-blur-md border-b border-white/10 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Left: Home & Room Code */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleLeaveRoom}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition text-[#ff2e63]"
              title="إنهاء / خروج"
            >
              <Home className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0f0e17] border border-white/10">
              <span className="text-[11px] text-white/50">رمز الغرفة</span>
              <span className="font-black text-[#00f5d4] tracking-widest">{roomCode}</span>
            </div>
          </div>

          {/* Center: Live Scoreboard */}
          <div className="flex items-center gap-3 sm:gap-5 mx-auto">
            {/* Team A */}
            <div className="flex items-center gap-2 bg-[#00f5d4]/10 border border-[#00f5d4]/30 px-3 py-1.5 rounded-2xl">
              <button onClick={() => handleUpdateScore('teamAScore', -1)} className="p-1 rounded-lg hover:bg-white/10 text-white/60">
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="text-center min-w-[76px]">
                <input
                  value={teamAName}
                  onChange={(e) => setTeamAName(e.target.value)}
                  onBlur={handleUpdateTeamNames}
                  placeholder="الفريق الأول"
                  className="bg-transparent text-center text-[10px] font-bold text-[#00f5d4] outline-none w-[85px]"
                />
                <div className="text-xl font-black leading-none">{roomData?.teamAScore || 0}</div>
              </div>
              <button onClick={() => handleUpdateScore('teamAScore', 1)} className="p-1 rounded-lg bg-[#00f5d4]/20 hover:bg-[#00f5d4]/30 text-[#00f5d4]">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="text-white/30 font-black text-sm">VS</span>

            {/* Team B */}
            <div className="flex items-center gap-2 bg-[#ff2e63]/10 border border-[#ff2e63]/30 px-3 py-1.5 rounded-2xl">
              <button onClick={() => handleUpdateScore('teamBScore', -1)} className="p-1 rounded-lg hover:bg-white/10 text-white/60">
                <Minus className="w-3.5 h-3.5" />
              </button>
              <div className="text-center min-w-[76px]">
                <input
                  value={teamBName}
                  onChange={(e) => setTeamBName(e.target.value)}
                  onBlur={handleUpdateTeamNames}
                  placeholder="الفريق الثاني"
                  className="bg-transparent text-center text-[10px] font-bold text-[#ff2e63] outline-none w-[85px]"
                />
                <div className="text-xl font-black leading-none">{roomData?.teamBScore || 0}</div>
              </div>
              <button onClick={() => handleUpdateScore('teamBScore', 1)} className="p-1 rounded-lg bg-[#ff2e63]/20 hover:bg-[#ff2e63]/30 text-[#ff2e63]">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={openBankEditor}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[#ffbe0b]/30 text-[#ffbe0b] text-xs font-bold flex items-center gap-1.5"
            >
              <Database className="w-4 h-4" />
              بنك الأسئلة
            </button>
            <button
              onClick={handleRandomPick}
              className="px-3 py-2 rounded-xl bg-[#7f5af0]/20 hover:bg-[#7f5af0]/30 border border-[#7f5af0]/40 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <PickIcon className="w-4 h-4" />
              اختيار عشوائي
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {(authError || syncError) && (
          <div className="p-3 rounded-2xl bg-[#ff2e63]/20 border border-[#ff2e63]/40 text-[#ff2e63] text-sm font-bold text-center">
            {authError || syncError}
          </div>
        )}

        {/* Buzzer / Random Pick Banners */}
        <div className="flex flex-wrap gap-3">
          {pickedPlayer && (
            <div className="p-3 rounded-2xl bg-[#7f5af0]/20 border border-[#7f5af0]/40 text-sm font-bold">
              تم اختيار: <span className="text-[#00f5d4] font-black">{pickedPlayer.name}</span>
            </div>
          )}
          {roomData?.buzzedBy && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-l from-[#ffbe0b] to-[#ff6b6b] text-[#0f0e17] font-black flex items-center gap-3 text-sm shadow-xl">
              <Radio className="w-5 h-5" />
              <span>أسرع ضغطة: {roomData.buzzedBy.name}</span>
              <button
                onClick={handleClearBuzz}
                className="px-2.5 py-1 rounded-lg bg-[#0f0e17] text-[#ffbe0b] font-black text-xs flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                تصفير
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar: QR Code & Player Lobby */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#16161a] border border-white/10 rounded-3xl p-5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00f5d4] mb-2">
                <QrCode className="w-4 h-4" />
                امسح الباركود للانضمام من جوالك
              </div>
              <div className="bg-[#0f0e17] p-3 rounded-2xl inline-block border border-[#00f5d4]/30 mb-3">
                {qrImageUrl ? (
                  <img src={qrImageUrl} alt="QR Code" className="w-44 h-44 rounded-xl" />
                ) : (
                  <div className="w-44 h-44 flex items-center justify-center text-white/30 text-xs">جاري التحميل...</div>
                )}
              </div>
              <div className="text-3xl font-black tracking-[0.25em] text-[#ffbe0b] mb-3">{roomCode}</div>
              <button
                onClick={copyJoinLink}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center justify-center gap-2 transition"
              >
                {copiedLink ? <Check className="w-4 h-4 text-[#00f5d4]" /> : <Copy className="w-4 h-4" />}
                {copiedLink ? 'تم نسخ الرابط!' : 'نسخ رابط الانضمام المباشر'}
              </button>
            </div>

            {/* Joined Players Lobby */}
            <div className="bg-[#16161a] border border-white/10 rounded-3xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-black text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#7f5af0]" />
                  اللاعبين المتصلين ({players.length})
                </h3>
              </div>
              {players.length === 0 ? (
                <p className="text-xs text-white/40 text-center py-4">في انتظار دخول الشباب عبر الباركود...</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {players.map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0f0e17] border border-white/5 text-xs">
                      <span className="font-bold">{p.name}</span>
                      <button
                        onClick={() => handleRemovePlayer(p.id)}
                        className="text-[#ff2e63] hover:opacity-80 font-black"
                        title="إزالة"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Area: Active Game + 11 Games Grid */}
          <div className="lg:col-span-8 space-y-6">
            {activeGame && (
              <div className="bg-[#16161a] border border-white/10 rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center"
                      style={{ backgroundColor: `${activeGame.color}22`, color: activeGame.color }}
                    >
                      <activeGame.icon className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-black">{activeGame.title}</h2>
                      <p className="text-xs text-white/50">{activeGame.sub}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowIntro((v) => !v)}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold"
                    >
                      {showIntro ? 'إخفاء الشرح' : 'عرض الشرح'}
                    </button>
                    <button
                      onClick={handleDrawNextQuestion}
                      className="px-4 py-2 rounded-xl bg-[#00f5d4] text-[#0f0e17] text-xs font-black"
                    >
                      سؤال جديد
                    </button>
                  </div>
                </div>

                {showIntro && (
                  <div className="rounded-2xl bg-[#0f0e17] border border-[#ffbe0b]/40 p-4 space-y-3">
                    <p className="text-base leading-relaxed text-white/90">{activeGame.intro}</p>
                    <button
                      onClick={() => setShowIntro(false)}
                      className="px-5 py-2 rounded-xl bg-[#ffbe0b] text-[#0f0e17] font-black text-xs"
                    >
                      ابدأ اللعب
                    </button>
                  </div>
                )}

                {currentQ && (
                  <div className="rounded-2xl bg-[#0f0e17] border border-white/10 p-5 space-y-3">
                    {currentQ.q && <div className="text-2xl font-black text-white">{currentQ.q}</div>}
                    {Array.isArray(currentQ.hints) && (
                      <ul className="list-disc pr-5 text-sm text-white/85 space-y-1.5">
                        {currentQ.hints.map((h, i) => <li key={i}>{h}</li>)}
                      </ul>
                    )}
                    {Array.isArray(currentQ.options) && (
                      <div className="grid grid-cols-2 gap-2.5">
                        {currentQ.options.map((opt, i) => (
                          <div key={i} className="px-3 py-2.5 rounded-xl bg-[#16161a] border border-white/10 text-sm font-bold text-center">
                            {opt}
                          </div>
                        ))}
                      </div>
                    )}
                    {Array.isArray(currentQ.items) && (
                      <div className="flex flex-wrap gap-2">
                        {currentQ.items.map((it, i) => (
                          <span key={i} className="px-3 py-1.5 rounded-xl bg-[#16161a] border border-white/10 text-sm font-bold">
                            {it}
                          </span>
                        ))}
                      </div>
                    )}
                    {currentQ.a && (
                      <div className="pt-2">
                        {revealAnswer ? (
                          <div className="p-3 rounded-xl bg-[#00f5d4]/15 border border-[#00f5d4]/40 text-[#00f5d4] font-black text-lg text-center">
                            الجواب: {currentQ.a}
                          </div>
                        ) : (
                          <button
                            onClick={() => setRevealAnswer(true)}
                            className="px-4 py-2 rounded-xl bg-[#7f5af0] hover:opacity-90 text-xs font-black"
                          >
                            كشف الجواب
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {activeGame.id === 'photo_challenge' && (
                  <div className="space-y-3">
                    <input
                      type="url"
                      placeholder="الصق رابط الصورة لعرضها للجميع"
                      defaultValue={roomData?.currentImageUrl || ''}
                      onBlur={(e) =>
                        updateDoc(doc(db, 'mkrk_rooms', roomCode), { currentImageUrl: e.target.value.trim() })
                      }
                      className="w-full px-4 py-2.5 rounded-xl bg-[#0f0e17] border border-white/10 focus:border-[#00f5d4] outline-none text-sm"
                    />
                    {roomData?.currentImageUrl && (
                      <div className="w-full max-h-[65vh] flex items-center justify-center bg-[#0f0e17] border border-white/10 rounded-2xl overflow-hidden p-2">
                        <img
                          src={roomData.currentImageUrl}
                          alt="تحدي الصور"
                          className="max-w-full max-h-[60vh] w-auto h-auto object-contain rounded-xl"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Hub Grid: All 11 Mini-Games */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-2xl font-black">اختر اللعبة من قائمة مكرك</h2>
                  <p className="text-xs text-white/50">11 تحدي كامل جاهز للعب مع المزامنة الفورية</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {GAMES.map((g) => {
                  const Icon = g.icon;
                  const isActive = roomData?.currentGameId === g.id;
                  return (
                    <button
                      key={g.id}
                      onClick={() => handleSelectGame(g.id)}
                      className={`group text-right border rounded-2xl p-4 transition relative overflow-hidden ${
                        isActive
                          ? 'bg-[#1e1e26] border-[#00f5d4] neon-glow-cyan'
                          : 'bg-[#16161a] hover:bg-[#1e1e26] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div
                        className="absolute top-0 left-0 w-1.5 h-full opacity-80"
                        style={{ backgroundColor: g.color }}
                      />
                      <div className="flex items-start justify-between mb-3">
                        <div
                          className="w-11 h-11 rounded-xl flex items-center justify-center"
                          style={{ backgroundColor: `${g.color}22`, color: g.color }}
                        >
                          <Icon className="w-6 h-6" />
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white/5 text-[10px] font-bold text-white/70">
                          {g.badge}
                        </span>
                      </div>
                      <h3 className="font-black text-base mb-1 group-hover:text-[#00f5d4] transition">{g.title}</h3>
                      <p className="text-xs text-white/50">{g.sub}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Questions Bank Modal */}
      {bankOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-3xl bg-[#16161a] border border-[#7f5af0]/40 p-5 space-y-4 neon-glow-purple">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[#00f5d4]">تعديل بنك الأسئلة (JSON)</h3>
              <button onClick={() => setBankOpen(false)} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              value={bankText}
              onChange={(e) => setBankText(e.target.value)}
              rows={16}
              dir="ltr"
              className="w-full p-3 rounded-2xl bg-[#0f0e17] border border-white/10 font-mono text-xs text-white/90 outline-none focus:border-[#00f5d4]"
            />
            <div className="flex flex-wrap justify-between gap-2">
              <button
                onClick={resetBankDefault}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold"
              >
                استعادة الافتراضي وتصفير المستخدم
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => setBankOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  onClick={saveBankEditor}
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
