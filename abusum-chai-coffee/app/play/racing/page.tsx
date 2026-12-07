"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Trophy,
  Play,
  RotateCcw,
  Users,
  User,
  Zap,
  Gauge,
  Timer,
  Flag,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Volume2,
  VolumeX,
  Car,
  Sun,
  Moon,
  Crown,
  Medal,
  Gamepad2,
  Check,
  Sparkles,
} from "lucide-react";

// ============================================================================
// ABUSUM RACING — 3D car racing game (Three.js, stylized low-poly)
// Paste target: app/play/racing/page.tsx
// Install pehle:  npm install three
// (types ki zaroorat nahi — THREE ko "any" rakha hai, taa ke build na ruke)
// ============================================================================
// HONEST SCOPE: ye achi-looking stylized low-poly 3D racing hai — console
// jaisi ultra-realistic graphics nahi. Solo mode poora playable hai.
// Table vs Table (live) Supabase ke baad chalu hoga — wahan koi fake race nahi.
// ============================================================================

const REWARD_KEY = "abusum_game_reward";
const LAPS = 3;
// ---- Track — stadium shape: do lambi seedhi straights + halke corners ----
// Seedhi sadak par car seedha chalti hai, mor sirf kabhi kabhi aata hai.
// North straight z=+R, south straight z=-R, corners ka radius R hai.
const STRAIGHT = 75; // straight ki aadhi lambai (x: -75 .. +75)
const R = 40; // corner radius = straights ke beech ki aadhi doori
const ROAD_HALF = 9; // road ki aadhi chauraai — chauri road, track par rehna asan
const OFF_TRACK_TOL = 0.05; // ghaas check — road se kitna bahar ho to off-track (kinare se milta hua)
const STRAIGHT_LEN = 2 * STRAIGHT; // aik straight ki lambai (150)
const ARC_LEN = Math.PI * R; // aik corner ki lambai
const PERIMETER = 2 * STRAIGHT_LEN + 2 * ARC_LEN; // poori track ki lambai

// ---- 3 cars — har aik ki apni stats ----
const CARS = [
  {
    id: "sports",
    name: "Sports",
    urdu: "Sports Car",
    desc: "Balance — shuru ke liye best",
    color: "#e11d48",
    threeColor: 0xe11d48,
    topSpeed: 52,
    accel: 26,
    handling: 1.0,
    nitro: 1.0,
    stats: { speed: 70, accel: 65, handling: 70, nitro: 60 },
  },
  {
    id: "super",
    name: "Super",
    urdu: "Super Car",
    desc: "Tez — thodi practice ke baad",
    color: "#2563eb",
    threeColor: 0x2563eb,
    topSpeed: 60,
    accel: 32,
    handling: 1.12,
    nitro: 1.2,
    stats: { speed: 85, accel: 80, handling: 85, nitro: 80 },
  },
  {
    id: "hyper",
    name: "Hyper",
    urdu: "Hyper Car",
    desc: "Sab se tez — sirf pros ke liye",
    color: "#f59e0b",
    threeColor: 0xf59e0b,
    topSpeed: 68,
    accel: 38,
    handling: 1.25,
    nitro: 1.5,
    stats: { speed: 100, accel: 95, handling: 95, nitro: 100 },
  },
];

// ---- 2 tracks — Day aur Night ----
const TRACKS = [
  { id: "day", name: "Day Track", urdu: "Din — dhoop wala track", icon: Sun, bg: "bg-amber-100" },
  { id: "night", name: "Night Track", urdu: "Raat — lights wala track", icon: Moon, bg: "bg-slate-800" },
] as const;

// ---- Difficulty — AI opponents ki tadad + speed ----
const DIFFICULTIES = [
  { id: "beginner", name: "Beginner", ai: 3, aiSpeed: 0.8, desc: "3 opponents — aaram se seekho" },
  { id: "professional", name: "Professional", ai: 5, aiSpeed: 0.9, desc: "5 opponents — thoda challenge" },
  { id: "expert", name: "Expert", ai: 7, aiSpeed: 1.0, desc: "7 opponents — mushkil" },
  { id: "champion", name: "Champion", ai: 9, aiSpeed: 1.07, desc: "9 opponents — jeeto to 10% off!" },
] as const;

// Points — har race me position ke hisab se (F1 style)
const POINTS_BY_POS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const AI_NAMES = ["Ali", "Sara", "Bilal", "Ayesha", "Usman", "Hina", "Omar", "Zara", "Faisal"];
const AI_COLORS = [0x22c55e, 0x8b5cf6, 0x06b6d4, 0xec4899, 0x84cc16, 0xf97316, 0x14b8a6, 0xef4444, 0x3b82f6];

function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00.0";
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

function ordinal(n: number): string {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

// ---- Track geometry — stadium circuit, arc-length parameter u (0..PERIMETER) ----
// u=0 start/finish line par hai (north straight, x=0) — car east ki taraf chalti hai.
// trackPoint(u, off) = centerline se `off` doori par point (off>0 = bahar ki taraf),
// sath tangent (tx,tz), outward normal (nx,nz) aur heading (Three.js angle).
type TrackPoint = {
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  heading: number;
};
const wrapU = (u: number) => ((u % PERIMETER) + PERIMETER) % PERIMETER;
function trackPoint(u: number, off: number): TrackPoint {
  const uu = wrapU(u);
  let x = 0;
  let z = 0;
  let tx = 1;
  let tz = 0;
  const s1 = STRAIGHT; // north straight khatam (u = 75)
  const s2 = s1 + ARC_LEN; // east corner khatam
  const s3 = s2 + STRAIGHT_LEN; // south straight khatam
  if (uu < s1) {
    // North straight — (0, R) se (STRAIGHT, R), east
    x = uu;
    z = R;
    tx = 1;
    tz = 0;
  } else if (uu < s2) {
    // East corner — centre (STRAIGHT, 0), angle pi/2 se -pi/2
    const th = Math.PI / 2 - (uu - s1) / R;
    x = STRAIGHT + R * Math.cos(th);
    z = R * Math.sin(th);
    tx = Math.sin(th);
    tz = -Math.cos(th);
  } else if (uu < s3) {
    // South straight — (STRAIGHT, -R) se (-STRAIGHT, -R), west
    const w = uu - s2;
    x = STRAIGHT - w;
    z = -R;
    tx = -1;
    tz = 0;
  } else {
    // West corner — centre (-STRAIGHT, 0), angle -pi/2 se -3pi/2
    const th = -Math.PI / 2 - (uu - s3) / R;
    x = -STRAIGHT + R * Math.cos(th);
    z = R * Math.sin(th);
    tx = Math.sin(th);
    tz = -Math.cos(th);
  }
  // Outward normal = (-tz, tx) — centre se bahar ki taraf
  const nx = -tz;
  const nz = tx;
  return { x: x + nx * off, z: z + nz * off, tx, tz, nx, nz, heading: Math.atan2(tx, tz) };
}
// Kisi bhi point ke liye nazdeek tareen track point — sampling + refine
function nearestOnTrack(x: number, z: number): { u: number; off: number } {
  const N = 240;
  let bestU = 0;
  let bestD = Infinity;
  for (let i = 0; i < N; i++) {
    const u = (i / N) * PERIMETER;
    const p = trackPoint(u, 0);
    const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
    if (d < bestD) {
      bestD = d;
      bestU = u;
    }
  }
  // Refine — bestU ke aas paas chhota step
  const step = PERIMETER / N;
  for (let k = -2; k <= 2; k++) {
    const u = wrapU(bestU + k * step * 0.25);
    const p = trackPoint(u, 0);
    const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
    if (d < bestD) {
      bestD = d;
      bestU = u;
    }
  }
  const p = trackPoint(bestU, 0);
  const off = (x - p.x) * p.nx + (z - p.z) * p.nz;
  return { u: bestU, off };
}

type TrackId = "day" | "night";
type DifficultyId = "beginner" | "professional" | "expert" | "champion";
type Screen = "menu" | "table" | "race" | "result" | "standings";

type RaceConfig = {
  track: TrackId;
  reverse: boolean;
  raceNumber: number; // championship me 1..3, single race me 1
  totalRaces: number; // 1 = single race, 3 = championship
  label: string; // "Race 1 — Day" jaisa
};

type RacerResult = {
  name: string;
  isPlayer: boolean;
  position: number;
  points: number;
  gapText: string;
};

type ChampEntry = { name: string; isPlayer: boolean; points: number };

export default function RacingPage() {
  // ---- Table number — URL ?table=N se (na ho to Table 5) ----
  const [tableNum, setTableNum] = useState(5);
  useEffect(() => {
    try {
      const t = parseInt(new URLSearchParams(window.location.search).get("table") || "", 10);
      if (Number.isFinite(t) && t > 0) setTableNum(t);
    } catch {
      // URL na parha jaye to Table 5 hi rahe
    }
  }, []);

  // ---- Selections ----
  const [carId, setCarId] = useState("sports");
  const [trackId, setTrackId] = useState<TrackId>("day");
  const [difficultyId, setDifficultyId] = useState<DifficultyId>("beginner");
  const [screen, setScreen] = useState<Screen>("menu");
  const [muted, setMuted] = useState(false);

  // ---- Pehle se jeeta hua reward ho to dikhao ----
  const [savedReward, setSavedReward] = useState<number | null>(null);
  useEffect(() => {
    try {
      const v = parseInt(localStorage.getItem(REWARD_KEY) || "", 10);
      if (v === 10) setSavedReward(10);
    } catch {
      // localStorage na chale to reward na dikhao
    }
  }, []);

  // ---- Race state ----
  const raceConfigRef = useRef<RaceConfig>({
    track: "day",
    reverse: false,
    raceNumber: 1,
    totalRaces: 1,
    label: "Single Race — Day",
  });
  const [raceId, setRaceId] = useState(0); // har nayi race par +1 — 3D effect dobara chale
  const [raceLabel, setRaceLabel] = useState("Single Race — Day");
  const [hud, setHud] = useState({
    speedKmh: 0,
    lap: 1,
    position: 1,
    totalRacers: 4,
    timeMs: 0,
    nitro: 100,
    offTrack: false,
    countdown: "",
    finished: false,
  });

  // ---- Race result + championship ----
  const [lastResult, setLastResult] = useState<RacerResult[]>([]);
  const [playerPosition, setPlayerPosition] = useState(1);
  const [playerRaceTime, setPlayerRaceTime] = useState(0);
  // racePoints: har race ke points alag se — dobara khelne par us race ke
  // purane points pehle hatao, phir naye jama karo (double-count nahi hoga)
  const champRef = useRef<{
    entries: ChampEntry[];
    raceNumber: number;
    racePoints: Record<number, { name: string; points: number }[]>;
  }>({ entries: [], raceNumber: 0, racePoints: {} });
  const [standings, setStandings] = useState<ChampEntry[]>([]);
  const [champWon, setChampWon] = useState(false);

  // ---- Table vs Table — challenge / lobby (Supabase ke baad live hoga) ----
  const [challengeCode, setChallengeCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinTable, setJoinTable] = useState("");
  const [lobbyMsg, setLobbyMsg] = useState("");

  const car = CARS.find((c) => c.id === carId) || CARS[0];
  const difficulty = DIFFICULTIES.find((d) => d.id === difficultyId) || DIFFICULTIES[0];
  const isChampMode = raceConfigRef.current.totalRaces === 3;

  // ---- Championship ke 3 races — alag tracks ----
  // Race 1 = chuna hua track, Race 2 = dosra track, Race 3 = chuna hua track (reverse)
  const champRaceConfigs = (base: TrackId): RaceConfig[] => {
    const other: TrackId = base === "day" ? "night" : "day";
    return [
      { track: base, reverse: false, raceNumber: 1, totalRaces: 3, label: `Race 1 — ${base === "day" ? "Day" : "Night"}` },
      { track: other, reverse: false, raceNumber: 2, totalRaces: 3, label: `Race 2 — ${other === "day" ? "Day" : "Night"}` },
      { track: base, reverse: true, raceNumber: 3, totalRaces: 3, label: `Race 3 — ${base === "day" ? "Day" : "Night"} (Reverse)` },
    ];
  };

  const startRace = (cfg: RaceConfig) => {
    raceConfigRef.current = cfg;
    setRaceLabel(cfg.label);
    setLastResult([]);
    setPlayerPosition(1);
    setPlayerRaceTime(0);
    setHud({
      speedKmh: 0,
      lap: 1,
      position: 1,
      totalRacers: difficulty.ai + 1,
      timeMs: 0,
      nitro: 100,
      offTrack: false,
      countdown: "3",
      finished: false,
    });
    setRaceId((r) => r + 1);
    setScreen("race");
  };

  const startSingleRace = () => {
    champRef.current = { entries: [], raceNumber: 0, racePoints: {} };
    setChampWon(false);
    startRace({
      track: trackId,
      reverse: false,
      raceNumber: 1,
      totalRaces: 1,
      label: `Single Race — ${trackId === "day" ? "Day" : "Night"}`,
    });
  };

  const startChampionship = () => {
    champRef.current = { entries: [], raceNumber: 0, racePoints: {} };
    setChampWon(false);
    const configs = champRaceConfigs(trackId);
    startRace(configs[0]);
  };

  // ---- Race khatam — result aaya (3D effect se call hota hai) ----
  const onRaceFinish = (results: RacerResult[], pos: number, timeMs: number) => {
    setLastResult(results);
    setPlayerPosition(pos);
    setPlayerRaceTime(timeMs);
    const cfg = raceConfigRef.current;
    if (cfg.totalRaces === 3) {
      // Championship points jama karo
      const entries = champRef.current.entries;
      results.forEach((r) => {
        const found = entries.find((e) => e.name === r.name);
        if (found) found.points += r.points;
        else entries.push({ name: r.name, isPlayer: r.isPlayer, points: r.points });
      });
      // Is race ke points alag se yaad rakho — dobara khelne par yehi
      // points pehle hata kar naye points jama honge
      champRef.current.racePoints[cfg.raceNumber] = results.map((r) => ({
        name: r.name,
        points: r.points,
      }));
      champRef.current.raceNumber = cfg.raceNumber;
      if (cfg.raceNumber >= 3) {
        // Final standings — points ke hisab se sort
        const sorted = [...entries].sort((a, b) => b.points - a.points);
        setStandings(sorted);
        const playerRank = sorted.findIndex((e) => e.isPlayer) + 1;
        const won = difficultyId === "champion" && playerRank === 1;
        setChampWon(won);
        if (won) {
          try {
            localStorage.setItem(REWARD_KEY, "10");
          } catch {
            // localStorage na chale to bhi celebration dikhao
          }
          setSavedReward(10);
        }
        setScreen("standings");
      } else {
        setScreen("result");
      }
    } else {
      setScreen("result");
    }
  };
  const onRaceFinishRef = useRef(onRaceFinish);
  onRaceFinishRef.current = onRaceFinish;

  const nextChampRace = () => {
    const configs = champRaceConfigs(trackId);
    const next = configs[champRef.current.raceNumber]; // raceNumber 1 ke baad index 1
    if (next) startRace(next);
  };

  // ---- Ye race dobara khelo — championship me is race ke purane points
  // PEHLE hatao, phir race shuru karo, taa ke dobara khelne par points
  // double-count na hon (wahi bug tha: replay par points dobara jama hote the)
  const replayRace = () => {
    const cfg = raceConfigRef.current;
    if (cfg.totalRaces === 3) {
      const old = champRef.current.racePoints[cfg.raceNumber] || [];
      old.forEach((o) => {
        const found = champRef.current.entries.find((e) => e.name === o.name);
        if (found) found.points -= o.points;
      });
      champRef.current.racePoints[cfg.raceNumber] = [];
    }
    startRace(cfg);
  };

  // ---- Table vs Table — challenge banao / join karo ----
  const createChallenge = () => {
    const code = Math.random().toString(36).slice(2, 6).toUpperCase();
    setChallengeCode(code);
    setLobbyMsg("");
  };

  const joinChallenge = () => {
    const code = joinCode.trim().toUpperCase();
    const t = parseInt(joinTable, 10);
    if (!code || !Number.isFinite(t) || t <= 0 || t === tableNum) return;
    setLobbyMsg(`Table ${t} ko join request bhej di — code ${code}.`);
  };

  // ==========================================================================
  // 3D RACE — Three.js scene, physics, AI, sounds
  // Ye effect sirf tab chalta hai jab screen === "race" ho.
  // ==========================================================================
  const mountRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef({ up: false, down: false, left: false, right: false, nitro: false });
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const touchBtn = (key: "up" | "down" | "left" | "right" | "nitro", on: boolean) => {
    keysRef.current[key] = on;
  };
  // "Track par wapas" button — off-track ho to car ko road centre par reset karo
  const resetToTrackRef = useRef(false);
  const resetToTrack = () => {
    resetToTrackRef.current = true;
  };

  useEffect(() => {
    if (screen !== "race") return;
    const mount = mountRef.current;
    if (!mount) return;
    const cfg = raceConfigRef.current;
    const diff = DIFFICULTIES.find((d) => d.id === difficultyId) || DIFFICULTIES[0];
    const myCar = CARS.find((c) => c.id === carId) || CARS[0];
    const night = cfg.track === "night";
    const dir = cfg.reverse ? -1 : 1;
    const aiCount = diff.ai;
    const totalRacers = aiCount + 1;

    let cancelled = false;
    let raf = 0;
    let renderer: any = null;
    let audioCtx: AudioContext | null = null;
    let engineOsc: OscillatorNode | null = null;
    let engineOsc2: OscillatorNode | null = null;
    let engineGain: GainNode | null = null;
    let skidGain: GainNode | null = null;

    // ---- Sounds — Web Audio API, koi external file nahi ----
    const setupAudio = () => {
      try {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
        if (audioCtx.state === "suspended") void audioCtx.resume();
        // Engine: do oscillators — speed ke sath pitch barhta hai
        engineOsc = audioCtx.createOscillator();
        engineOsc2 = audioCtx.createOscillator();
        engineGain = audioCtx.createGain();
        const filter = audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 900;
        engineOsc.type = "sawtooth";
        engineOsc.frequency.value = 60;
        engineOsc2.type = "square";
        engineOsc2.frequency.value = 90;
        const g2 = audioCtx.createGain();
        g2.gain.value = 0.4;
        engineGain.gain.value = 0.0;
        engineOsc.connect(filter);
        engineOsc2.connect(g2);
        g2.connect(filter);
        filter.connect(engineGain);
        engineGain.connect(audioCtx.destination);
        engineOsc.start();
        engineOsc2.start();
        // Skid: noise — tez turn par
        const len = audioCtx.sampleRate * 1;
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        const band = audioCtx.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 800;
        skidGain = audioCtx.createGain();
        skidGain.gain.value = 0;
        noise.connect(band);
        band.connect(skidGain);
        skidGain.connect(audioCtx.destination);
        noise.start();
      } catch {
        // awaz na chale to bhi race chalti rahe
      }
    };

    const updateAudio = (speedRatio: number, skidding: boolean, racing: boolean) => {
      if (!audioCtx || mutedRef.current) {
        if (engineGain && audioCtx) engineGain.gain.value = 0;
        if (skidGain && audioCtx) skidGain.gain.value = 0;
        return;
      }
      if (engineOsc && engineOsc2 && engineGain && audioCtx) {
        const f = 55 + speedRatio * 175;
        engineOsc.frequency.setTargetAtTime(f, audioCtx.currentTime, 0.08);
        engineOsc2.frequency.setTargetAtTime(f * 1.5, audioCtx.currentTime, 0.08);
        engineGain.gain.setTargetAtTime(racing ? 0.05 + speedRatio * 0.04 : 0.0, audioCtx.currentTime, 0.1);
      }
      if (skidGain && audioCtx) {
        skidGain.gain.setTargetAtTime(skidding ? 0.1 : 0, audioCtx.currentTime, 0.05);
      }
    };

    // ---- Keyboard controls ----
    const keyMap: Record<string, "up" | "down" | "left" | "right" | "nitro"> = {
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ShiftLeft: "nitro",
      ShiftRight: "nitro",
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const k = keyMap[e.code];
      if (k) {
        keysRef.current[k] = true;
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = keyMap[e.code];
      if (k) keysRef.current[k] = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    // ---- Game state (refs — har frame update, React re-render nahi) ----
    // Start — start/finish line par (u=0, north straight), seedhi line par
    const startP = trackPoint(0, dir === 1 ? -3 : 3);
    const player = {
      x: startP.x,
      z: startP.z,
      heading: startP.heading + (dir === 1 ? 0 : Math.PI),
      speed: 0,
      nitro: 100,
      steerCur: 0, // smooth steering — ahista ahista target ki taraf jata hai
      uPrev: 0,
      unwrapped: 0,
      progress: 0,
      finished: false,
      finishMs: 0,
    };

    type Ai = {
      name: string;
      u: number; // arc-length position (unwrapped — start line se peeche negative)
      offset: number;
      factor: number;
      mesh: any;
      progress: number;
      finished: boolean;
    };
    const ais: Ai[] = [];

    let finishedAt = 0;
    let resultSent = false;
    let lastHudAt = 0;

    const build = async () => {
      const THREE: any = await import("three");
      if (cancelled || !mount) return;
      setupAudio();

      // ---- Renderer / scene / camera ----
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      mount.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(night ? 0x0b1026 : 0x87ceeb);
      scene.fog = new THREE.Fog(night ? 0x0b1026 : 0x87ceeb, 180, 450);
      const camera = new THREE.PerspectiveCamera(62, mount.clientWidth / Math.max(mount.clientHeight, 1), 0.1, 600);
      camera.position.set(12, 6, R + 14);

      // ---- Lights ----
      scene.add(new THREE.AmbientLight(0xffffff, night ? 0.35 : 0.75));
      const sun = new THREE.DirectionalLight(night ? 0x93c5fd : 0xffffff, night ? 0.4 : 1.1);
      sun.position.set(60, 90, 30);
      scene.add(sun);

      // ---- Sun / moon + stars (night) ----
      if (night) {
        const moon = new THREE.Mesh(
          new THREE.SphereGeometry(6, 16, 16),
          new THREE.MeshBasicMaterial({ color: 0xfde68a })
        );
        moon.position.set(-90, 70, -80);
        scene.add(moon);
        const starGeo = new THREE.BufferGeometry();
        const starPos: number[] = [];
        for (let i = 0; i < 300; i++) {
          starPos.push((Math.random() - 0.5) * 500, 40 + Math.random() * 160, (Math.random() - 0.5) * 500);
        }
        starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
        scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2 })));
      } else {
        const sunBall = new THREE.Mesh(
          new THREE.SphereGeometry(7, 16, 16),
          new THREE.MeshBasicMaterial({ color: 0xfde047 })
        );
        sunBall.position.set(90, 80, -70);
        scene.add(sunBall);
      }

      // ---- Grass ----
      const grass = new THREE.Mesh(
        new THREE.PlaneGeometry(560, 560),
        new THREE.MeshStandardMaterial({ color: night ? 0x14532d : 0x4ade80 })
      );
      grass.rotation.x = -Math.PI / 2;
      scene.add(grass);

      // ---- Road — stadium ribbon (centerline ke along, dono kinare) ----
      const ROAD_SEG = 220;
      const roadPos: number[] = [];
      const roadIdx: number[] = [];
      for (let i = 0; i < ROAD_SEG; i++) {
        const a = trackPoint((i / ROAD_SEG) * PERIMETER, 0);
        const b = trackPoint(((i + 1) / ROAD_SEG) * PERIMETER, 0);
        // Left edge = -normal * ROAD_HALF, right edge = +normal * ROAD_HALF
        roadPos.push(a.x - a.nx * ROAD_HALF, 0.02, a.z - a.nz * ROAD_HALF);
        roadPos.push(a.x + a.nx * ROAD_HALF, 0.02, a.z + a.nz * ROAD_HALF);
        roadPos.push(b.x - b.nx * ROAD_HALF, 0.02, b.z - b.nz * ROAD_HALF);
        roadPos.push(b.x + b.nx * ROAD_HALF, 0.02, b.z + b.nz * ROAD_HALF);
        const base = i * 4;
        roadIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(roadPos, 3));
      roadGeo.setIndex(roadIdx);
      roadGeo.computeVertexNormals();
      const road = new THREE.Mesh(
        roadGeo,
        new THREE.MeshStandardMaterial({ color: night ? 0x1f2937 : 0x374151 })
      );
      scene.add(road);

      // ---- Road edge lines — dono kinare safed, road kahan khatam hoti hai dikhe ----
      // Raat me bhi chamkein — is liye unlit (MeshBasicMaterial) white.
      for (const side of [-1, 1]) {
        const EDGE_OFF = side * (ROAD_HALF - 0.4);
        const EDGE_W = 0.5;
        const edgePos: number[] = [];
        const edgeIdx: number[] = [];
        for (let i = 0; i < ROAD_SEG; i++) {
          const a = trackPoint((i / ROAD_SEG) * PERIMETER, EDGE_OFF - EDGE_W / 2);
          const b = trackPoint(((i + 1) / ROAD_SEG) * PERIMETER, EDGE_OFF - EDGE_W / 2);
          const c = trackPoint((i / ROAD_SEG) * PERIMETER, EDGE_OFF + EDGE_W / 2);
          const d = trackPoint(((i + 1) / ROAD_SEG) * PERIMETER, EDGE_OFF + EDGE_W / 2);
          edgePos.push(a.x, 0.03, a.z, c.x, 0.03, c.z, b.x, 0.03, b.z, d.x, 0.03, d.z);
          const base = i * 4;
          edgeIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
        const edgeGeo = new THREE.BufferGeometry();
        edgeGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgePos, 3));
        edgeGeo.setIndex(edgeIdx);
        edgeGeo.computeVertexNormals();
        scene.add(new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })));
      }

      // ---- Center dashes — safed line track ke beech me ----
      const dashGeo = new THREE.BoxGeometry(2.4, 0.06, 0.6);
      const dashMat = new THREE.MeshStandardMaterial({ color: night ? 0xfde047 : 0xffffff });
      for (let i = 0; i < 48; i++) {
        const p = trackPoint((i / 48) * PERIMETER, 0);
        const dash = new THREE.Mesh(dashGeo, dashMat);
        dash.position.set(p.x, 0.05, p.z);
        dash.rotation.y = Math.atan2(-p.tz, p.tx);
        scene.add(dash);
      }

      // ---- Start / finish line — safed patti (north straight, x=0) ----
      const startLine = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.08, ROAD_HALF * 2 + 1),
        new THREE.MeshStandardMaterial({ color: 0xffffff })
      );
      startLine.position.set(0, 0.06, R);
      scene.add(startLine);

      // ---- Corner curbs — laal/safed kinare, mor pehle se nazar aaye ----
      const curbRed = new THREE.MeshStandardMaterial({ color: 0xef4444 });
      const curbWhite = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const curbGeo = new THREE.BoxGeometry(3.4, 0.18, 1.5);
      for (const cx of [STRAIGHT, -STRAIGHT]) {
        const startAng = cx > 0 ? Math.PI / 2 : -Math.PI / 2;
        for (let i = 0; i < 12; i++) {
          const th = startAng - (i + 0.5) * (Math.PI / 12);
          const curb = new THREE.Mesh(curbGeo, i % 2 === 0 ? curbRed : curbWhite);
          curb.position.set(
            cx + (R + ROAD_HALF + 0.7) * Math.cos(th),
            0.09,
            (R + ROAD_HALF + 0.7) * Math.sin(th)
          );
          curb.rotation.y = Math.atan2(Math.cos(th), Math.sin(th));
          scene.add(curb);
        }
      }

      // ---- Trees — straights ke andar (infield) aur bahar ----
      const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 2.4, 8);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f });
      const leafGeo = new THREE.ConeGeometry(2.2, 5, 8);
      const leafMat = new THREE.MeshStandardMaterial({ color: night ? 0x166534 : 0x16a34a });
      for (let i = 0; i < 40; i++) {
        const inside = Math.random() < 0.4;
        let p: TrackPoint;
        if (inside) {
          // Infield — sirf seedhi straights par (corners me jagah tang hai)
          const north = Math.random() < 0.5;
          const u = north
            ? 10 + Math.random() * (STRAIGHT - 20)
            : STRAIGHT + ARC_LEN + 10 + Math.random() * (STRAIGHT_LEN - 20);
          p = trackPoint(u, -(ROAD_HALF + 8 + Math.random() * 16));
        } else {
          const u = Math.random() * PERIMETER;
          p = trackPoint(u, ROAD_HALF + 10 + Math.random() * 40);
        }
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(p.x, 1.2, p.z);
        scene.add(trunk);
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(p.x, 4.6, p.z);
        scene.add(leaf);
      }

      // ---- Bushes — chhote hare jhaad, track ke aas paas ----
      const bushGeo = new THREE.SphereGeometry(1.1, 8, 8);
      const bushMat = new THREE.MeshStandardMaterial({ color: night ? 0x14532d : 0x22c55e });
      for (let i = 0; i < 24; i++) {
        const u = Math.random() * PERIMETER;
        const off = (Math.random() < 0.5 ? 1 : -1) * (ROAD_HALF + 2 + Math.random() * 6);
        const p = trackPoint(u, off);
        const bush = new THREE.Mesh(bushGeo, bushMat);
        bush.position.set(p.x, 0.7, p.z);
        bush.scale.y = 0.7;
        scene.add(bush);
      }

      // ---- Buildings — straights ke DONO taraf, track ke qareeb (sheher jaisa) ----
      // Har building alag height + rang — raat me khirkiyan (emissive) roshan.
      const BUILDING_COLORS = [0x94a3b8, 0x64748b, 0xf59e0b, 0x3b82f6, 0xef4444, 0x8b5cf6, 0xf97316, 0x14b8a6];
      const buildingMats = BUILDING_COLORS.map(
        (c) =>
          new THREE.MeshStandardMaterial({
            color: c,
            emissive: night ? 0xfbbf24 : 0x000000,
            emissiveIntensity: night ? 0.35 : 0,
          })
      );
      let bi = 0;
      for (const side of [1, -1]) {
        for (let i = 0; i < 12; i++) {
          const x = -66 + i * 12 + (Math.random() * 4 - 2);
          const h = 8 + Math.random() * 16;
          const w = 8 + Math.random() * 4;
          const d = 8 + Math.random() * 4;
          const z = side * (R + ROAD_HALF + 15 + Math.random() * 6);
          const b = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            buildingMats[bi % buildingMats.length]
          );
          bi++;
          b.position.set(x, h / 2 + 1, z);
          scene.add(b);
        }
      }
      // Corners ke bahar bhi chand buildings — door ki skyline
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.5;
        const h = 10 + Math.random() * 14;
        const b = new THREE.Mesh(
          new THREE.BoxGeometry(10, h, 10),
          buildingMats[(bi + i) % buildingMats.length]
        );
        const px = Math.cos(ang) * (STRAIGHT + R + 45);
        const pz = Math.sin(ang) * (R + 55);
        b.position.set(px, h / 2 + 1, pz);
        scene.add(b);
      }

      // ---- Streetlights — track ke kinare, raat me roshan ----
      const poleGeo = new THREE.CylinderGeometry(0.15, 0.2, 6, 6);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: night ? 0xfde68a : 0x000000,
        emissiveIntensity: night ? 2 : 0,
      });
      for (let i = 0; i < 14; i++) {
        const p = trackPoint((i / 14) * PERIMETER, ROAD_HALF + 5);
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(p.x, 3, p.z);
        scene.add(pole);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.6), lampMat);
        lamp.position.set(p.x, 6.1, p.z);
        scene.add(lamp);
      }

      // ---- Grandstand — south side, crowd dots ke sath ----
      const stand = new THREE.Group();
      const standMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af });
      [0, 1, 2].forEach((row) => {
        const step = new THREE.Mesh(new THREE.BoxGeometry(36, 1.6, 3), standMat);
        step.position.set(0, 0.8 + row * 1.6, -row * 3);
        stand.add(step);
      });
      const crowdColors = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xec4899, 0xffffff];
      for (let row = 0; row < 3; row++) {
        for (let c = 0; c < 16; c++) {
          const dot = new THREE.Mesh(
            new THREE.SphereGeometry(0.4, 6, 6),
            new THREE.MeshStandardMaterial({ color: crowdColors[(row * 16 + c) % crowdColors.length] })
          );
          dot.position.set(-16 + c * 2.1, 2.1 + row * 1.6, -row * 3);
          stand.add(dot);
        }
      }
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(38, 0.5, 12),
        new THREE.MeshStandardMaterial({ color: 0xea580c })
      );
      roof.position.set(0, 8.5, -3);
      stand.add(roof);
      stand.position.set(0, 0, -(R + ROAD_HALF + 26));
      stand.rotation.y = Math.PI; // south straight ki taraf munh — track ki taraf dekhe
      scene.add(stand);

      // ---- Billboards — Abusum branding, track ke kinare ----
      const makeBillboardTexture = (main: string, sub: string) => {
        const c = document.createElement("canvas");
        c.width = 512;
        c.height = 256;
        const ctx = c.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#ea580c";
        ctx.fillRect(0, 0, 512, 256);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 84px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(main, 256, 115);
        ctx.font = "bold 38px sans-serif";
        ctx.fillText(sub, 256, 185);
        return new THREE.CanvasTexture(c);
      };
      const bbTexts: [string, string][] = [
        ["ABUSUM", "Scan. Order. Enjoy."],
        ["ABUSUM", "Order bante hue khelo!"],
        ["ABUSUM", "10% OFF — jeeto!"],
        ["ABUSUM", "Restaurant QR Ordering"],
      ];
      bbTexts.forEach(([main, sub], i) => {
        const tex = makeBillboardTexture(main, sub);
        if (!tex) return;
        const p = trackPoint((i / bbTexts.length) * PERIMETER + 20, ROAD_HALF + 16);
        const board = new THREE.Mesh(
          new THREE.PlaneGeometry(14, 7),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        board.position.set(p.x, 6, p.z);
        // Board track ki taraf dekhe — andar ki taraf (inward normal)
        board.rotation.y = Math.atan2(-p.nx, -p.nz);
        scene.add(board);
        [-5.5, 5.5].forEach((off) => {
          const leg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.25, 0.25, 3, 6),
            new THREE.MeshStandardMaterial({ color: 0x475569 })
          );
          leg.position.set(p.x + p.tx * off, 1.5, p.z + p.tz * off);
          scene.add(leg);
        });
      });

      // ---- Distant hills / mountains ----
      const hillMat = new THREE.MeshStandardMaterial({ color: night ? 0x1e293b : 0x65a30d });
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + 0.2;
        const r = 210 + Math.random() * 50;
        const h = 28 + Math.random() * 30;
        const hill = new THREE.Mesh(new THREE.ConeGeometry(34 + Math.random() * 18, h, 7), hillMat);
        hill.position.set(Math.cos(ang) * r, h / 2 - 2, Math.sin(ang) * r);
        scene.add(hill);
      }

      // ---- Clouds — din me, aasman me ----
      if (!night) {
        const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
        for (let i = 0; i < 6; i++) {
          const cloud = new THREE.Group();
          [0, 1, 2].forEach((j) => {
            const s = new THREE.Mesh(new THREE.SphereGeometry(7 + j * 2, 10, 10), cloudMat);
            s.position.set(j * 8 - 8, j % 2, 0);
            s.scale.y = 0.5;
            cloud.add(s);
          });
          cloud.position.set((Math.random() - 0.5) * 320, 55 + Math.random() * 25, (Math.random() - 0.5) * 320);
          scene.add(cloud);
        }
      }

      // ---- Floodlights — raat me track roshan ----
      if (night) {
        const floodMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xfff7cc,
          emissiveIntensity: 2,
        });
        [
          [STRAIGHT + 30, R + 30],
          [-STRAIGHT - 30, R + 30],
          [STRAIGHT + 30, -R - 30],
          [-STRAIGHT - 30, -R - 30],
        ].forEach(([fx, fz]) => {
          const fpole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 18, 6), poleMat);
          fpole.position.set(fx, 9, fz);
          scene.add(fpole);
          const flamp = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 1), floodMat);
          flamp.position.set(fx, 18.5, fz);
          scene.add(flamp);
        });
      }

      // ---- Cars — low-poly: body + cabin + wheels + spoiler ----
      const makeCar = (color: number, spoiler: boolean) => {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.4 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.55, 3.8), bodyMat);
        body.position.y = 0.5;
        g.add(body);
        const cabin = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.5, 1.9),
          new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.6, roughness: 0.2 })
        );
        cabin.position.set(0, 0.95, -0.2);
        g.add(cabin);
        const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.35, 12);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
        [
          [-0.95, 1.25],
          [0.95, 1.25],
          [-0.95, -1.25],
          [0.95, -1.25],
        ].forEach(([wx, wz]) => {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.38, wz);
          g.add(w);
        });
        if (spoiler) {
          const sp = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.5), bodyMat);
          sp.position.set(0, 1.0, -1.85);
          g.add(sp);
        }
        // Headlights — raat me roshan
        const lightMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: night ? 0xfff7cc : 0x000000,
          emissiveIntensity: night ? 1.5 : 0,
        });
        [-0.6, 0.6].forEach((lx) => {
          const l = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.1), lightMat);
          l.position.set(lx, 0.55, 1.92);
          g.add(l);
        });
        return g;
      };

      const playerMesh = makeCar(myCar.threeColor, myCar.id !== "sports");
      playerMesh.position.set(player.x, 0, player.z);
      scene.add(playerMesh);

      // AI cars — start line se peeche, alag lanes me
      for (let i = 0; i < aiCount; i++) {
        const mesh = makeCar(AI_COLORS[i % AI_COLORS.length], i % 2 === 0);
        const off = -4 + (i % 3) * 4;
        const back = 4 + Math.floor(i / 3) * 5;
        const u0 = -back; // start line se peeche (unwrapped, negative)
        const p = trackPoint(u0, off);
        mesh.position.set(p.x, 0, p.z);
        scene.add(mesh);
        ais.push({
          name: AI_NAMES[i % AI_NAMES.length],
          u: u0,
          offset: off,
          factor: (0.9 + Math.random() * 0.16) * diff.aiSpeed,
          mesh,
          progress: 0,
          finished: false,
        });
      }

      // ---- Resize ----
      const onResize = () => {
        if (!mount || !renderer) return;
        const w = mount.clientWidth;
        const h = Math.max(mount.clientHeight, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener("resize", onResize);

      // ---- Race loop ----
      const raceStartAt = performance.now() + 3200; // 3-2-1 countdown
      let last = performance.now();

      const tick = (now: number) => {
        if (cancelled) return;
        raf = requestAnimationFrame(tick);
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        const go = now >= raceStartAt;
        const raceMs = Math.max(0, now - raceStartAt);

        // Countdown text
        let countdown = "";
        if (!go) countdown = String(Math.max(1, Math.ceil((raceStartAt - now) / 1000)));
        else if (raceMs < 700) countdown = "GO!";

        // ---- Player physics (sirf GO ke baad) ----
        const k = keysRef.current;
        let skidding = false;
        if (go && !player.finished) {
          const maxSpd = myCar.topSpeed;
          const nitroOn = k.nitro && player.nitro > 0 && player.speed > 8;
          const target = nitroOn ? maxSpd * 1.35 : maxSpd;
          if (k.up) player.speed += myCar.accel * dt * (nitroOn ? 1.4 : 1);
          else if (k.down) player.speed -= 42 * dt;
          else player.speed -= player.speed * 0.55 * dt; // coast — ahista rukna
          if (nitroOn) player.nitro = Math.max(0, player.nitro - 34 * dt);
          else player.nitro = Math.min(100, player.nitro + 5 * dt);

          // Track se bahar (ghaas) — slow, lekin kabhi poora stop nahi
          const nearPre = nearestOnTrack(player.x, player.z);
          const offTrack = Math.abs(nearPre.off) > ROAD_HALF * (1 + OFF_TRACK_TOL);
          const cap = offTrack ? maxSpd * 0.45 : target;
          if (offTrack) {
            player.speed -= player.speed * 0.9 * dt;
            // Crawl speed — ghaas par bhi ahista chalta rahe taa ke wapas aa sako
            if (!k.down && player.speed >= 0 && player.speed < 6) player.speed = 6;
          }
          if (player.speed > cap) player.speed = Math.max(cap, player.speed - 60 * dt);
          if (player.speed < -14) player.speed = -14;

          // Steering — road ke hisab se tune ki hui: slow speed par full turn,
          // tez speed par halka sa kam (control ke liye). Turn rate 1.9 — road
          // ke curves follow karne ke liye kaafi, aik tap par zyada nahi ghoomti.
          const steerTarget = (k.left ? 1 : 0) - (k.right ? 1 : 0);
          const steerEase = 4.5; // jitna chhota, utna ahista turn
          player.steerCur += (steerTarget - player.steerCur) * Math.min(1, steerEase * dt);
          if (Math.abs(steerTarget) < 0.01 && Math.abs(player.steerCur) < 0.02) player.steerCur = 0;
          const spdAbs = Math.abs(player.speed);
          let speedFactor = Math.min(spdAbs / 12, 1);
          if (spdAbs > 45) speedFactor *= 1 - 0.25 * Math.min((spdAbs - 45) / 23, 1);
          const steerAmt = player.steerCur * 1.9 * myCar.handling * speedFactor;
          player.heading += steerAmt * dt * (player.speed >= 0 ? 1 : -1);
          if (Math.abs(player.steerCur) > 0.5 && Math.abs(player.speed) > 26) skidding = true;

          player.x += Math.sin(player.heading) * player.speed * dt;
          player.z += Math.cos(player.heading) * player.speed * dt;

          // Progress — centerline par arc-length unwrap (seedhi + mor, dono)
          const near = nearestOnTrack(player.x, player.z);
          let du = near.u - player.uPrev;
          if (du > PERIMETER / 2) du -= PERIMETER;
          if (du < -PERIMETER / 2) du += PERIMETER;
          player.uPrev = near.u;
          player.unwrapped += du;
          player.progress = dir * player.unwrapped;

          // AI se takkar — halki si slow (simple distance check)
          for (const ai of ais) {
            const ap = trackPoint(ai.u, ai.offset);
            const dd = Math.hypot(ap.x - player.x, ap.z - player.z);
            if (dd < 3.2) player.speed *= 1 - 2.5 * dt;
          }

          // "Track par wapas" button — car ko nazdeek tareen road point par lao
          if (resetToTrackRef.current) {
            resetToTrackRef.current = false;
            const near2 = nearestOnTrack(player.x, player.z);
            const p = trackPoint(near2.u, 0);
            player.x = p.x;
            player.z = p.z;
            player.heading = p.heading + (dir === 1 ? 0 : Math.PI);
            player.speed = Math.min(Math.max(player.speed, 10), 20);
            player.uPrev = near2.u;
            player.steerCur = 0;
          }

          if (player.progress >= LAPS * PERIMETER) {
            player.finished = true;
            player.finishMs = raceMs;
            finishedAt = now;
          }
        } else if (player.finished) {
          player.speed = Math.max(0, player.speed - 30 * dt);
          player.x += Math.sin(player.heading) * player.speed * dt;
          player.z += Math.cos(player.heading) * player.speed * dt;
        }

        // ---- AI — centerline ke along, rubber-band ke sath ----
        for (const ai of ais) {
          if (player.finished) continue;
          let v = myCar.topSpeed * ai.factor;
          const gap = ai.progress - player.progress;
          if (gap > 60) v *= 0.96; // aage hai to ahista
          if (gap < -60) v *= 1.04; // peeche hai to tez
          ai.u += dir * (go ? v : 0) * dt;
          ai.progress = dir * ai.u;
          const p = trackPoint(ai.u, ai.offset);
          ai.mesh.position.set(p.x, 0, p.z);
          // AI car ka rukh — tangent ki taraf (reverse me ulta)
          ai.mesh.rotation.y = p.heading + (dir === 1 ? 0 : Math.PI);
        }

        // ---- Player mesh + chase camera ----
        playerMesh.position.set(player.x, 0, player.z);
        playerMesh.rotation.y = player.heading;
        const camBack = 10.5;
        const camUp = 4.6;
        const cx = player.x - Math.sin(player.heading) * camBack;
        const cz = player.z - Math.cos(player.heading) * camBack;
        camera.position.x += (cx - camera.position.x) * Math.min(1, 6 * dt);
        camera.position.y += (camUp - camera.position.y) * Math.min(1, 6 * dt);
        camera.position.z += (cz - camera.position.z) * Math.min(1, 6 * dt);
        camera.lookAt(player.x + Math.sin(player.heading) * 7, 1, player.z + Math.cos(player.heading) * 7);

        // ---- Sounds ----
        const speedRatio = Math.min(Math.abs(player.speed) / myCar.topSpeed, 1.2);
        updateAudio(speedRatio, skidding, go && !player.finished);

        // ---- HUD — har 100ms update ----
        if (now - lastHudAt > 100) {
          lastHudAt = now;
          const all = [
            { name: "You", isPlayer: true, prog: player.progress },
            ...ais.map((a) => ({ name: a.name, isPlayer: false, prog: a.progress })),
          ].sort((a, b) => b.prog - a.prog);
          const pos = all.findIndex((r) => r.isPlayer) + 1;
          const lap = Math.min(LAPS, Math.floor(Math.max(0, player.progress) / PERIMETER) + 1);
          const nearHud = nearestOnTrack(player.x, player.z);
          setHud({
            speedKmh: Math.round(Math.abs(player.speed) * 3.2),
            lap,
            position: pos,
            totalRacers,
            timeMs: player.finished ? player.finishMs : raceMs,
            nitro: Math.round(player.nitro),
            offTrack: Math.abs(nearHud.off) > ROAD_HALF * (1 + OFF_TRACK_TOL),
            countdown,
            finished: player.finished,
          });
        }

        // ---- Finish — 1.5 second baad result screen ----
        if (player.finished && !resultSent && now - finishedAt > 1500) {
          resultSent = true;
          const all = [
            { name: "You", isPlayer: true, prog: player.progress, timeMs: player.finishMs },
            ...ais.map((a) => ({
              name: a.name,
              isPlayer: false,
              prog: a.progress,
              timeMs: null as number | null,
            })),
          ].sort((a, b) => b.prog - a.prog);
          const results: RacerResult[] = all.map((r, i) => {
            const gapSec = r.timeMs === null ? Math.max(0, (LAPS * PERIMETER - r.prog) / 40) : 0;
            return {
              name: r.name,
              isPlayer: r.isPlayer,
              position: i + 1,
              points: POINTS_BY_POS[Math.min(i, POINTS_BY_POS.length - 1)],
              gapText: i === 0 ? formatTime(r.timeMs ?? player.finishMs) : `+${gapSec.toFixed(1)}s`,
            };
          });
          const pPos = results.find((r) => r.isPlayer)?.position || totalRacers;
          onRaceFinishRef.current(results, pPos, player.finishMs);
        }

        renderer.render(scene, camera);
      };

      raf = requestAnimationFrame(tick);

      return () => {
        window.removeEventListener("resize", onResize);
      };
    };

    let cleanupResize: (() => void) | undefined;
    build().then((fn) => {
      cleanupResize = fn as unknown as (() => void) | undefined;
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      if (cleanupResize) cleanupResize();
      try {
        if (engineOsc) engineOsc.stop();
        if (engineOsc2) engineOsc2.stop();
        if (audioCtx) void audioCtx.close();
      } catch {
        // audio band karte waqt error ignore
      }
      if (renderer) {
        try {
          renderer.dispose();
        } catch {
          // ignore
        }
        if (renderer.domElement && renderer.domElement.parentElement === mount) {
          mount.removeChild(renderer.domElement);
        }
      }
      keysRef.current = { up: false, down: false, left: false, right: false, nitro: false };
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, raceId]);

  // ==========================================================================
  // RENDER
  // ==========================================================================
  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* ============ NAVBAR ============ */}
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
            <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
          </Link>
          <Link href="/track" className="flex items-center gap-1 font-semibold hover:text-amber-800">
            <ArrowLeft className="h-5 w-5" /> Back to Track
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        {/* ================= MENU SCREEN ================= */}
        {screen === "menu" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <Gamepad2 className="h-8 w-8 text-amber-800" />
              </span>
              <h1 className="mt-4 text-3xl font-extrabold">Abusum Racing</h1>
              <p className="mt-1 text-gray-600">
                3D car racing — order bante hue race karo, jeeto to 10% off!
              </p>
              <p className="mt-2 text-sm text-gray-500">
                Stylized low-poly 3D hai — achi-looking arcade racing, console jaisi
                ultra-realistic graphics nahi.
              </p>
              {savedReward === 10 && (
                <p className="mt-3 rounded-xl bg-green-100 p-3 font-bold text-green-700">
                  Aap ka reward: 10% off — bill pay karte waqt lagega.
                </p>
              )}
            </div>

            {/* ---- Car select ---- */}
            <h2 className="mt-8 flex items-center gap-2 text-xl font-bold">
              <Car className="h-6 w-6 text-amber-800" /> Apni car chuno
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {CARS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCarId(c.id)}
                  className={`rounded-2xl border-2 p-4 text-left shadow-sm ${
                    carId === c.id ? "border-amber-800 bg-amber-50" : "border-gray-200 bg-white hover:border-amber-300"
                  }`}
                >
                  <span className="flex items-center justify-between">
                    <span className="h-8 w-8 rounded-full border-2 border-white shadow" style={{ backgroundColor: c.color }} />
                    {carId === c.id && <Check className="h-5 w-5 text-amber-800" />}
                  </span>
                  <p className="mt-3 text-lg font-extrabold">{c.name}</p>
                  <p className="text-sm text-gray-500">{c.urdu}</p>
                  <p className="mt-1 text-xs text-gray-500">{c.desc}</p>
                  <div className="mt-3 space-y-2">
                    {(
                      [
                        ["Speed", c.stats.speed],
                        ["Acceleration", c.stats.accel],
                        ["Handling", c.stats.handling],
                        ["Nitro", c.stats.nitro],
                      ] as const
                    ).map(([label, val]) => (
                      <div key={label}>
                        <div className="flex justify-between text-xs font-bold text-gray-600">
                          <span>{label}</span>
                          <span>{val}</span>
                        </div>
                        <div className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                          <div className="h-full rounded-full bg-amber-800" style={{ width: `${val}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </button>
              ))}
            </div>

            {/* ---- Track select ---- */}
            <h2 className="mt-8 flex items-center gap-2 text-xl font-bold">
              <Flag className="h-6 w-6 text-amber-800" /> Track chuno
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {TRACKS.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTrackId(t.id)}
                    className={`rounded-2xl border-2 p-5 text-center shadow-sm ${
                      trackId === t.id ? "border-amber-800 bg-amber-50" : "border-gray-200 bg-white hover:border-amber-300"
                    }`}
                  >
                    <span
                      className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
                        t.id === "day" ? "bg-amber-100" : "bg-slate-800"
                      }`}
                    >
                      <Icon className={`h-7 w-7 ${t.id === "day" ? "text-amber-600" : "text-yellow-300"}`} />
                    </span>
                    <p className="mt-3 text-lg font-extrabold">{t.name}</p>
                    <p className="text-sm text-gray-500">{t.urdu}</p>
                    {trackId === t.id && (
                      <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-800 px-3 py-1 text-xs font-bold text-white">
                        <Check className="h-4 w-4" /> Selected
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            {/* ---- Difficulty select ---- */}
            <h2 className="mt-8 flex items-center gap-2 text-xl font-bold">
              <Gauge className="h-6 w-6 text-amber-800" /> Difficulty chuno
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDifficultyId(d.id)}
                  className={`rounded-2xl border-2 p-4 text-left shadow-sm ${
                    difficultyId === d.id ? "border-amber-800 bg-amber-50" : "border-gray-200 bg-white hover:border-amber-300"
                  }`}
                >
                  <span className="flex items-center justify-between">
                    <span className="text-lg font-extrabold">{d.name}</span>
                    {d.id === "champion" ? (
                      <Crown className="h-5 w-5 text-amber-500" />
                    ) : (
                      difficultyId === d.id && <Check className="h-5 w-5 text-amber-800" />
                    )}
                  </span>
                  <p className="mt-1 text-sm text-gray-500">{d.desc}</p>
                  <p className="mt-1 text-xs font-bold text-gray-600">{d.ai} AI opponents</p>
                </button>
              ))}
            </div>
            <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">
              10% off sirf Champion mode ki championship jeetne par milta hai — neeche
              wali difficulties par koi reward nahi.
            </p>

            {/* ---- Mode buttons ---- */}
            <div className="mt-6 space-y-3">
              <button
                onClick={startSingleRace}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-4 text-lg font-extrabold text-white hover:bg-amber-900"
              >
                <Play className="h-6 w-6" /> Single Race khelo — {car.name} · {difficulty.name}
              </button>
              <button
                onClick={startChampionship}
                className="flex w-full flex-col items-center gap-1 rounded-full border-2 border-amber-800 bg-white px-6 py-4 font-bold text-amber-800 hover:bg-amber-50"
              >
                <span className="flex items-center gap-2 text-lg">
                  <Trophy className="h-6 w-6" /> Championship — 3 Races
                </span>
                <span className="text-xs font-semibold text-amber-700">
                  3 races, alag tracks, points jama honge — Champion jeeto to 10% off!
                </span>
              </button>
              <button
                onClick={() => {
                  setChallengeCode("");
                  setLobbyMsg("");
                  setScreen("table");
                }}
                className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-gray-200 bg-white px-6 py-3 font-bold text-gray-700 hover:bg-gray-50"
              >
                <Users className="h-5 w-5" /> Table vs Table — dosri table ko challenge karo
              </button>
            </div>

            <p className="mt-6 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
              Controls: keyboard — arrows ya WASD se chalao, Shift se Nitro. Mobile par
              screen wale buttons use karo. 3 laps — finish line par race khatam.
            </p>
          </>
        )}

        {/* ================= TABLE VS TABLE SCREEN ================= */}
        {screen === "table" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <Users className="h-8 w-8 text-amber-800" />
              </span>
              <h1 className="mt-4 text-3xl font-extrabold">Table vs Table</h1>
              <p className="mt-1 text-gray-600">
                Dosri table ko racing challenge karo — Table {tableNum} se.
              </p>
            </div>

            <p className="mt-6 rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">
              Table vs Table live khelna Supabase ke baad live hoga — live race ke liye
              Supabase Realtime chahiye. Tab tak challenge code bana kar lobby me
              intezar kar sakte ho, lekin race abhi start nahi hogi.
            </p>

            {/* Challenge banao */}
            <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
              <h2 className="text-xl font-bold">Challenge banao</h2>
              <p className="mt-1 text-sm text-gray-500">
                Code banao aur dosri table ko batao — wo code daal kar join karegi.
              </p>
              {!challengeCode ? (
                <button
                  onClick={createChallenge}
                  className="mt-4 w-full rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
                >
                  Challenge code banao
                </button>
              ) : (
                <>
                  <p className="mt-4 text-sm font-bold text-gray-600">Aap ka challenge code:</p>
                  <p className="mt-1 text-4xl font-extrabold tracking-widest text-amber-800">{challengeCode}</p>
                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">
                    Lobby: Table {tableNum} intezar kar rahi hai — dosri table ke join
                    karne par yahan dikhega. Live race Supabase ke baad chalu hogi.
                  </p>
                  <button
                    onClick={createChallenge}
                    className="mt-4 w-full rounded-full border-2 border-amber-800 px-6 py-3 font-bold text-amber-800 hover:bg-amber-50"
                  >
                    Naya code banao
                  </button>
                </>
              )}
            </div>

            {/* Challenge join karo */}
            <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
              <h2 className="text-xl font-bold">Challenge join karo</h2>
              <p className="mt-1 text-sm text-gray-500">
                Dosri table ne code diya hai? Yahan daalo.
              </p>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Code — jaise K7Q2"
                maxLength={6}
                className="mt-4 w-full rounded-2xl border-2 border-gray-200 p-3 text-center text-lg font-bold tracking-widest outline-none focus:border-amber-800"
              />
              <input
                type="number"
                min={1}
                value={joinTable}
                onChange={(e) => setJoinTable(e.target.value)}
                placeholder="Challenge wali table — jaise 7"
                className="mt-3 w-full rounded-2xl border-2 border-gray-200 p-3 text-center outline-none focus:border-amber-800"
              />
              <button
                onClick={joinChallenge}
                disabled={!joinCode.trim() || !joinTable || parseInt(joinTable, 10) <= 0 || parseInt(joinTable, 10) === tableNum}
                className={`mt-4 w-full rounded-full px-6 py-3 font-bold text-white ${
                  !joinCode.trim() || !joinTable || parseInt(joinTable, 10) <= 0 || parseInt(joinTable, 10) === tableNum
                    ? "cursor-not-allowed bg-gray-300"
                    : "bg-amber-800 hover:bg-amber-900"
                }`}
              >
                Join karo
              </button>
              {parseInt(joinTable, 10) === tableNum && (
                <p className="mt-2 text-sm text-gray-500">Apni hi table ko join nahi kar sakte.</p>
              )}
              {lobbyMsg && (
                <p className="mt-3 rounded-xl bg-green-100 p-3 font-bold text-green-700">{lobbyMsg}</p>
              )}
              <p className="mt-3 text-sm text-gray-500">
                Live race Supabase ke baad chalu hogi — tab tak solo race khelo, wo
                poori chalti hai!
              </p>
            </div>

            <button
              onClick={() => setScreen("menu")}
              className="mt-6 w-full rounded-full border-2 border-gray-200 px-6 py-3 font-bold text-gray-600 hover:bg-gray-50"
            >
              Wapas
            </button>
            <button
              onClick={startSingleRace}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
            >
              <User className="h-5 w-5" /> Tab tak akele khelo
            </button>
          </>
        )}

        {/* ================= RACE SCREEN ================= */}
        {screen === "race" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-4 text-center shadow-sm">
              <h1 className="flex items-center justify-center gap-2 text-2xl font-extrabold">
                <Flag className="h-6 w-6 text-amber-800" /> Abusum Racing
              </h1>
            </div>

            {/* HUD — lap timer, position, speed */}
            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Timer className="h-4 w-4" /> Time
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums">{formatTime(hud.timeMs)}</p>
              </div>
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Medal className="h-4 w-4" /> Position
                </p>
                <p className="mt-1 text-lg font-extrabold text-amber-800">
                  {ordinal(hud.position)} <span className="text-sm text-gray-500">/ {hud.totalRacers}</span>
                </p>
              </div>
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Flag className="h-4 w-4" /> Lap
                </p>
                <p className="mt-1 text-lg font-extrabold">
                  {hud.lap} <span className="text-sm text-gray-500">/ {LAPS}</span>
                </p>
              </div>
              <div className="rounded-2xl bg-amber-50 p-3 shadow-sm ring-2 ring-amber-200">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Gauge className="h-4 w-4" /> Speed
                </p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums text-amber-800">{hud.speedKmh}</p>
                <p className="text-xs font-bold text-gray-500">km/h</p>
              </div>
            </div>

            {/* 3D canvas */}
            <div className="relative mt-4 overflow-hidden rounded-2xl bg-black shadow-md">
              <div ref={mountRef} className="h-[52vh] w-full" />
              {/* Countdown overlay */}
              {hud.countdown && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="text-7xl font-extrabold text-white drop-shadow-lg">{hud.countdown}</span>
                </div>
              )}
              {/* Finish overlay */}
              {hud.finished && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="rounded-2xl bg-black/60 px-6 py-3 text-3xl font-extrabold text-white">
                    Finish!
                  </span>
                </div>
              )}
              {hud.offTrack && !hud.finished && (
                <>
                  <p className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-red-600 px-4 py-1 text-sm font-bold text-white">
                    Ghaas par ho — slow! Track par wapas aao
                  </p>
                  <button
                    onClick={resetToTrack}
                    className="absolute left-1/2 top-12 -translate-x-1/2 rounded-full bg-amber-800 px-5 py-2 text-sm font-bold text-white shadow-lg hover:bg-amber-900"
                  >
                    Track par wapas
                  </button>
                </>
              )}
              {/* Nitro meter — canvas ke andar, neeche left (chhota) */}
              <div className="pointer-events-none absolute bottom-3 left-3 rounded-2xl bg-black/60 px-3 py-2 text-white">
                <p className="flex items-center gap-1 text-[11px] font-bold">
                  <Zap className="h-3.5 w-3.5 text-amber-400" /> NITRO
                </p>
                <div className="mt-1 h-2 w-24 overflow-hidden rounded-full bg-white/25">
                  <div className="h-full rounded-full bg-amber-700" style={{ width: `${hud.nitro}%` }} />
                </div>
              </div>
              {/* Big speed — bara, saaf speed number (canvas par) */}
              <div className="pointer-events-none absolute bottom-3 right-3 rounded-2xl bg-black/60 px-4 py-2 text-right text-white">
                <p className="text-4xl font-extrabold tabular-nums leading-none">{hud.speedKmh}</p>
                <p className="mt-1 text-xs font-bold tracking-widest">km/h</p>
              </div>
            </div>

            {/* Touch controls — mobile */}
            <div className="mt-4 flex items-end justify-between gap-4">
              <div className="flex gap-3">
                <button
                  aria-label="Left"
                  onPointerDown={() => touchBtn("left", true)}
                  onPointerUp={() => touchBtn("left", false)}
                  onPointerLeave={() => touchBtn("left", false)}
                  onPointerCancel={() => touchBtn("left", false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="flex h-16 w-16 touch-none items-center justify-center rounded-full bg-gray-900 text-white shadow-md active:bg-amber-800"
                >
                  <ChevronLeft className="h-8 w-8" />
                </button>
                <button
                  aria-label="Right"
                  onPointerDown={() => touchBtn("right", true)}
                  onPointerUp={() => touchBtn("right", false)}
                  onPointerLeave={() => touchBtn("right", false)}
                  onPointerCancel={() => touchBtn("right", false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="flex h-16 w-16 touch-none items-center justify-center rounded-full bg-gray-900 text-white shadow-md active:bg-amber-800"
                >
                  <ChevronRight className="h-8 w-8" />
                </button>
              </div>
              <div className="flex items-end gap-3">
                <button
                  aria-label="Nitro"
                  onPointerDown={() => touchBtn("nitro", true)}
                  onPointerUp={() => touchBtn("nitro", false)}
                  onPointerLeave={() => touchBtn("nitro", false)}
                  onPointerCancel={() => touchBtn("nitro", false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full bg-amber-500 text-white shadow-md active:bg-amber-800"
                >
                  <Zap className="h-6 w-6" />
                  <span className="text-[10px] font-bold">NITRO</span>
                </button>
                <button
                  aria-label="Brake"
                  onPointerDown={() => touchBtn("down", true)}
                  onPointerUp={() => touchBtn("down", false)}
                  onPointerLeave={() => touchBtn("down", false)}
                  onPointerCancel={() => touchBtn("down", false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="flex h-16 w-16 touch-none items-center justify-center rounded-full bg-red-600 text-white shadow-md active:bg-red-700"
                >
                  <ChevronDown className="h-8 w-8" />
                </button>
                <button
                  aria-label="Accelerate"
                  onPointerDown={() => touchBtn("up", true)}
                  onPointerUp={() => touchBtn("up", false)}
                  onPointerLeave={() => touchBtn("up", false)}
                  onPointerCancel={() => touchBtn("up", false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="flex h-20 w-20 touch-none items-center justify-center rounded-full bg-green-600 text-white shadow-md active:bg-green-700"
                >
                  <ChevronUp className="h-10 w-10" />
                </button>
              </div>
            </div>
            <p className="mt-3 text-center text-sm text-gray-500">
              Keyboard: arrows / WASD — chalao · Shift — Nitro · Mobile: screen wale buttons
            </p>

            <div className="mt-4 flex gap-3">
              <button
                onClick={() => setMuted((m) => !m)}
                className="flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-gray-200 px-4 py-2 font-bold text-gray-600 hover:bg-gray-50"
              >
                {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                {muted ? "Sound band hai" : "Sound chal rahi hai"}
              </button>
              <button
                onClick={() => setScreen("menu")}
                className="flex-1 rounded-full border-2 border-red-200 px-4 py-2 font-bold text-red-600 hover:bg-red-50"
              >
                Race chhodo
              </button>
            </div>
          </>
        )}

        {/* ================= RESULT SCREEN (har race ke baad) ================= */}
        {screen === "result" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <Flag className="h-8 w-8 text-amber-800" />
              </span>
              <h1 className="mt-4 text-3xl font-extrabold">
                {playerPosition === 1 ? "Jeet gaye!" : `${ordinal(playerPosition)} place!`}
              </h1>
              <p className="mt-1 text-gray-600">
                {raceLabel} · Aap ka time: {formatTime(playerRaceTime)}
              </p>
            </div>

            <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
              <h2 className="text-xl font-bold">Race Result</h2>
              <ul className="mt-4 space-y-2">
                {lastResult.map((r) => (
                  <li
                    key={r.name}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3 ${
                      r.isPlayer ? "bg-amber-100 font-extrabold" : "bg-gray-50"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-10 font-extrabold">{ordinal(r.position)}</span>
                      {r.position === 1 && <Trophy className="h-5 w-5 text-amber-500" />}
                      <span>{r.isPlayer ? "You" : r.name}</span>
                    </span>
                    <span className="flex items-center gap-3 text-sm">
                      <span className="font-bold text-gray-500">{r.gapText}</span>
                      <span className="rounded-full bg-amber-800 px-2 py-0.5 font-bold text-white">
                        +{r.points} pts
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              {isChampMode && (
                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-center text-sm font-bold text-amber-900">
                  Championship: Race {champRef.current.raceNumber} / 3 — points jama ho rahe hain!
                </p>
              )}
              {!isChampMode && (
                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-center text-sm font-semibold text-amber-800">
                  10% off sirf Championship mode me Champion jeetne par milta hai — Single
                  Race par koi reward nahi.
                </p>
              )}
            </div>

            <div className="mt-6 space-y-3">
              {isChampMode && champRef.current.raceNumber < 3 && (
                <button
                  onClick={nextChampRace}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-4 text-lg font-extrabold text-white hover:bg-amber-900"
                >
                  <Play className="h-6 w-6" /> Agli race — Race {champRef.current.raceNumber + 1}
                </button>
              )}
              <button
                onClick={replayRace}
                className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-6 py-3 font-bold text-amber-800 hover:bg-amber-50"
              >
                <RotateCcw className="h-5 w-5" /> Ye race dobara khelo
              </button>
              <button
                onClick={() => setScreen("menu")}
                className="w-full rounded-full border-2 border-gray-200 px-6 py-3 font-bold text-gray-600 hover:bg-gray-50"
              >
                Menu par wapas
              </button>
            </div>
          </>
        )}

        {/* ================= STANDINGS SCREEN (championship khatam) ================= */}
        {screen === "standings" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <Trophy className="h-8 w-8 text-amber-800" />
              </span>
              <h1 className="mt-4 text-3xl font-extrabold">Championship khatam!</h1>
              <p className="mt-1 text-gray-600">
                3 races · {difficulty.name} mode · Final standings
              </p>
            </div>

            {/* Reward — SIRF Champion mode jeetne par */}
            {champWon ? (
              <div className="mt-6 rounded-2xl bg-green-50 p-6 text-center shadow-md">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                  <Sparkles className="h-9 w-9 text-green-600" />
                </span>
                <h2 className="mt-3 text-2xl font-extrabold text-green-800">Congratulations!</h2>
                <p className="mt-1 text-lg font-bold text-green-700">10% off lag gaya!</p>
                <p className="mt-2 text-sm text-gray-600">
                  Aap ne Champion mode ki championship jeet li — 3 races me sab se zyada
                  points! Discount payment page par bhi lagega — Pay Bill dabao.
                </p>
                <Link
                  href={`/payment?table=${tableNum}`}
                  className="mt-4 flex items-center justify-center gap-2 rounded-full bg-green-600 px-6 py-3 font-bold text-white hover:bg-green-700"
                >
                  Pay Bill — 10% off ke sath
                </Link>
              </div>
            ) : (
              <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
                <h2 className="text-xl font-bold">
                  {standings[0]?.isPlayer
                    ? "Aap jeet gaye — lekin reward nahi!"
                    : `${standings[0]?.name || "Koi aur"} jeet gaya`}
                </h2>
                <p className="mt-2 text-sm text-gray-600">
                  10% off sirf Champion mode ki championship jeetne par milta hai.
                  {difficultyId !== "champion"
                    ? " Aap ne Champion mode nahi khela tha — agla dafa Champion mode chuno aur 1st aao!"
                    : " Dobara try karo — 1st aao to 10% off milega!"}
                </p>
              </div>
            )}

            <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
              <h2 className="text-xl font-bold">Final Standings — Points</h2>
              <ul className="mt-4 space-y-2">
                {standings.map((s, i) => (
                  <li
                    key={s.name}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3 ${
                      s.isPlayer ? "bg-amber-100 font-extrabold" : "bg-gray-50"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-10 font-extrabold">{ordinal(i + 1)}</span>
                      {i === 0 && <Crown className="h-5 w-5 text-amber-500" />}
                      <span>{s.isPlayer ? "You" : s.name}</span>
                    </span>
                    <span className="rounded-full bg-amber-800 px-3 py-0.5 font-bold text-white">
                      {s.points} pts
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 space-y-3">
              <button
                onClick={startChampionship}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-4 text-lg font-extrabold text-white hover:bg-amber-900"
              >
                <RotateCcw className="h-5 w-5" /> Championship dobara khelo
              </button>
              <button
                onClick={() => setScreen("menu")}
                className="w-full rounded-full border-2 border-gray-200 px-6 py-3 font-bold text-gray-600 hover:bg-gray-50"
              >
                Menu par wapas
              </button>
            </div>
          </>
        )}

        <Link
          href="/track"
          className="mt-6 block rounded-full bg-amber-800 px-6 py-3 text-center font-semibold text-white hover:bg-amber-900"
        >
          Back to Track
        </Link>
      </main>
    </div>
  );
}
