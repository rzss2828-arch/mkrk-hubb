import React, { useEffect, useMemo, useRef, useState } from "react";
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  arrayUnion,
  serverTimestamp,
} from "firebase/firestore";
import { QRCodeCanvas } from "qrcode.react";
import {
  Tv,
  Smartphone,
  Volume2,
  VolumeX,
  Play,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  Users,
  Trophy,
  Lock,
  Unlock,
  Send,
  Snowflake,
  SkipForward,
  Maximize2,
  X,
} from "lucide-react";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const hasFirebaseConfig = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

const app = hasFirebaseConfig
  ? getApps().length
    ? getApp()
    : initializeApp(firebaseConfig)
  : null;
const db = app ? getFirestore(app) : null;

const GAMES = [
  { id: "qr_40", title: "1. القرعة (40 ثانية)", desc: "عدّ أسرع إجابات مع خيار باس وتجميد قصير" },
  { id: "scratch_lose", title: "2. اقشط واخسر", desc: "تلميحات متدرجة وكل تلميح يقلل النقاط" },
  { id: "set_up_mate", title: "3. ورّط خويك", desc: "مزايدة على عدد العناصر أو التحديات" },
  { id: "code_word", title: "4. الشفره", desc: "قادة الفرق يعطون كلمة سرية والبقية يخمنون" },
  { id: "oscari", title: "5. الأوسكاري", desc: "تمثيل أو وصف سريع خلال 60 ثانية" },
  { id: "hidden_vibe", title: "6. الجو المستخبي", desc: "اكتشف الحالة أو الشعور المخفي" },
  { id: "telepathy", title: "7. التخاطر", desc: "تطابق الإجابات بين اللاعبين" },
  { id: "dibyan", title: "8. وزّع يا ذيبان", desc: "توزيع نقاط ومخاطر بين الفريق" },
  { id: "awn_pharaoh", title: "9. عون أو فرعون", desc: "قرار جريء: مساعدة أو انشقاق" },
  { id: "shukhl", title: "10. شغل", desc: "سرعة بديهة وإجابات مباشرة" },
  { id: "no_talk", title: "11. بدون كلام (المخاطرة)", desc: "إيماءات فقط بدون أي صوت" },
];

const QUESTIONS = {
  qr_40: [
    "أشياء تلقاها في شنطة سفر واحد رايح جدة",
    "أكلات شعبية سعودية تبدأ بحرف الكاف أو الميم",
    "أعذار مشهورة للتأخير على الدوام",
    "أشياء لو شفتها في الثلاجة تعرف إن البيت فاضي",
  ],
  scratch_lose: [
    { hint1: "مدينة ساحلية", hint2: "تشتهر بالواجهة البحرية والكورنيش", hint3: "بوابة الحرمين", answer: "جدة" },
    { hint1: "أداة مطبخ", hint2: "تستخدم للتقليب السريع", hint3: "غالباً خشب أو سيليكون", answer: "ملعقة" },
  ],
  code_word: ["صحراء 3", "بحر 2", "ليل 4", "سفر 2"],
  oscari: ["إطفاء حريق بدون ماء", "محاولة فتح باب مقفل بمفتاح غلط", "أكل شوربة ساخنة جداً"],
  hidden_vibe: ["متوتر قبل اختبار", "فرحان فجأة", "نعسان في اجتماع"],
  telepathy: ["أفضل لون للسيارة", "أكثر وجبة تطلبها آخر الليل", "أشهر فيلم عربي"],
  dibyan: ["وزّع 100 نقطة على 3 لاعبين بدون تساوي", "خصم 50 نقطة من أعلى لاعب"],
  awn_pharaoh: ["تساعد خويك وتقاسم النقاط أم تنفرد بالغنيمة؟", "تكشف السر أم تغطي عليه؟"],
  shukhl: ["اذكر 3 رياضات بكرة", "اذكر 3 عواصم عربية"],
  no_talk: ["ركوب دراجة نارية", "صيد سمك", "تنس طاولة"],
};

function useSoundEffects(enabled) {
  const ctxRef = useRef(null);

  const playTone = (freq = 520, duration = 0.14, type = "triangle") => {
    if (!enabled || typeof window === "undefined") return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!ctxRef.current) ctxRef.current = new AudioCtx();
      const ctx = ctxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // تجاهل أخطاء الصوت في المتصفحات المقيدة
    }
  };

  return {
    click: () => playTone(600, 0.08, "sine"),
    point: () => playTone(880, 0.18, "triangle"),
    freeze: () => playTone(240, 0.35, "sawtooth"),
    buzz: () => playTone(160, 0.28, "square"),
  };
}

function makeRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

const FALLBACK_CSS = `
  .mkrk-shell { min-height: 100vh; background: #090b10; color: #f8fafc; font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; direction: rtl; }
  .mkrk-container { max-width: 1180px; margin: 0 auto; padding: 20px; }
  .mkrk-card { background: #121622; border: 1px solid #242b3d; border-radius: 18px; padding: 18px; box-shadow: 0 12px 32px rgba(0,0,0,0.35); }
  .mkrk-btn { display: inline-flex; align-items: center; gap: 8px; border: 1px solid #334155; background: #1e293b; color: #f8fafc; padding: 10px 14px; border-radius: 12px; cursor: pointer; font-weight: 600; transition: 0.15s ease; }
  .mkrk-btn:hover { background: #334155; }
  .mkrk-btn-primary { background: #f59e0b; color: #090b10; border-color: #fbbf24; }
  .mkrk-btn-primary:hover { background: #fbbf24; }
  .mkrk-pill { border: 1px solid #2a3348; background: #151b29; color: #cbd5e1; padding: 8px 12px; border-radius: 999px; cursor: pointer; font-size: 13px; white-space: nowrap; }
  .mkrk-pill-active { background: #f59e0b; color: #090b10; border-color: #fbbf24; font-weight: 700; }
  .mkrk-input { width: 100%; background: #0b0e16; color: #f8fafc; border: 1px solid #334155; border-radius: 12px; padding: 11px 14px; font-size: 15px; }
  .mkrk-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
  .mkrk-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
  .mkrk-qr-modal { position: fixed; inset: 0; background: rgba(0,0,0,0.82); display: flex; align-items: center; justify-content: center; z-index: 50; padding: 20px; }
`;

export default function MkrkGameHub() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const initialRoom = (params.get("room") || "U9LQE").toUpperCase();
  const initialRole = params.get("role") === "player" ? "player" : "host";

  const [role, setRole] = useState(initialRole);
  const [roomCode, setRoomCode] = useState(initialRoom);
  const [soundOn, setSoundOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  const [playerName, setPlayerName] = useState("");
  const [playerId, setPlayerId] = useState(() => {
    const saved = localStorage.getItem("mkrk_pid");
    if (saved) return saved;
    const next = "p_" + Math.random().toString(36).slice(2, 8);
    localStorage.setItem("mkrk_pid", next);
    return next;
  });
  const [answerText, setAnswerText] = useState("");
  const [bidValue, setBidValue] = useState(3);
  const [spymasterOpen, setSpymasterOpen] = useState(false);

  const [roomData, setRoomData] = useState({
    gameId: "qr_40",
    questionIndex: 0,
    timer: 40,
    running: false,
    frozenUntil: 0,
    locked: false,
    players: [],
    submissions: [],
    highestBid: { playerId: "", name: "", value: 0 },
    hintLevel: 1,
  });

  const sfx = useSoundEffects(soundOn);

  const joinUrl = `${window.location.origin}?room=${encodeURIComponent(roomCode)}&role=player`;
  const activeGame = GAMES.find((g) => g.id === roomData.gameId) || GAMES[0];
  const gameQuestions = QUESTIONS[roomData.gameId] || QUESTIONS.qr_40;
  const currentQuestion = gameQuestions[roomData.questionIndex % gameQuestions.length];

  const roomRef = useMemo(() => (db ? doc(db, "rooms", roomCode) : null), [roomCode]);

  useEffect(() => {
    if (!roomRef) return;
    const unsub = onSnapshot(roomRef, (snap) => {
      if (snap.exists()) {
        setRoomData((prev) => ({ ...prev, ...snap.data() }));
      }
    });
    return () => unsub();
  }, [roomRef]);

  useEffect(() => {
    if (!roomData.running) return;
    const id = setInterval(() => {
      setRoomData((prev) => {
        if (!prev.running) return prev;
        const now = Date.now();
        if (prev.frozenUntil && now < prev.frozenUntil) return prev;
        const nextTimer = Math.max(0, (prev.timer ?? 40) - 1);
        if (roomRef && role === "host") {
          updateDoc(roomRef, {
            timer: nextTimer,
            running: nextTimer > 0,
          }).catch(() => {});
        }
        return { ...prev, timer: nextTimer, running: nextTimer > 0 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [roomData.running, roomRef, role]);

  const ensureRoom = async (code = roomCode) => {
    if (!db) return;
    const ref = doc(db, "rooms", code);
    await setDoc(
      ref,
      {
        code,
        gameId: "qr_40",
        questionIndex: 0,
        timer: 40,
        running: false,
        frozenUntil: 0,
        locked: false,
        hintLevel: 1,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  };

  const createNewRoom = async () => {
    sfx.click();
    const next = makeRoomCode();
    setRoomCode(next);
    await ensureRoom(next);
  };

  const selectGame = async (gameId) => {
    sfx.click();
    const defaultTimer = gameId === "oscari" ? 60 : 40;
    setRoomData((prev) => ({
      ...prev,
      gameId,
      questionIndex: 0,
      timer: defaultTimer,
      running: false,
      hintLevel: 1,
      submissions: [],
    }));
    if (roomRef) {
      await setDoc(
        roomRef,
        {
          gameId,
          questionIndex: 0,
          timer: defaultTimer,
          running: false,
          hintLevel: 1,
          submissions: [],
        },
        { merge: true }
      );
    }
  };

  const startTimer = async (seconds) => {
    sfx.click();
    const t = seconds ?? roomData.timer ?? 40;
    setRoomData((prev) => ({ ...prev, timer: t, running: true, frozenUntil: 0 }));
    if (roomRef) {
      await setDoc(roomRef, { timer: t, running: true, frozenUntil: 0 }, { merge: true });
    }
  };

  const nextQuestion = async () => {
    sfx.click();
    const nextIdx = (roomData.questionIndex || 0) + 1;
    setRoomData((prev) => ({ ...prev, questionIndex: nextIdx, submissions: [], hintLevel: 1 }));
    if (roomRef) {
      await setDoc(
        roomRef,
        { questionIndex: nextIdx, submissions: [], hintLevel: 1 },
        { merge: true }
      );
    }
  };

  const toggleLock = async () => {
    sfx.click();
    const nextLock = !roomData.locked;
    setRoomData((prev) => ({ ...prev, locked: nextLock }));
    if (roomRef) await setDoc(roomRef, { locked: nextLock }, { merge: true });
  };

  const awardPoints = async (targetId, delta) => {
    sfx.point();
    const updated = (roomData.players || []).map((p) =>
      p.id === targetId ? { ...p, score: (p.score || 0) + delta } : p
    );
    setRoomData((prev) => ({ ...prev, players: updated }));
    if (roomRef) await setDoc(roomRef, { players: updated }, { merge: true });
  };

  const joinRoomAsPlayer = async (e) => {
    e.preventDefault();
    const cleanName = playerName.trim();
    if (!cleanName) return;
    sfx.point();
    const playerObj = { id: playerId, name: cleanName, score: 0 };
    const existing = (roomData.players || []).some((p) => p.id === playerId);
    const nextPlayers = existing
      ? (roomData.players || []).map((p) => (p.id === playerId ? { ...p, name: cleanName } : p))
      : [...(roomData.players || []), playerObj];

    setRoomData((prev) => ({ ...prev, players: nextPlayers }));
    if (roomRef) {
      await setDoc(roomRef, { players: nextPlayers }, { merge: true });
    }
  };

  const sendAnswer = async (e) => {
    e.preventDefault();
    if (roomData.locked || !answerText.trim()) return;
    sfx.click();
    const entry = {
      id: Date.now().toString(36),
      playerId,
      name: playerName.trim() || "لاعب",
      text: answerText.trim(),
    };
    setAnswerText("");
    setRoomData((prev) => ({ ...prev, submissions: [...(prev.submissions || []), entry] }));
    if (roomRef) {
      await updateDoc(roomRef, { submissions: arrayUnion(entry) }).catch(async () => {
        await setDoc(roomRef, { submissions: [...(roomData.submissions || []), entry] }, { merge: true });
      });
    }
  };

  const triggerPassFreeze = async () => {
    sfx.freeze();
    const frozenUntil = Date.now() + 3000;
    setRoomData((prev) => ({ ...prev, frozenUntil }));
    if (roomRef) await setDoc(roomRef, { frozenUntil }, { merge: true });
  };

  const submitBid = async () => {
    sfx.point();
    const nextBid = {
      playerId,
      name: playerName.trim() || "لاعب",
      value: Number(bidValue) || 1,
    };
    setRoomData((prev) => ({ ...prev, highestBid: nextBid }));
    if (roomRef) await setDoc(roomRef, { highestBid: nextBid }, { merge: true });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const isFrozen = Boolean(roomData.frozenUntil && Date.now() < roomData.frozenUntil);

  return (
    <div className="mkrk-shell min-h-screen bg-slate-950 text-slate-50">
      <style>{FALLBACK_CSS}</style>

      <div className="mkrk-container max-w-6xl mx-auto p-5 space-y-5">
        <header className="mkrk-card mkrk-row bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <h1 className="text-2xl font-black tracking-tight">مكرك - MKRK</h1>
            </div>
            <p className="text-xs text-slate-400">
              {db
                ? "متصل بـ Firebase Firestore (مزامنة حية)"
                : "وضع محلي (أضف مفاتيح VITE_FIREBASE_* في Vercel للمزامنة الحية)"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRole("host")}
              className={`mkrk-btn ${role === "host" ? "mkrk-btn-primary" : ""}`}
            >
              <Tv className="w-4 h-4" /> شاشة الهوست
            </button>
            <button
              type="button"
              onClick={() => setRole("player")}
              className={`mkrk-btn ${role === "player" ? "mkrk-btn-primary" : ""}`}
            >
              <Smartphone className="w-4 h-4" /> تحكم الجوال
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              className="mkrk-btn"
              aria-label="الصوت"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <section className="mkrk-card mkrk-row bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <div className="text-xs text-slate-400">كود الغرفة</div>
              <div className="text-2xl font-extrabold text-amber-400 tracking-widest">{roomCode}</div>
            </div>
            <button type="button" onClick={createNewRoom} className="mkrk-btn">
              <Play className="w-4 h-4" /> غرفة جديدة
            </button>
            <button type="button" onClick={copyLink} className="mkrk-btn">
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? "تم النسخ" : "نسخ الرابط"}
            </button>
            <button type="button" onClick={() => setShowQrModal(true)} className="mkrk-btn">
              <Maximize2 className="w-4 h-4" /> تكبير الباركود
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-white p-2 rounded-xl">
              <QRCodeCanvas value={joinUrl} size={76} />
            </div>
            <div className="text-xs text-slate-300 max-w-[200px]">
              امسح الباركود من الجوال للدخول المباشر إلى الغرفة <strong>{roomCode}</strong>.
            </div>
          </div>
        </section>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {GAMES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => selectGame(g.id)}
              className={`mkrk-pill ${roomData.gameId === g.id ? "mkrk-pill-active" : ""}`}
            >
              {g.title}
            </button>
          ))}
        </div>

        {role === "host" ? (
          <div className="mkrk-grid-2">
            <section className="mkrk-card space-y-4">
              <div className="mkrk-row">
                <div>
                  <h2 className="text-xl font-bold">{activeGame.title}</h2>
                  <p className="text-sm text-slate-400">{activeGame.desc}</p>
                </div>
                <div className="text-3xl font-black text-amber-400">
                  {isFrozen ? "مجمد ❄️" : `${roomData.timer ?? 40}s`}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => startTimer(40)} className="mkrk-btn mkrk-btn-primary">
                  <RotateCcw className="w-4 h-4" /> 40 ثانية
                </button>
                <button type="button" onClick={() => startTimer(60)} className="mkrk-btn">
                  60 ثانية
                </button>
                <button type="button" onClick={nextQuestion} className="mkrk-btn">
                  <SkipForward className="w-4 h-4" /> الجولة التالية
                </button>
                <button type="button" onClick={toggleLock} className="mkrk-btn">
                  {roomData.locked ? <Lock className="w-4 h-4 text-rose-400" /> : <Unlock className="w-4 h-4 text-emerald-400" />}
                  {roomData.locked ? "الإرسال مقفل" : "قفل الإرسال"}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="text-xs text-amber-400 font-bold">سؤال / محتوى الجولة</div>
                {roomData.gameId === "scratch_lose" && typeof currentQuestion === "object" ? (
                  <div className="space-y-1 text-base">
                    <div>تلميح 1: {currentQuestion.hint1}</div>
                    <div>تلميح 2: {currentQuestion.hint2}</div>
                    <div className="text-emerald-400 font-bold">الإجابة (للهوست): {currentQuestion.answer}</div>
                  </div>
                ) : (
                  <div className="text-lg font-bold">{String(currentQuestion)}</div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-sm font-bold text-slate-300">إجابات اللاعبين الحية</div>
                {(roomData.submissions || []).length === 0 ? (
                  <div className="text-sm text-slate-500">بانتظار إجابات اللاعبين...</div>
                ) : (
                  <div className="space-y-2">
                    {(roomData.submissions || []).map((s) => (
                      <div
                        key={s.id}
                        className="mkrk-row p-3 rounded-xl bg-slate-950 border border-slate-800"
                      >
                        <div>
                          <span className="text-amber-400 font-bold ml-2">{s.name}:</span>
                          <span>{s.text}</span>
                        </div>
                        <div className="flex gap-1">
                          <button type="button" onClick={() => awardPoints(s.playerId, 10)} className="mkrk-btn">
                            +10
                          </button>
                          <button type="button" onClick={() => awardPoints(s.playerId, -5)} className="mkrk-btn">
                            -5
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="mkrk-card space-y-3">
              <div className="flex items-center gap-2 font-bold text-lg">
                <Trophy className="w-5 h-5 text-amber-400" /> لوحة المتصدرين
              </div>
              {(roomData.players || []).length === 0 ? (
                <div className="text-sm text-slate-500">لا يوجد لاعبون بعد. امسح الباركود للانضمام.</div>
              ) : (
                [...(roomData.players || [])]
                  .sort((a, b) => (b.score || 0) - (a.score || 0))
                  .map((p, idx) => (
                    <div
                      key={p.id}
                      className="mkrk-row p-3 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-slate-400" />
                        <span className="font-bold">
                          #{idx + 1} {p.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-amber-400">{p.score || 0}</span>
                        <button type="button" onClick={() => awardPoints(p.id, 5)} className="mkrk-btn">
                          +5
                        </button>
                      </div>
                    </div>
                  ))
              )}
              {roomData.highestBid?.value > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 text-sm">
                  أعلى مزايدة في ورّط خويك: <strong>{roomData.highestBid.name}</strong> ({roomData.highestBid.value})
                </div>
              )}
            </section>
          </div>
        ) : (
          <section className="mkrk-card space-y-4 max-w-xl mx-auto">
            <h2 className="text-xl font-bold">تحكم الجوال — غرفة {roomCode}</h2>

            <form onSubmit={joinRoomAsPlayer} className="flex gap-2">
              <input
                className="mkrk-input"
                placeholder="اكتب اسمك للدخول..."
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
              />
              <button type="submit" className="mkrk-btn mkrk-btn-primary">
                دخول
              </button>
            </form>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-sm">
              اللعبة الحالية: <strong className="text-amber-400">{activeGame.title}</strong> | الوقت:{" "}
              <strong>{isFrozen ? "مجمد ❄️" : `${roomData.timer ?? 40}s`}</strong>
            </div>

            <form onSubmit={sendAnswer} className="flex gap-2">
              <input
                className="mkrk-input"
                disabled={roomData.locked}
                placeholder={roomData.locked ? "الإرسال مقفل من الهوست" : "اكتب إجابتك هنا..."}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
              />
              <button type="submit" disabled={roomData.locked} className="mkrk-btn mkrk-btn-primary">
                <Send className="w-4 h-4" /> إرسال
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={triggerPassFreeze} className="mkrk-btn">
                <Snowflake className="w-4 h-4" /> باس وتجميد 3ث
              </button>
              <button
                type="button"
                onClick={() => setSpymasterOpen((v) => !v)}
                className="mkrk-btn"
              >
                {spymasterOpen ? "إخفاء كلمة الشفره" : "عرض كلمة الشفره (قائد)"}
              </button>
            </div>

            {spymasterOpen && (
              <div className="p-3 rounded-xl bg-slate-950 border border-amber-400/40 text-sm">
                كلمة الجولة السرية: <strong>{String(currentQuestion)}</strong>
              </div>
            )}

            {roomData.gameId === "set_up_mate" && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={20}
                  className="mkrk-input"
                  value={bidValue}
                  onChange={(e) => setBidValue(e.target.value)}
                />
                <button type="button" onClick={submitBid} className="mkrk-btn">
                  زايد الآن
                </button>
              </div>
            )}
          </section>
        )}
      </div>

      {showQrModal && (
        <div className="mkrk-qr-modal" onClick={() => setShowQrModal(false)}>
          <div className="mkrk-card space-y-4 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="mkrk-row">
              <h3 className="text-lg font-bold">باركود الغرفة {roomCode}</h3>
              <button type="button" onClick={() => setShowQrModal(false)} className="mkrk-btn">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white p-4 rounded-2xl inline-block">
              <QRCodeCanvas value={joinUrl} size={260} />
            </div>
            <div className="text-xs text-slate-400 break-all">{joinUrl}</div>
          </div>
        </div>
      )}
    </div>
  );
}
