import React, { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { initializeApp, getApps } from "firebase/app";
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  arrayUnion,
  serverTimestamp,
} from "firebase/firestore";
import {
  QrCode,
  Users,
  Trophy,
  Volume2,
  VolumeX,
  Play,
  RotateCcw,
  Copy,
  Check,
  Sparkles,
  Smartphone,
  Tv,
  Plus,
  Minus,
} from "lucide-react";

const MINI_GAMES = [
  { id: "lottery", name: "القرعة (40 ثانية)", desc: "عدّ أسرع إجابات مع خيار باس وتجميد قصير" },
  { id: "scratch", name: "اقشط واخسر", desc: "فئة بـ 6 تلميحات تبدأ من 70 نقطة" },
  { id: "auction", name: "ورّط خويك", desc: "مزاد أرقام في 30 ثانية" },
  { id: "cipher", name: "الشفره", desc: "تلميحات بكلمة واحدة لـ Spymasters" },
  { id: "oscars", name: "الأوسكاري", desc: "شرح بدون كلام خلال 60 ثانية" },
  { id: "hidden", name: "الجو المستخبي", desc: "تجميع إجابات توصل لمثل أو فيلم" },
  { id: "telepathy", name: "التخاطر", desc: "تشابه أو اختلاف بين اللاعبين" },
  { id: "coins", name: "وزّع يا ذيبان", desc: "توزيع قروش على الخيارات" },
  { id: "pharaoh", name: "عون أو فرعون", desc: "تخمين رقمي وتعديل أو تثبيت الإجابة" },
  { id: "shake", name: "شخلل", desc: "توزيع نسب على الخيارات" },
  { id: "charades", name: "بدون كلام (المخاطرة)", desc: "تمثيل مع مخاطرة بنقاط مضاعفة" },
];

const QUESTION_BANK = {
  lottery: [
    "تطبيقات جوال بدون جوال",
    "مطاعم وجبات سريعة",
    "لاعبو الدوري السعودي",
    "أفلام ديزني",
  ],
  scratch: [
    {
      category: "دولة",
      hints: ["جزيرة وقارة", "لغتها الإنجليزية", "فيها كانغر", "سيدني", "أوبرا", "نصف الكرة الجنوبي"],
      answer: "أستراليا",
    },
    {
      category: "أكلة",
      hints: ["شعبية", "تُطبخ باللبن", "مشهورة في الأردن", "جميد", "لحم", "أرز"],
      answer: "المنسف",
    },
  ],
  auction: ["كم تقدر تعدد وحدات قياس في 30 ثانية؟", "كم نوع باستا تقدر تقول في 30 ثانية؟"],
  cipher: ["بنشر", "شيك", "سنافر", "مفتاحه"],
  oscars: ["برج الساعة", "طبيب جراح", "بينوكيو", "شاطئ"],
  hidden: ["عكس كل + عاصمة إيطاليا = ؟", "أكبر من الرقعة + مثل شعبي = ؟"],
  telepathy: ["أفضل وجبة سريعة للدوام؟", "أكثر شيء تحبه في السفر؟"],
  coins: ["ما هي عاصمة السعودية؟"],
  pharaoh: ["سنة تأسيس يوتيوب؟", "كم عدد أهداف كأس العالم في أول نسخة؟"],
  shake: ["وش تهدي خويك في مناسبة؟"],
  charades: ["أغنية ثلاث كلمات عربية", "سنافر", "نسيم الليل"],
};

function useSoundEffects(enabled) {
  const ctxRef = useRef(null);
  const playTone = (freq = 520, duration = 0.14, type = "triangle") => {
    if (!enabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!ctxRef.current) ctxRef.current = new AudioCtx();
      const ctx = ctxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = 0.12;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {}
  };
  return { playTone };
}

function getFirebaseDb() {
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  if (!config.apiKey || !config.projectId) return null;
  const app = getApps().length ? getApps()[0] : initializeApp(config);
  return getFirestore(app);
}

function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

export default function MkrkGameHub() {
  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const initialRoom = (urlParams.get("room") || "").toUpperCase();
  const initialRole = urlParams.get("role") === "player" ? "player" : "host";

  const [role, setRole] = useState(initialRole);
  const [roomCode, setRoomCode] = useState(initialRoom || randomCode());
  const [playerName, setPlayerName] = useState("");
  const [playerId] = useState(() => "p_" + Math.random().toString(36).slice(2, 8));
  const [soundOn, setSoundOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const [roomData, setRoomData] = useState({
    gameId: "lottery",
    round: 1,
    timer: 40,
    hintsRevealed: 1,
    buzzQueue: [],
    players: {},
    secretAnswer: "",
    lastAction: "",
  });
  const [localAnswer, setLocalAnswer] = useState("");
  const [coinAlloc, setCoinAlloc] = useState([5, 3, 2, 0]);
  const [statusMsg, setStatusMsg] = useState("");

  const { playTone } = useSoundEffects(soundOn);
  const db = useMemo(() => getFirebaseDb(), []);
  const isOnline = Boolean(db);

  const joinUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?room=${roomCode}&role=player`;
  }, [roomCode]);

  useEffect(() => {
    if (!db || !roomCode) return;
    const roomRef = doc(db, "mkrk_rooms", roomCode);
    const unsub = onSnapshot(roomRef, (snap) => {
      if (snap.exists()) {
        setRoomData((prev) => ({ ...prev, ...snap.data() }));
      }
    });
    return () => unsub();
  }, [db, roomCode]);

  useEffect(() => {
    if (role !== "host" || roomData.timer <= 0) return;
    const id = setInterval(() => {
      setRoomData((prev) => {
        const nextTimer = Math.max(0, (prev.timer || 0) - 1);
        if (db && roomCode) {
          updateDoc(doc(db, "mkrk_rooms", roomCode), { timer: nextTimer }).catch(() => {});
        }
        return { ...prev, timer: nextTimer };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [role, roomData.timer, db, roomCode]);

  const syncRoom = async (patch) => {
    setRoomData((prev) => ({ ...prev, ...patch }));
    if (!db || !roomCode) return;
    const ref = doc(db, "mkrk_rooms", roomCode);
    await setDoc(ref, { ...patch, updatedAt: serverTimestamp() }, { merge: true });
  };

  const createRoom = async () => {
    const code = randomCode();
    setRoomCode(code);
    const initial = {
      gameId: "lottery",
      round: 1,
      timer: 40,
      hintsRevealed: 1,
      buzzQueue: [],
      players: {},
      secretAnswer: "",
      lastAction: "تم إنشاء الغرفة",
    };
    setRoomData(initial);
    if (db) {
      await setDoc(doc(db, "mkrk_rooms", code), { ...initial, createdAt: serverTimestamp() });
    }
    playTone(660, 0.16);
    setStatusMsg(`تم إنشاء الغرفة ${code}`);
  };

  const joinRoom = async () => {
    const cleanName = playerName.trim() || "لاعب";
    const updatedPlayers = {
      ...(roomData.players || {}),
      [playerId]: { name: cleanName, score: roomData.players?.[playerId]?.score || 0 },
    };
    await syncRoom({ players: updatedPlayers, lastAction: `انضم ${cleanName}` });
    playTone(580, 0.14);
    setStatusMsg(`أهلًا ${cleanName}، تم ربط جوالك بالغرفة ${roomCode}`);
  };

  const sendBuzz = async () => {
    const cleanName = playerName.trim() || roomData.players?.[playerId]?.name || "لاعب";
    const entry = `${cleanName} (${new Date().toLocaleTimeString("ar-SA", { minute: "2-digit", second: "2-digit" })})`;
    await syncRoom({
      buzzQueue: arrayUnion(entry),
      lastAction: `ضغط الزر: ${cleanName}`,
    });
    playTone(880, 0.2, "square");
  };

  const adjustScore = async (pid, delta) => {
    const current = roomData.players?.[pid];
    if (!current) return;
    const players = {
      ...roomData.players,
      [pid]: { ...current, score: Math.max(0, (current.score || 0) + delta) },
    };
    await syncRoom({ players });
    playTone(delta > 0 ? 740 : 280, 0.12);
  };

  const currentGame = MINI_GAMES.find((g) => g.id === roomData.gameId) || MINI_GAMES[0];
  const playersList = Object.entries(roomData.players || {});

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/90 border border-amber-500/30 rounded-2xl p-4 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-amber-300">مكرك - MKRK</h1>
              <p className="text-xs text-slate-400">
                {isOnline ? "متصل بـ Firebase Firestore (مزامنة حية)" : "وضع محلي/تجريبي (أضف مفاتيح Firebase في Vercel للمزامنة الحية)"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setRole("host")}
              className={`px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-2 ${
                role === "host" ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-200"
              }`}
            >
              <Tv className="w-4 h-4" /> شاشة الهوست
            </button>
            <button
              onClick={() => setRole("player")}
              className={`px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-2 ${
                role === "player" ? "bg-cyan-400 text-slate-950" : "bg-slate-800 text-slate-200"
              }`}
            >
              <Smartphone className="w-4 h-4" /> تحكم الجوال
            </button>
            <button
              onClick={() => setSoundOn((s) => !s)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300"
              title="الصوت"
            >
              {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>
        </header>

        {statusMsg && (
          <div className="bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 rounded-xl px-4 py-2.5 text-sm">
            {statusMsg}
          </div>
        )}

        {role === "host" ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 space-y-5">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs text-slate-400">كود الغرفة</span>
                    <div className="text-3xl font-black tracking-widest text-amber-300">{roomCode}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={createRoom}
                      className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-2"
                    >
                      <Play className="w-4 h-4" /> غرفة جديدة
                    </button>
                    <button
                      onClick={copyLink}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm flex items-center gap-2"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      {copied ? "تم النسخ" : "نسخ الرابط"}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 overflow-x-auto pb-1">
                  {MINI_GAMES.map((g, idx) => (
                    <button
                      key={g.id}
                      onClick={() =>
                        syncRoom({
                          gameId: g.id,
                          round: idx + 1,
                          timer: g.id === "oscars" ? 60 : g.id === "lottery" ? 40 : 30,
                          hintsRevealed: 1,
                          buzzQueue: [],
                          lastAction: `بدأ لعبة: ${g.name}`,
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border ${
                        roomData.gameId === g.id
                          ? "bg-amber-400/20 border-amber-400 text-amber-200"
                          : "bg-slate-800/70 border-slate-700 text-slate-300"
                      }`}
                    >
                      {idx + 1}. {g.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-black text-white">{currentGame.name}</h2>
                    <p className="text-sm text-slate-400">{currentGame.desc}</p>
                  </div>
                  <div className="text-4xl font-black text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-2xl px-5 py-2">
                    {roomData.timer}s
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => syncRoom({ timer: 40, lastAction: "إعادة المؤقت" })}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 text-sm flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" /> 40 ثانية
                  </button>
                  <button
                    onClick={() => syncRoom({ timer: 30 })}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 text-sm"
                  >
                    30 ثانية
                  </button>
                  <button
                    onClick={() => syncRoom({ buzzQueue: [] })}
                    className="px-3.5 py-2 rounded-xl bg-rose-500/20 text-rose-200 border border-rose-500/40 text-sm"
                  >
                    تصفير الأزرار
                  </button>
                  {roomData.gameId === "scratch" && (
                    <button
                      onClick={() =>
                        syncRoom({ hintsRevealed: Math.min(6, (roomData.hintsRevealed || 1) + 1) })
                      }
                      className="px-3.5 py-2 rounded-xl bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 text-sm"
                    >
                      كشف تلميح ({roomData.hintsRevealed}/6)
                    </button>
                  )}
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="text-xs text-amber-300 font-bold">سؤال / محتوى الجولة</div>
                  {roomData.gameId === "scratch" ? (
                    <div className="space-y-2">
                      <div className="text-sm text-slate-300">
                        الفئة: <span className="text-white font-bold">{QUESTION_BANK.scratch[0].category}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {QUESTION_BANK.scratch[0].hints.slice(0, roomData.hintsRevealed).map((h, i) => (
                          <span key={i} className="px-3 py-1 rounded-lg bg-slate-800 text-sm text-cyan-200">
                            {i + 1}. {h}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-lg font-bold text-white">
                      {(QUESTION_BANK[roomData.gameId] || QUESTION_BANK.lottery)[0]}
                    </div>
                  )}
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-400 mb-2">ترتيب الضغط / آخر إرسال</div>
                  {roomData.buzzQueue?.length ? (
                    <div className="flex flex-wrap gap-2">
                      {roomData.buzzQueue.map((item, idx) => (
                        <span key={idx} className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-200 text-sm font-bold">
                          #{idx + 1} {item}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">{roomData.lastAction || "بانتظار ضغط اللاعبين..."}</p>
                  )}
                </div>
              </div>
            </section>

            <aside className="space-y-5">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col items-center text-center space-y-3">
                <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                  <QrCode className="w-4 h-4" /> امسح الباركود للدخول من الجوال
                </div>
                <div className="bg-white p-3 rounded-2xl">
                  <QRCodeCanvas value={joinUrl} size={172} />
                </div>
                <p className="text-xs text-slate-400 break-all">{joinUrl}</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-white font-bold">
                  <Trophy className="w-4 h-4 text-amber-400" /> النقاط واللاعبون ({playersList.length})
                </div>
                {playersList.length === 0 ? (
                  <p className="text-sm text-slate-500 flex items-center gap-2">
                    <Users className="w-4 h-4" /> لم ينضم أحد بعد
                  </p>
                ) : (
                  <div className="space-y-2">
                    {playersList.map(([pid, p]) => (
                      <div key={pid} className="flex items-center justify-between bg-slate-950/70 rounded-xl px-3 py-2">
                        <span className="font-bold text-sm">{p.name}</span>
                        <div className="flex items-center gap-2">
                          <button onClick={() => adjustScore(pid, -10)} className="p-1 rounded bg-slate-800">
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-black text-amber-300 w-10 text-center">{p.score || 0}</span>
                          <button onClick={() => adjustScore(pid, 10)} className="p-1 rounded bg-slate-800">
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        ) : (
          <section className="max-w-lg mx-auto bg-slate-900 border border-cyan-500/30 rounded-2xl p-6 space-y-5">
            <div className="space-y-2">
              <label className="text-xs text-slate-400">كود الغرفة</label>
              <input
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-amber-300 font-black tracking-widest"
                placeholder="XXXXX"
              />
              <label className="text-xs text-slate-400">اسمك في اللعبة</label>
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5"
                placeholder="مثال: أبو عمر"
              />
              <button
                onClick={joinRoom}
                className="w-full py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-black"
              >
                دخول الغرفة
              </button>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-center space-y-2">
              <div className="text-xs text-slate-400">اللعبة الحالية: {currentGame.name}</div>
              <div className="text-3xl font-black text-rose-400">{roomData.timer}s</div>
            </div>

            <button
              onClick={sendBuzz}
              className="w-full py-8 rounded-3xl bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-black text-2xl shadow-lg active:scale-95 transition"
            >
              اضغط للرد / زر الجواب
            </button>

            <div className="space-y-2">
              <label className="text-xs text-slate-400">إرسال إجابة أو تخمين</label>
              <div className="flex gap-2">
                <input
                  value={localAnswer}
                  onChange={(e) => setLocalAnswer(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2"
                  placeholder="اكتب إجابتك أو رقمك..."
                />
                <button
                  onClick={() => {
                    if (!localAnswer.trim()) return;
                    syncRoom({ lastAction: `${playerName || "لاعب"}: ${localAnswer.trim()}` });
                    setLocalAnswer("");
                    playTone(620, 0.12);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-sm"
                >
                  إرسال
                </button>
              </div>
            </div>

            {roomData.gameId === "coins" && (
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2">
                <div className="text-xs text-amber-300 font-bold">توزيع 10 قروش</div>
                <div className="grid grid-cols-4 gap-2">
                  {coinAlloc.map((val, i) => (
                    <input
                      key={i}
                      type="number"
                      min={0}
                      max={10}
                      value={val}
                      onChange={(e) => {
                        const copy = [...coinAlloc];
                        copy[i] = Number(e.target.value || 0);
                        setCoinAlloc(copy);
                      }}
                      className="bg-slate-900 border border-slate-700 rounded-lg p-2 text-center font-bold"
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
