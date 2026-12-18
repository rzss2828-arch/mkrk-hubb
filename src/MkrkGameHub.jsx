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

// ---------- 11 Mini-Games + Saudi Intro Text ----------
const GAMES = [
  {
    id: 'photo_challenge',
    title: 'تحدي الصور',
    intro: 'شوفوا الصورة زين وخلّوا العيون تشتغل، أسرع فريق يطلّع الجواب الصح يكسب النقطة.',
  },
  {
    id: 'buzzer_blitz',
    title: 'سباق الجرس',
    intro: 'السؤال بينزل قدامكم، اللي يضغط الجرس أول يجاوب، لو غلط تروح الفرصة للفريق الثاني.',
  },
  {
    id: 'whoami',
    title: 'من أنا؟',
    intro: 'بنعطيكم تلميحات وحدة وحدة، وحاولوا تعرفون الشخصية أو الشيء بأقل تلميحات ممكنة.',
  },
  {
    id: 'odd_one_out',
    title: 'الدخيل',
    intro: 'قدامكم أربع خيارات، ثلاثة منها تربطهم علاقة وواحد داش عرض، طلّعوه بسرعة.',
  },
  {
    id: 'emoji_decode',
    title: 'فكّ الإيموجي',
    intro: 'اجمعوا الإيموجيز في راسكم وطلّعوا اسم الفيلم أو المثل أو الكلمة المطلوبة.',
  },
  {
    id: 'true_false',
    title: 'صح ولا خطأ',
    intro: 'معلومة سريعة قدامكم، جاوبوا صح ولا خطأ قبل ما يخلّص الوقت، لا تفكّرون واجد.',
  },
  {
    id: 'order_it',
    title: 'رتّبها صح',
    intro: 'عندكم أشياء ملخبطة، رتّبوها بالترتيب الصح من الأول للأخير قبل الفريق الثاني.',
  },
  {
    id: 'fill_blank',
    title: 'كمّل الفراغ',
    intro: 'جملة أو مثل ناقص كلمة، كمّلوه بأسرع وقت عشان تاخذون النقطة.',
  },
  {
    id: 'audio_guess',
    title: 'خمّن الصوت',
    intro: 'ركّزوا بآذانكم زين، أول فريق يعرف وش الصوت هذا يفوز بالجولة.',
  },
  {
    id: 'rapid_fire',
    title: 'قصف أسئلة',
    intro: 'أسئلة ورا بعض بوقت قصير، اللي يجمّع أكبر عدد إجابات صح هو البطل.',
  },
  {
    id: 'final_round',
    title: 'الجولة الحاسمة',
    intro: 'هذي جولة النقاط المضاعفة، ركّزوا زين لأنها تقلب الطاولة وتحدد الفايز.',
  },
];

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
  const currentQ = roomData?.currentQuestion || null;

  // ---------- Render: Landing ----------
  if (!roomCode || !role) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-slate-950 text-white p-4 flex items-center justify-center relative overflow-hidden"
      >
        <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-amber-500/10 blur-3xl" />
        <div className="w-full max-w-md space-y-6 relative z-10">
          <div className="text-center space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold">
              جلسة تفاعلية مباشرة
            </span>
            <h1 className="text-4xl font-black text-amber-400 tracking-tight">مكرك • MKRK</h1>
            <p className="text-sm text-slate-400">
              {authReady ? 'متصل بالسيرفر وجاهز للعب' : 'جاري الاتصال بالسيرفر...'}
            </p>
          </div>

          {(authError || syncError) && (
            <div className="p-3 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-200 text-sm">
              {authError || syncError}
            </div>
          )}

          {/* Host Box */}
          <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl space-y-4">
            <h2 className="font-black text-lg text-white">إنشاء غرفة جديدة (الهوست)</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">الفريق الأول</label>
                <input
                  value={teamAName}
                  onChange={(e) => setTeamAName(e.target.value)}
                  placeholder="اسم الفريق الأول"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-amber-400 outline-none text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">الفريق الثاني</label>
                <input
                  value={teamBName}
                  onChange={(e) => setTeamBName(e.target.value)}
                  placeholder="اسم الفريق الثاني"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-amber-400 outline-none text-sm"
                />
              </div>
            </div>
            <button
              onClick={handleCreateRoom}
              disabled={!authReady}
              className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black transition disabled:opacity-50"
            >
              إنشاء غرفة
            </button>
          </div>

          {/* Player Join Box */}
          <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl space-y-4">
            <h2 className="font-black text-lg text-white">الدخول كلاعب</h2>
            <input
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder="رمز الغرفة"
              maxLength={6}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-amber-400 outline-none text-center tracking-widest font-black"
            />
            <input
              value={joinNameInput}
              onChange={(e) => setJoinNameInput(e.target.value)}
              placeholder="اسمك"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-amber-400 outline-none text-sm"
            />
            <button
              onClick={handleJoinRoom}
              disabled={!authReady}
              className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-amber-400/30 text-amber-300 font-black transition disabled:opacity-50"
            >
              دخول الغرفة
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Render: Player Controller ----------
  if (role === 'player') {
    return (
      <div dir="rtl" className="min-h-screen bg-slate-950 text-white p-4 flex flex-col justify-between">
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800">
            <div>
              <div className="text-xs text-slate-400">الغرفة: <span className="font-mono text-white">{roomCode}</span></div>
              <div className="font-black text-amber-400">{playerName}</div>
            </div>
            <button
              onClick={handleLeaveRoom}
              className="px-3 py-1.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-bold"
            >
              خروج
            </button>
          </div>

          {syncError && (
            <div className="p-3 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-200 text-sm">
              {syncError}
            </div>
          )}

          {activeGame && showIntro && (
            <div className="p-4 rounded-2xl bg-slate-900 border border-amber-400/40 space-y-2.5">
              <div className="font-black text-amber-400">{activeGame.title}</div>
              <p className="text-sm leading-relaxed text-slate-100">{activeGame.intro}</p>
              <button
                onClick={() => setShowIntro(false)}
                className="px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black text-sm"
              >
                ابدأ اللعب
              </button>
            </div>
          )}

          {roomData?.currentGameId === 'photo_challenge' && roomData?.currentImageUrl && (
            <div className="w-full max-h-[65vh] flex items-center justify-center bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden p-2">
              <img
                src={roomData.currentImageUrl}
                alt="تحدي الصور"
                className="max-w-full max-h-[60vh] w-auto h-auto object-contain rounded-xl"
              />
            </div>
          )}
        </div>

        <div className="py-6">
          {roomData?.buzzedBy?.id === playerIdRef.current ? (
            <div className="w-full py-10 rounded-3xl bg-amber-500 text-slate-950 text-center font-black text-2xl shadow-lg">
              أنت أول من ضغط الجرس!
            </div>
          ) : (
            <button
              onClick={handleBuzz}
              disabled={Boolean(roomData?.buzzedBy)}
              className="w-full py-12 rounded-3xl bg-amber-500 hover:bg-amber-400 active:scale-95 transition text-slate-950 font-black text-3xl disabled:opacity-35 shadow-xl"
            >
              {roomData?.buzzedBy ? `سبقك: ${roomData.buzzedBy.name}` : 'اضغط الجرس'}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------- Render: Host Screen ----------
  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-white p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/90 p-4 rounded-3xl border border-slate-800">
        <div>
          <h1 className="text-2xl font-black text-amber-400">مكرك • لوحة الهوست</h1>
          <div className="text-sm text-slate-400">
            الرمز: <span className="font-mono font-black text-white text-lg">{roomCode}</span> • اللاعبون: {players.length}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigator.clipboard?.writeText(joinUrl)}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold"
          >
            نسخ الرابط
          </button>
          <button
            onClick={openBankEditor}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/30 text-amber-300 text-sm font-bold"
          >
            بنك الأسئلة
          </button>
          <button
            onClick={handleRandomPick}
            className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-sm font-bold"
          >
            اختيار عشوائي
          </button>
          <button
            onClick={handleLeaveRoom}
            className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm font-bold"
          >
            إنهاء / خروج
          </button>
        </div>
      </div>

      {(authError || syncError) && (
        <div className="p-3 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-200 text-sm">
          {authError || syncError}
        </div>
      )}

      {/* Teams Scoreboard */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <input
              value={teamAName}
              onChange={(e) => setTeamAName(e.target.value)}
              onBlur={handleUpdateTeamNames}
              placeholder="اسم الفريق الأول"
              className="bg-transparent font-black text-xl text-amber-400 outline-none border-b border-transparent focus:border-amber-400 w-full"
            />
            <span className="text-3xl font-black">{roomData?.teamAScore || 0}</span>
          </div>
          <div className="flex gap-2">
            <button onClick={() => handleUpdateScore('teamAScore', 1)} className="px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black">+1</button>
            <button onClick={() => handleUpdateScore('teamAScore', -1)} className="px-4 py-1.5 rounded-xl bg-slate-800 font-bold">-1</button>
          </div>
        </div>

        <div className="p-4 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <input
              value={teamBName}
              onChange={(e) => setTeamBName(e.target.value)}
              onBlur={handleUpdateTeamNames}
              placeholder="اسم الفريق الثاني"
              className="bg-transparent font-black text-xl text-amber-200 outline-none border-b border-transparent focus:border-amber-400 w-full"
            />
            <span className="text-3xl font-black">{roomData?.teamBScore || 0}</span>
          </div>
          <div className="flex gap-2">
            <button onClick={() => handleUpdateScore('teamBScore', 1)} className="px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black">+1</button>
            <button onClick={() => handleUpdateScore('teamBScore', -1)} className="px-4 py-1.5 rounded-xl bg-slate-800 font-bold">-1</button>
          </div>
        </div>
      </div>

      {/* Random Pick & Buzz */}
      <div className="flex flex-wrap gap-3">
        {pickedPlayer && (
          <div className="p-3 rounded-2xl bg-slate-900 border border-amber-400/40 text-sm">
            تم اختيار: <span className="font-black text-amber-400">{pickedPlayer.name}</span>
          </div>
        )}
        {roomData?.buzzedBy && (
          <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center gap-3 text-sm">
            <span>الجرس مع: <strong className="text-amber-300">{roomData.buzzedBy.name}</strong></span>
            <button onClick={handleClearBuzz} className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-black text-xs">
              تصفير الجرس
            </button>
          </div>
        )}
      </div>

      {/* Active Game Stage */}
      {activeGame && (
        <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-black text-amber-400">{activeGame.title}</h2>
            <div className="flex gap-2">
              <button
                onClick={() => setShowIntro((v) => !v)}
                className="text-xs px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold"
              >
                {showIntro ? 'إخفاء الشرح' : 'عرض الشرح'}
              </button>
              <button
                onClick={handleDrawNextQuestion}
                className="text-xs px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black"
              >
                سؤال جديد
              </button>
            </div>
          </div>

          {showIntro && (
            <div className="rounded-2xl bg-slate-950/80 border border-amber-400/30 p-4 space-y-3">
              <p className="text-base leading-relaxed text-slate-100">{activeGame.intro}</p>
              <button
                onClick={() => setShowIntro(false)}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-black text-sm"
              >
                ابدأ اللعب
              </button>
            </div>
          )}

          {currentQ && (
            <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 space-y-3">
              {currentQ.q && <div className="text-xl font-black text-white">{currentQ.q}</div>}
              {Array.isArray(currentQ.hints) && (
                <ul className="list-disc pr-5 text-sm text-slate-200 space-y-1">
                  {currentQ.hints.map((h, i) => <li key={i}>{h}</li>)}
                </ul>
              )}
              {Array.isArray(currentQ.options) && (
                <div className="grid grid-cols-2 gap-2">
                  {currentQ.options.map((opt, i) => (
                    <div key={i} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm font-bold">
                      {opt}
                    </div>
                  ))}
                </div>
              )}
              {Array.isArray(currentQ.items) && (
                <div className="flex flex-wrap gap-2">
                  {currentQ.items.map((it, i) => (
                    <span key={i} className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-sm font-bold">
                      {it}
                    </span>
                  ))}
                </div>
              )}
              {currentQ.a && (
                <div className="pt-1">
                  {revealAnswer ? (
                    <div className="text-amber-400 font-black">الجواب: {currentQ.a}</div>
                  ) : (
                    <button
                      onClick={() => setRevealAnswer(true)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300"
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
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
              />
              {roomData?.currentImageUrl && (
                <div className="w-full max-h-[65vh] flex items-center justify-center bg-slate-950/80 border border-slate-800 rounded-2xl overflow-hidden p-2">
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

      {/* Games Grid */}
      <div className="space-y-3">
        <h3 className="font-black text-slate-300">الألعاب (11)</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {GAMES.map((g) => (
            <button
              key={g.id}
              onClick={() => handleSelectGame(g.id)}
              className={`p-3.5 rounded-2xl border text-right transition ${
                roomData?.currentGameId === g.id
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-black'
                  : 'bg-slate-900/90 border-slate-800 hover:border-amber-400/40'
              }`}
            >
              {g.title}
            </button>
          ))}
        </div>
      </div>

      {/* Connected Players */}
      <div className="p-4 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-3">
        <h3 className="font-black">اللاعبون المتصلون ({players.length})</h3>
        {players.length === 0 ? (
          <p className="text-sm text-slate-400">بانتظار دخول اللاعبين...</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {players.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
              >
                <span>{p.name}</span>
                <button
                  onClick={() => handleRemovePlayer(p.id)}
                  className="text-red-400 hover:text-red-300 text-xs font-bold"
                  title="إزالة"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Questions Bank Modal */}
      {bankOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-amber-400">تعديل بنك الأسئلة (JSON)</h3>
              <button onClick={() => setBankOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <textarea
              value={bankText}
              onChange={(e) => setBankText(e.target.value)}
              rows={16}
              dir="ltr"
              className="w-full p-3 rounded-2xl bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100 outline-none"
            />
            <div className="flex flex-wrap justify-between gap-2">
              <button
                onClick={resetBankDefault}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold"
              >
                استعادة الافتراضي وتصفير المستخدم
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => setBankOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-sm font-bold"
                >
                  إلغاء
                </button>
                <button
                  onClick={saveBankEditor}
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-black"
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
