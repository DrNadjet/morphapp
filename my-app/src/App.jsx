import { useState, useEffect, useRef, useCallback } from "react";

/* ================================================================
   CONSTANTES
================================================================ */
const ROWS = 20, COLS = 20, CELL = 26;
const W = COLS * CELL, H = ROWS * CELL;

const C = {
  bg:     "#0d1018",
  panel:  "#131720",
  card:   "#191e2c",
  border: "#242c40",
  blue:   "#4f8ef7",
  green:  "#3ecf8e",
  red:    "#e05c7a",
  gold:   "#f5c842",
  muted:  "#6a7898",
  text:   "#cdd4ee",
  white:  "#ffffff",
  cell0:  "#0f121e",
};

/* ================================================================
   HELPERS
================================================================ */
const mkGrid = () => Array.from({ length: ROWS }, () => Array(COLS).fill(false));
const cpGrid = g  => g.map(r => [...r]);
const wCount = g  => g.flat().filter(Boolean).length;

function buildPreset(shape, size) {
  const h = Math.floor(size / 2);
  const mat = Array.from({ length: size }, () => Array(size).fill(false));
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      const dr = r - h, dc = c - h;
      if      (shape === "square") mat[r][c] = true;
      else if (shape === "cross")  mat[r][c] = (r === h || c === h);
      else if (shape === "disk")   mat[r][c] = (Math.hypot(dr, dc) <= h + 0.4);
    }
  return { mat, oR: h, oC: h, size };
}

function evalOne(row, col, src, se, mode) {
  const { mat, oR, oC, size } = se;
  if (mode === "dilation") {
    for (let dr = 0; dr < size; dr++)
      for (let dc = 0; dc < size; dc++) {
        if (!mat[dr][dc]) continue;
        const r2 = row + (dr - oR), c2 = col + (dc - oC);
        if (r2 < 0 || r2 >= ROWS || c2 < 0 || c2 >= COLS) continue;
        if (src[r2][c2]) return true;
      }
    return false;
  } else {
    for (let dr = 0; dr < size; dr++)
      for (let dc = 0; dc < size; dc++) {
        if (!mat[dr][dc]) continue;
        const r2 = row + (dr - oR), c2 = col + (dc - oC);
        if (r2 < 0 || r2 >= ROWS || c2 < 0 || c2 >= COLS) return false;
        if (!src[r2][c2]) return false;
      }
    return true;
  }
}

function computeFull(src, se, mode) {
  const out = mkGrid();
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      out[r][c] = evalOne(r, c, src, se, mode);
  return out;
}

function getPatternGrid(type) {
  const g = mkGrid();
  if (type === "rect") {
    for (let r = 3; r <= 8;  r++) for (let c = 2; c <= 9;  c++) g[r][c] = true;
    for (let r = 11; r <= 17; r++) for (let c = 8; c <= 17; c++) g[r][c] = true;
    g[1][15] = g[1][16] = g[2][15] = true;
  } else if (type === "circle") {
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (Math.hypot(r - 9, c - 9) <= 5) g[r][c] = true;
  } else if (type === "letter") {
    // Lettre H
    for (let r = 3; r <= 14; r++) { g[r][4] = true; g[r][11] = true; }
    for (let c = 4; c <= 11; c++) g[8][c] = true;
  }
  return g;
}

/* ================================================================
   CANVAS — grille unique avec overlay
================================================================ */
function GridCanvas({ grid, overlay, onMouse }) {
  const ref = useRef(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, W, H);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = c * CELL, y = r * CELL;

        // Fond pixel
        ctx.fillStyle = grid[r][c] ? C.white : C.cell0;
        ctx.fillRect(x, y, CELL, CELL);

        // Overlay (ES, highlights)
        const ov = overlay && overlay[r * COLS + c];
        if (ov) { ctx.fillStyle = ov; ctx.fillRect(x, y, CELL, CELL); }

        // Bordure de la cellule
        ctx.strokeStyle = "#1a1f30";
        ctx.lineWidth = 0.5;
        ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
      }
    }
  }, [grid, overlay]);

  function getRC(e) {
    const rect = ref.current.getBoundingClientRect();
    return {
      r: Math.floor((e.clientY - rect.top)  / CELL),
      c: Math.floor((e.clientX - rect.left) / CELL),
    };
  }
  const inBounds = p => p.r >= 0 && p.r < ROWS && p.c >= 0 && p.c < COLS;

  return (
    <canvas
      ref={ref}
      width={W} height={H}
      style={{
        display: "block",
        border: `2px solid ${C.border}`,
        borderRadius: 5,
        cursor: "crosshair",
        boxShadow: "0 4px 24px rgba(0,0,0,0.5)",
      }}
      onMouseDown ={e => { const p = getRC(e); if (inBounds(p) && onMouse) onMouse("down",  p, e); }}
      onMouseMove ={e => { const p = getRC(e); if (inBounds(p) && onMouse) onMouse("move",  p, e); }}
      onMouseUp   ={e => { if (onMouse) onMouse("up",    null, e); }}
      onMouseLeave={e => { if (onMouse) onMouse("leave", null, e); }}
    />
  );
}

/* ================================================================
   MINI-GRILLE ES (éditeur personnalisé)
================================================================ */
function SEGrid({ mat, oR, oC, onToggle, onOrigin }) {
  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: `repeat(${mat.length}, 22px)`,
      gap: 2, margin: "6px 0",
    }}>
      {mat.map((row, r) => row.map((v, c) => {
        const isO = r === oR && c === oC;
        return (
          <div
            key={`${r}-${c}`}
            title={isO ? "Centre ★" : "Gauche: activer | Droit: définir centre"}
            onMouseDown={e => {
              e.preventDefault();
              if (e.button === 2) onOrigin(r, c);
              else onToggle(r, c);
            }}
            onContextMenu={e => e.preventDefault()}
            style={{
              width: 22, height: 22, borderRadius: 3, cursor: "pointer",
              border: isO ? `2px solid ${C.gold}` : `1px solid ${C.border}`,
              background: v ? (isO ? C.gold : C.blue) : C.cell0,
              transition: "background 0.1s", boxSizing: "border-box",
            }}
          />
        );
      }))}
    </div>
  );
}

/* ================================================================
   APPLICATION PRINCIPALE
================================================================ */
export default function App() {

  /* ─── GRILLE PRINCIPALE (une seule) ─── */
  const [grid,    setGrid]   = useState(() => getPatternGrid("rect"));
  const [backup,  setBackup] = useState(null);   // pour Annuler

  /* ─── MODE ─── */
  const [mode, setMode] = useState("dilation");

  /* ─── OUTIL DESSIN ─── */
  const [tool,  setTool]  = useState("brush");
  const [bSize, setBSize] = useState(1);
  const drawing = useRef(false);

  /* ─── ES PRÉDÉFINI ─── */
  const [preShape, setPreShape] = useState("cross");
  const [preSize,  setPreSize]  = useState(3);

  /* ─── ES ÉDITEUR PERSONNALISÉ ─── */
  const [editSz,  setEditSz]  = useState(5);
  const [editMat, setEditMat] = useState(() => buildPreset("cross", 5).mat);
  const [editOR,  setEditOR]  = useState(2);
  const [editOC,  setEditOC]  = useState(2);

  /* ─── ES ACTIF ─── */
  const [seActive, setSeActive] = useState(() => buildPreset("cross", 3));
  const [seName,   setSeName]   = useState("Croix 3×3");

  /* ─── ANIMATION ─── */
  const [animating, setAnimating] = useState(false);
  const [animPct,   setAnimPct]   = useState(0);
  const [speed,     setSpeed]     = useState(5);
  const animRef = useRef(null);

  /* ─── MODE MANUEL (étape par étape) ─── */
  const stepState = useRef({ active: false, src: null, dest: null, queue: [], idx: 0 });

  /* ─── OVERLAY (ES survolé en temps réel) ─── */
  const [overlay,  setOverlay]  = useState(null);
  const [condInfo, setCondInfo] = useState(null);

  /* ─── STATS ─── */
  const [stats, setStats] = useState(null);

  /* ─── LOG ─── */
  const [logs, setLogs] = useState(["✅ Prêt — dessinez et appliquez une opération."]);
  const logRef = useRef(null);
  const addLog = useCallback(msg => {
    setLogs(l => [...l.slice(-80), msg]);
    setTimeout(() => { if (logRef.current) logRef.current.scrollTop = 99999; }, 30);
  }, []);

  /* ─── ref stable de grid pour l'overlay ─── */
  const gridRef = useRef(grid);
  useEffect(() => { gridRef.current = grid; }, [grid]);

  /* ─── ref stable de seActive pour l'animation ─── */
  const seRef = useRef(seActive);
  useEffect(() => { seRef.current = seActive; }, [seActive]);

  /* ================================================================
     DESSIN
  ================================================================ */
  function paint(r, c, val) {
    const h = Math.floor(bSize / 2);
    setGrid(g => {
      const n = cpGrid(g);
      for (let dr = -h; dr <= h; dr++)
        for (let dc = -h; dc <= h; dc++) {
          const r2 = r + dr, c2 = c + dc;
          if (r2 >= 0 && r2 < ROWS && c2 >= 0 && c2 < COLS) n[r2][c2] = val;
        }
      return n;
    });
  }

  /* ================================================================
     OVERLAY — visualisation ES au survol
     Colorie les pixels sous l'ES selon leur rôle dans la décision
  ================================================================ */
  function buildOverlay(r, c, src) {
    const ov = new Array(ROWS * COLS).fill(null);
    const { mat, oR, oC, size } = seRef.current;
    let condOk = (mode === "erosion"); // erosion part de true, dilation de false
    let wCnt = 0;

    for (let dr = 0; dr < size; dr++) {
      for (let dc = 0; dc < size; dc++) {
        if (!mat[dr][dc]) continue;
        const r2 = r + (dr - oR), c2 = c + (dc - oC);
        if (r2 < 0 || r2 >= ROWS || c2 < 0 || c2 >= COLS) continue;
        const isCenter = (dr === oR && dc === oC);
        const idx = r2 * COLS + c2;
        const v = src[r2][c2];

        if (isCenter) {
          ov[idx] = "rgba(245,200,66,0.82)";
        } else if (mode === "dilation") {
          ov[idx] = v ? "rgba(62,207,142,0.52)" : "rgba(79,142,247,0.22)";
          if (v) { condOk = true; wCnt++; }
        } else {
          ov[idx] = v ? "rgba(62,207,142,0.42)" : "rgba(224,92,122,0.68)";
          if (!v) condOk = false; else wCnt++;
        }
      }
    }

    setOverlay(ov);
    setCondInfo({ r, c, condOk, wCnt });
  }

  /* ================================================================
     ÉVÉNEMENTS SOURIS — grille principale
  ================================================================ */
  function handleMouse(type, pos, e) {
    if (type === "down") {
      drawing.current = true;
      paint(pos.r, pos.c, tool !== "eraser");
    } else if (type === "move") {
      buildOverlay(pos.r, pos.c, gridRef.current);
      if (drawing.current) paint(pos.r, pos.c, tool !== "eraser");
    } else if (type === "up") {
      drawing.current = false;
    } else if (type === "leave") {
      drawing.current = false;
      setOverlay(null);
      setCondInfo(null);
    }
  }

  /* ================================================================
     ⚡ APPLIQUER INSTANTANÉ
     → calcule le résultat et l'applique directement sur la grille
  ================================================================ */
  function applyFull() {
    stopAnim();
    resetManual();
    const src = cpGrid(grid);
    setBackup(src);                        // sauvegarde pour annuler
    const res = computeFull(src, seActive, mode);
    const b = wCount(src), a = wCount(res);
    setGrid(res);                           // ← modifie la grille principale
    setStats({ b, a });
    addLog(`⚡ ${mode === "dilation" ? "Dilatation" : "Érosion"} appliquée : ${b}→${a} (Δ${a - b >= 0 ? "+" : ""}${a - b})`);
  }

  /* ================================================================
     ▶ ANIMATION — parcourt chaque pixel et modifie la grille en direct
  ================================================================ */
  function startAnim() {
    if (animating) { stopAnim(); return; }
    stopAnim();
    resetManual();

    const src  = cpGrid(grid);  // source figée
    const dest = mkGrid();      // résultat construit progressivement
    const queue = [];
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        queue.push([r, c]);

    setBackup(src);
    setAnimating(true);
    const bef   = wCount(src);
    const delay = Math.max(4, 200 - speed * 18);
    let idx = 0;

    function step() {
      if (idx >= queue.length) {
        // Animation terminée
        setGrid(cpGrid(dest));
        setAnimating(false);
        setAnimPct(0);
        setOverlay(null);
        setStats({ b: bef, a: wCount(dest) });
        addLog(`✅ Animation terminée : ${bef} → ${wCount(dest)} pixels blancs`);
        return;
      }

      const [r, c] = queue[idx];
      dest[r][c] = evalOne(r, c, src, seRef.current, mode);

      // ← Mise à jour DIRECTE de la grille principale
      setGrid(cpGrid(dest));

      // Overlay ES à la position courante
      const ov = new Array(ROWS * COLS).fill(null);
      const { mat, oR, oC, size } = seRef.current;
      for (let dr = 0; dr < size; dr++)
        for (let dc = 0; dc < size; dc++) {
          if (!mat[dr][dc]) continue;
          const r2 = r + (dr - oR), c2 = c + (dc - oC);
          if (r2 < 0 || r2 >= ROWS || c2 < 0 || c2 >= COLS) continue;
          const isC = (dr === oR && dc === oC);
          const v = src[r2][c2];
          ov[r2 * COLS + c2] = isC
            ? "rgba(245,200,66,0.78)"
            : mode === "dilation"
              ? (v ? "rgba(62,207,142,0.5)" : "rgba(79,142,247,0.22)")
              : (v ? "rgba(62,207,142,0.42)" : "rgba(224,92,122,0.65)");
        }
      setOverlay(ov);
      setAnimPct(Math.round(idx / queue.length * 100));

      idx++;
      animRef.current = setTimeout(step, delay);
    }

    animRef.current = setTimeout(step, delay);
  }

  function stopAnim() {
    if (animRef.current) clearTimeout(animRef.current);
    setAnimating(false);
    setAnimPct(0);
  }

  /* ================================================================
     👆 MODE MANUEL — une étape par clic
  ================================================================ */
  function stepManual() {
    const s = stepState.current;

    if (!s.active) {
      // Initialisation
      s.src   = cpGrid(grid);
      s.dest  = mkGrid();
      s.queue = [];
      s.idx   = 0;
      s.active = true;
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          s.queue.push([r, c]);
      setBackup(cpGrid(grid));
      // Effacer la grille pour montrer la construction
      setGrid(mkGrid());
      addLog("👆 Mode manuel démarré — cliquez à nouveau sur Étape pour avancer");
      return;
    }

    if (s.idx >= s.queue.length) {
      setStats({ b: wCount(s.src), a: wCount(s.dest) });
      addLog(`✅ Manuel terminé : ${wCount(s.dest)} pixels blancs`);
      s.active = false;
      s.idx = 0;
      return;
    }

    const [r, c] = s.queue[s.idx];
    s.dest[r][c] = evalOne(r, c, s.src, seActive, mode);

    // ← Mise à jour directe sur la grille principale
    setGrid(cpGrid(s.dest));

    // Overlay de position
    const ov = new Array(ROWS * COLS).fill(null);
    const { mat, oR, oC, size } = seActive;
    for (let dr = 0; dr < size; dr++)
      for (let dc = 0; dc < size; dc++) {
        if (!mat[dr][dc]) continue;
        const r2 = r + (dr - oR), c2 = c + (dc - oC);
        if (r2 < 0 || r2 >= ROWS || c2 < 0 || c2 >= COLS) continue;
        const isC = (dr === oR && dc === oC);
        const v = s.src[r2][c2];
        ov[r2 * COLS + c2] = isC
          ? "rgba(245,200,66,0.78)"
          : mode === "dilation"
            ? (v ? "rgba(62,207,142,0.5)" : "rgba(79,142,247,0.22)")
            : (v ? "rgba(62,207,142,0.42)" : "rgba(224,92,122,0.65)");
      }
    setOverlay(ov);

    addLog(`  Pixel (${r},${c}) → ${s.dest[r][c] ? "■ blanc" : "□ noir"}  [${s.idx + 1}/${ROWS * COLS}]`);
    s.idx++;
  }

  function resetManual() {
    const s = stepState.current;
    s.active = false; s.idx = 0;
  }

  /* ================================================================
     OPÉRATIONS COMPOSÉES
  ================================================================ */
  function applyOpening() {
    stopAnim(); resetManual();
    setBackup(cpGrid(grid));
    const res = computeFull(computeFull(grid, seActive, "erosion"), seActive, "dilation");
    const b = wCount(grid);
    setGrid(res);
    setStats({ b, a: wCount(res) });
    addLog(`◦ Ouverture (I∘E) : ${b} → ${wCount(res)}`);
  }

  function applyClosing() {
    stopAnim(); resetManual();
    setBackup(cpGrid(grid));
    const res = computeFull(computeFull(grid, seActive, "dilation"), seActive, "erosion");
    const b = wCount(grid);
    setGrid(res);
    setStats({ b, a: wCount(res) });
    addLog(`• Fermeture (I•E) : ${b} → ${wCount(res)}`);
  }

  function applyContours() {
    stopAnim(); resetManual();
    setBackup(cpGrid(grid));
    const dil = computeFull(grid, seActive, "dilation");
    const ero = computeFull(grid, seActive, "erosion");
    const res = mkGrid();
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        res[r][c] = dil[r][c] !== ero[r][c];
    setGrid(res);
    setStats({ b: wCount(grid), a: wCount(res) });
    addLog(`∂ Contours : ${wCount(res)} pixels`);
  }

  /* ================================================================
     GESTION ES
  ================================================================ */
  function activatePreset() {
    const se = buildPreset(preShape, preSize);
    setSeActive(se);
    seRef.current = se;
    const names = { cross: "Croix", square: "Carré", disk: "Disque" };
    setSeName(`${names[preShape]} ${preSize}×${preSize}`);
    addLog(`ES: ${names[preShape]} ${preSize}×${preSize}`);
  }

  function activateCustom() {
    const se = { mat: editMat.map(r => [...r]), oR: editOR, oC: editOC, size: editSz };
    setSeActive(se);
    seRef.current = se;
    const n = editMat.flat().filter(Boolean).length;
    setSeName(`Personnalisé ${editSz}×${editSz}`);
    addLog(`✔ ES personnalisé activé — ${n} pixels actifs, centre(${editOR},${editOC})`);
  }

  function resizeEditor(sz) {
    setEditSz(sz);
    const h = Math.floor(sz / 2);
    setEditMat(buildPreset("cross", sz).mat);
    setEditOR(h); setEditOC(h);
  }

  /* ================================================================
     STYLES
  ================================================================ */
  const btn = (active, color = C.blue) => ({
    background: active ? `${color}22` : C.card,
    color: active ? color : C.text,
    border: `1px solid ${active ? color : C.border}`,
    borderRadius: 4, padding: "5px 10px", fontSize: 11,
    cursor: "pointer", fontFamily: "inherit",
    fontWeight: active ? 700 : 400,
    transition: "all 0.12s", whiteSpace: "nowrap",
  });

  const sel = {
    background: C.bg, color: C.text, border: `1px solid ${C.border}`,
    borderRadius: 4, padding: "4px 6px", fontSize: 11,
    outline: "none", fontFamily: "inherit", cursor: "pointer",
  };

  const ibox = {
    background: C.bg, border: `1px solid ${C.border}`,
    borderRadius: 5, padding: "8px 10px",
    fontFamily: "monospace", fontSize: 10, lineHeight: 1.9,
  };

  const sideSec = { padding: "10px 12px", borderBottom: `1px solid ${C.border}` };
  const sideT   = { fontSize: 9, fontWeight: 700, textTransform: "uppercase",
    letterSpacing: 1, color: C.muted, marginBottom: 7 };

  const diff = stats ? stats.a - stats.b : null;

  /* ================================================================
     RENDU
  ================================================================ */
  return (
    <div style={{
      background: C.bg, color: C.text,
      fontFamily: "'Segoe UI', sans-serif", fontSize: 12,
      height: "100vh", display: "flex", flexDirection: "column",
      overflow: "hidden", userSelect: "none",
    }}>

      {/* ══════════ HEADER ══════════ */}
      <div style={{
        background: C.panel, borderBottom: `1px solid ${C.border}`,
        padding: "7px 16px", display: "flex", alignItems: "center",
        gap: 12, flexShrink: 0,
      }}>
        <span style={{ fontSize: 15, fontWeight: 700, color: C.blue }}>
          🔬 Morphologie Mathématique
        </span>
        <span style={{ fontSize: 10, color: C.muted, fontFamily: "monospace" }}>
          Visualisation interactive
        </span>
        <div style={{
          marginLeft: "auto", fontFamily: "monospace", fontSize: 11, color: C.gold,
          background: "rgba(245,200,66,0.08)", border: "1px solid rgba(245,200,66,0.25)",
          borderRadius: 4, padding: "3px 10px",
        }}>
          {mode === "dilation" ? "I ⊕ E = { x | Eₓ ∩ I ≠ ∅ }" : "I ⊖ E = { x | Eₓ ⊆ I }"}
        </div>
      </div>

      {/* ══════════ TOOLBAR ══════════ */}
      <div style={{
        background: C.panel, borderBottom: `1px solid ${C.border}`,
        padding: "6px 14px", display: "flex", alignItems: "center",
        gap: 6, flexWrap: "wrap", flexShrink: 0,
      }}>

        {/* Opération */}
        <span style={{ fontSize: 9, color: C.muted, textTransform: "uppercase", letterSpacing: 1 }}>Opération</span>
        <button style={btn(mode === "dilation", C.green)} onClick={() => { setMode("dilation"); }}>⊕ Dilatation</button>
        <button style={btn(mode === "erosion",  C.red)}   onClick={() => { setMode("erosion");  }}>⊖ Érosion</button>

        <div style={{ width: 1, height: 22, background: C.border, margin: "0 2px" }} />

        {/* Actions morpho */}
        <button
          style={{ ...btn(false), background: C.blue, color: "#fff", border: "none", fontWeight: 700 }}
          onClick={applyFull}
          title="Applique l'opération sur la grille instantanément"
        >⚡ Appliquer</button>

        <button style={btn(animating, C.blue)} onClick={startAnim}
          title="Animation pixel par pixel sur la grille">
          {animating ? "⏹ Stop" : "▶ Animer"}
        </button>

        <button style={btn(false)} onClick={stepManual}
          title="Avancer d'un pixel à la fois">👆 Étape</button>

        <button style={btn(false)} onClick={() => {
          stopAnim(); resetManual();
          if (backup) { setGrid(cpGrid(backup)); setOverlay(null); addLog("↩ Annulé"); }
        }} title="Annuler la dernière opération">↩ Annuler</button>

        {/* Vitesse */}
        <span style={{ fontSize: 9, color: C.muted }}>Vitesse</span>
        <input type="range" min={1} max={10} value={speed}
          onChange={e => setSpeed(+e.target.value)}
          style={{ width: 60, accentColor: C.blue }} />
        <span style={{ fontFamily: "monospace", fontSize: 10, color: C.gold }}>×{speed}</span>

        <div style={{ width: 1, height: 22, background: C.border, margin: "0 2px" }} />

        {/* Outil dessin */}
        <span style={{ fontSize: 9, color: C.muted }}>Dessin</span>
        <button style={btn(tool === "brush",  C.blue)} onClick={() => setTool("brush")}>🖌 Pinceau</button>
        <button style={btn(tool === "eraser", C.red)}  onClick={() => setTool("eraser")}>⌫ Gomme</button>
        <select style={sel} value={bSize} onChange={e => setBSize(+e.target.value)}>
          {[1, 2, 3, 4].map(v => <option key={v} value={v}>{v}px</option>)}
        </select>

        <div style={{ width: 1, height: 22, background: C.border, margin: "0 2px" }} />

        {/* Motifs */}
        <span style={{ fontSize: 9, color: C.muted }}>Motifs</span>
        {[["rect", "▪ Rect"], ["circle", "● Cercle"], ["letter", "H Lettre"]].map(([p, label]) => (
          <button key={p} style={btn(false)} onClick={() => {
            setGrid(getPatternGrid(p)); setOverlay(null); setStats(null);
            addLog(`Motif "${p}" chargé`);
          }}>{label}</button>
        ))}
        <button
          style={{ ...btn(false), color: C.red, borderColor: C.red }}
          onClick={() => { setGrid(mkGrid()); setOverlay(null); setStats(null); addLog("🗑 Grille effacée"); }}
        >🗑 Effacer</button>

        {/* Barre de progression animation */}
        {animating && (
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <div style={{ width: 90, height: 4, background: C.border, borderRadius: 2, overflow: "hidden" }}>
              <div style={{ width: animPct + "%", height: "100%", background: C.blue, transition: "width 0.08s" }} />
            </div>
            <span style={{ fontSize: 10, color: C.muted, fontFamily: "monospace" }}>{animPct}%</span>
          </div>
        )}
      </div>

      {/* ══════════ BODY ══════════ */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden", minHeight: 0 }}>

        {/* ════ SIDEBAR GAUCHE ════ */}
        <div style={{
          width: 220, minWidth: 220, background: C.panel,
          borderRight: `1px solid ${C.border}`,
          overflowY: "auto", flexShrink: 0,
        }}>

          {/* ES Prédéfini */}
          <div style={sideSec}>
            <div style={sideT}>🔷 ES Prédéfini</div>
            <label style={{ fontSize: 10, color: C.muted, display: "block", marginBottom: 2 }}>Forme</label>
            <select style={{ ...sel, width: "100%" }} value={preShape} onChange={e => setPreShape(e.target.value)}>
              <option value="cross">Croix (4-connexité)</option>
              <option value="square">Carré</option>
              <option value="disk">Disque</option>
            </select>
            <label style={{ fontSize: 10, color: C.muted, display: "block", marginTop: 6, marginBottom: 2 }}>Taille</label>
            <select style={{ ...sel, width: "100%" }} value={preSize} onChange={e => setPreSize(+e.target.value)}>
              {[3, 5, 7].map(v => <option key={v} value={v}>{v}×{v}</option>)}
            </select>
            <button style={{ ...btn(true, C.blue), width: "100%", marginTop: 8 }} onClick={activatePreset}>
              ✔ Activer ce prédéfini
            </button>
          </div>

          {/* ES Personnalisé */}
          <div style={sideSec}>
            <div style={sideT}>✏️ Mon propre ES</div>
            <div style={{
              fontSize: 9, color: C.muted, lineHeight: 1.75, marginBottom: 6,
              background: "rgba(245,200,66,0.05)", border: "1px solid rgba(245,200,66,0.18)",
              borderRadius: 4, padding: "5px 7px",
            }}>
              <b style={{ color: C.text }}>Clic gauche</b> = activer/désactiver<br />
              <b style={{ color: C.gold }}>Clic droit</b> = définir le <span style={{ color: C.gold }}>centre ★</span>
            </div>
            <label style={{ fontSize: 10, color: C.muted, display: "block", marginBottom: 2 }}>Taille</label>
            <select style={{ ...sel, width: "100%" }} value={editSz} onChange={e => resizeEditor(+e.target.value)}>
              {[3, 5, 7, 9].map(v => <option key={v} value={v}>{v}×{v}</option>)}
            </select>
            <SEGrid
              mat={editMat} oR={editOR} oC={editOC}
              onToggle={(tr, tc) => setEditMat(m => { const n = m.map(r => [...r]); n[tr][tc] = !n[tr][tc]; return n; })}
              onOrigin={(r, c) => { setEditOR(r); setEditOC(c); }}
            />
            <div style={{ display: "flex", gap: 5 }}>
              <button style={{ ...btn(true, C.green), flex: 1 }} onClick={activateCustom}>✔ Activer</button>
              <button style={btn(false)} onClick={() => {
                const h = Math.floor(editSz / 2);
                setEditMat(Array.from({ length: editSz }, () => Array(editSz).fill(false)));
                setEditOR(h); setEditOC(h);
              }}>🗑</button>
            </div>
          </div>

          {/* ES Actif — aperçu */}
          <div style={sideSec}>
            <div style={sideT}>🔍 ES Actif</div>
            <div style={{ fontSize: 10, color: C.gold, marginBottom: 5, fontFamily: "monospace" }}>{seName}</div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${seActive.size},12px)`, gap: 2 }}>
              {seActive.mat.map((row, r) => row.map((v, c) => (
                <div key={`${r}-${c}`} style={{
                  width: 12, height: 12, borderRadius: 2,
                  border: (r === seActive.oR && c === seActive.oC)
                    ? `2px solid ${C.gold}` : `1px solid ${C.border}`,
                  background: v ? C.blue : C.cell0,
                }} />
              )))}
            </div>
            <div style={{ fontSize: 9, color: C.muted, marginTop: 5, fontFamily: "monospace" }}>
              {seActive.size}×{seActive.size} | {seActive.mat.flat().filter(Boolean).length} actifs | centre({seActive.oR},{seActive.oC})
            </div>
          </div>

          {/* Opérations composées */}
          <div style={sideSec}>
            <div style={sideT}>🔗 Composées</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <button style={btn(false)} onClick={applyOpening}  title="(I ⊖ E) ⊕ E">◦ Ouverture</button>
              <button style={btn(false)} onClick={applyClosing}  title="(I ⊕ E) ⊖ E">• Fermeture</button>
              <button style={btn(false)} onClick={applyContours} title="Dilaté − Érodé">∂ Contours</button>
            </div>
          </div>

        </div>

        {/* ════ ZONE CENTRALE ════ */}
        <div style={{
          flex: 1, overflowY: "auto", padding: "14px 16px",
          display: "flex", flexDirection: "column", gap: 12,
          alignItems: "center",
        }}>

          {/* ── GRILLE UNIQUE ── */}
          <GridCanvas grid={grid} overlay={overlay} onMouse={handleMouse} />

          {/* Légende */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, fontSize: 10, justifyContent: "center" }}>
            {[
              [C.white,                   "Pixel blanc (1)", "#444"],
              [C.cell0,                   "Pixel noir (0)",  "#333"],
              ["rgba(79,142,247,0.35)",   "Sous ES",          null],
              ["rgba(62,207,142,0.5)",    "Condition ✓",      null],
              ["rgba(224,92,122,0.65)",   "Condition ✗",      null],
              ["rgba(245,200,66,0.78)",   "Centre ES ★",      null],
            ].map(([bg, lbl, br]) => (
              <div key={lbl} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <div style={{
                  width: 10, height: 10, borderRadius: 2,
                  background: bg, border: `1px solid ${br || C.border}`, flexShrink: 0,
                }} />
                <span style={{ color: C.muted }}>{lbl}</span>
              </div>
            ))}
          </div>

          {/* Zone info : formule + condition + stats */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", width: "100%", justifyContent: "center" }}>

            {/* Formule */}
            <div style={{
              background: "rgba(79,142,247,0.07)", border: "1px solid rgba(79,142,247,0.22)",
              borderRadius: 6, padding: "8px 14px", fontFamily: "monospace",
              fontSize: 12, color: C.blue, textAlign: "center", lineHeight: 2,
            }}>
              {mode === "dilation"
                ? <>I ⊕ E = {"{"}x | Eₓ ∩ I ≠ ∅{"}"}<br /><span style={{ color: C.muted, fontSize: 10 }}>Si Eₓ touche I → blanc</span></>
                : <>I ⊖ E = {"{"}x | Eₓ ⊆ I{"}"}<br /><span style={{ color: C.muted, fontSize: 10 }}>Si Eₓ est contenu dans I → blanc</span></>}
            </div>

            {/* Condition au survol */}
            <div style={{ flex: 1, minWidth: 170 }}>
              <div style={{ fontSize: 9, color: C.muted, textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>
                Condition au survol
              </div>
              <div style={ibox}>
                {condInfo ? (
                  <>
                    <span style={{ color: C.muted }}>Position : </span>
                    <span style={{ color: C.gold }}>({condInfo.r},{condInfo.c})</span><br />
                    <span style={{ color: C.muted }}>Test : </span>
                    {mode === "dilation" ? "Eₓ ∩ I ≠ ∅" : "Eₓ ⊆ I"}<br />
                    <span style={{ color: C.muted }}>Blancs sous ES : </span>
                    <span style={{ color: C.gold }}>{condInfo.wCnt}</span><br />
                    <span style={{ color: C.muted }}>Décision : </span>
                    {condInfo.condOk
                      ? <span style={{ color: C.green }}>✔ → blanc (1)</span>
                      : <span style={{ color: C.red }}>✘ → noir (0)</span>}
                  </>
                ) : <span style={{ color: C.muted }}>Survolez la grille…</span>}
              </div>
            </div>

            {/* Statistiques */}
            <div style={{ minWidth: 170 }}>
              <div style={{ fontSize: 9, color: C.muted, textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>
                Statistiques
              </div>
              <div style={ibox}>
                <span style={{ color: C.muted }}>Pixels blancs : </span>
                <span style={{ color: C.gold }}>{wCount(grid)}</span><br />
                {stats && <>
                  <span style={{ color: C.muted }}>Avant op. : </span>
                  <span style={{ color: C.gold }}>{stats.b}</span><br />
                  <span style={{ color: C.muted }}>Différence : </span>
                  <span style={{ color: diff > 0 ? C.green : diff < 0 ? C.red : C.text }}>
                    {diff > 0 ? "+" : ""}{diff}
                  </span><br />
                </>}
                <span style={{ color: C.muted }}>ES actif : </span>
                <span style={{ color: C.blue, fontSize: 9 }}>{seName}</span>
              </div>
            </div>

          </div>
        </div>

        {/* ════ PANNEAU DROIT ════ */}
        <div style={{
          width: 195, minWidth: 195, background: C.panel,
          borderLeft: `1px solid ${C.border}`,
          overflowY: "auto", flexShrink: 0, padding: 10,
          display: "flex", flexDirection: "column", gap: 10,
        }}>

          {/* Journal */}
          <div style={sideT}>📋 Journal</div>
          <div ref={logRef} style={{ ...ibox, height: 280, overflowY: "auto" }}>
            {logs.map((l, i) => (
              <div key={i} style={{
                color: l.startsWith("✅") || l.startsWith("✔") ? C.green
                  : l.startsWith("↩") || l.startsWith("🗑") ? C.gold
                  : C.muted,
              }}>{l}</div>
            ))}
          </div>
          <button style={{ ...btn(false), fontSize: 10 }} onClick={() => setLogs([])}>
            Effacer journal
          </button>

          {/* Explication règle */}
          <div style={{ ...ibox, marginTop: 2 }}>
            <div style={{ ...sideT, marginBottom: 6 }}>📖 Règle active</div>
            {mode === "dilation" ? (
              <>
                <span style={{ color: C.muted }}>Dilatation :</span><br />
                ∀ pixel x,<br />
                si <span style={{ color: C.green }}>Eₓ ∩ I ≠ ∅</span><br />
                → x = <span style={{ color: C.green }}>blanc (1)</span><br /><br />
                <span style={{ color: C.muted }}>Effets :</span><br />
                • Agrandit les objets<br />
                • Bouche les petits trous<br />
                • Soude les formes proches
              </>
            ) : (
              <>
                <span style={{ color: C.muted }}>Érosion :</span><br />
                ∀ pixel x,<br />
                si <span style={{ color: C.green }}>Eₓ ⊆ I</span><br />
                → x = <span style={{ color: C.green }}>blanc (1)</span><br />
                sinon → <span style={{ color: C.red }}>noir (0)</span><br /><br />
                <span style={{ color: C.muted }}>Effets :</span><br />
                • Réduit les objets<br />
                • Supprime les petits<br />
                • Élargit les trous
              </>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}
