// Lógica da textura de skin (64×64, modelo clássico com braços de 4 px).
// Módulo puro: não toca no DOM, então roda no navegador e nos testes do Node.

export const SIZE = 64;

// Dimensões das caixas: [largura, altura, profundidade] em pixels.
const BOXES = { head: [8, 8, 8], body: [8, 12, 4], limb: [4, 12, 4] };

// Onde cada parte começa na textura. "r" e "l" são os lados do personagem.
export const PARTS = {
  head: { u: 0, v: 0, box: "head", label: "Cabeça" },
  body: { u: 16, v: 16, box: "body", label: "Tronco" },
  rarm: { u: 40, v: 16, box: "limb", side: "r", label: "Braço direito" },
  larm: { u: 32, v: 48, box: "limb", side: "l", mirrorOf: "rarm", label: "Braço esquerdo" },
  rleg: { u: 0, v: 16, box: "limb", side: "r", label: "Perna direita" },
  lleg: { u: 16, v: 48, box: "limb", side: "l", mirrorOf: "rleg", label: "Perna esquerda" },
  hat: { u: 32, v: 0, box: "head", overlay: true, label: "Chapéu/cabelo" },
  jacket: { u: 16, v: 32, box: "body", overlay: true, label: "Jaqueta" },
  rsleeve: { u: 40, v: 32, box: "limb", side: "r", overlay: true, label: "Manga direita" },
  lsleeve: { u: 48, v: 48, box: "limb", side: "l", overlay: true, mirrorOf: "rsleeve", label: "Manga esquerda" },
  rpants: { u: 0, v: 32, box: "limb", side: "r", overlay: true, label: "Calça direita" },
  lpants: { u: 0, v: 48, box: "limb", side: "l", overlay: true, mirrorOf: "rpants", label: "Calça esquerda" },
};

export const FACE_LABELS = {
  front: "frente", back: "costas", right: "lado direito", left: "lado esquerdo",
  outer: "lado de fora", inner: "lado de dentro", top: "topo", bottom: "base",
};

// Retângulos das 6 faces de uma caixa no layout padrão de skins.
function boxRects(u, v, [w, h, d]) {
  return {
    front: [u + d, v + d, w, h],
    back: [u + 2 * d + w, v + d, w, h],
    right: [u, v + d, d, h],
    left: [u + d + w, v + d, d, h],
    top: [u + d, v, w, d],
    bottom: [u + d + w, v, w, d],
  };
}

// Faces de uma parte. Nos membros, "outer"/"inner" dizem qual lado fica
// para fora do corpo, o que torna o espelhamento direito↔esquerdo direto.
export function facesOf(part) {
  const p = PARTS[part];
  const r = boxRects(p.u, p.v, BOXES[p.box]);
  const names = p.box === "limb"
    ? ["front", "back", "outer", "inner", "top", "bottom"]
    : ["front", "back", "right", "left", "top", "bottom"];
  return names.map((face) => {
    let src = face;
    if (face === "outer") src = p.side === "r" ? "right" : "left";
    if (face === "inner") src = p.side === "r" ? "left" : "right";
    const [x, y, w, h] = r[src];
    return { part, face, key: `${part}.${face}`, x, y, w, h, overlay: !!p.overlay };
  });
}

export const ALL_FACES = Object.keys(PARTS).flatMap(facesOf);
export const FACE_BY_KEY = new Map(ALL_FACES.map((f) => [f.key, f]));
export const BASE_PARTS = Object.keys(PARTS).filter((p) => !PARTS[p].overlay);
export const OVERLAY_PARTS = Object.keys(PARTS).filter((p) => PARTS[p].overlay);

// Faces que contam no progresso da geração (camada externa e membros esquerdos são opcionais).
export const REQUIRED_KEYS = ["head", "body", "rarm", "rleg"].flatMap((p) => facesOf(p).map((f) => f.key));

// Índice de face para cada pixel da textura (-1 = área sem uso).
export const REGION = (() => {
  const map = new Int16Array(SIZE * SIZE).fill(-1);
  ALL_FACES.forEach((f, i) => {
    for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) map[y * SIZE + x] = i;
  });
  return map;
})();

export function faceAt(x, y) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return null;
  const i = REGION[y * SIZE + x];
  return i < 0 ? null : ALL_FACES[i];
}

// ---------- cores ----------

export function hexToRgba(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

export function rgbaToHex([r, g, b]) {
  return "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase();
}

const CLEAR = [0, 0, 0, 0];
const PENDING_A = [138, 143, 152, 255];
const PENDING_B = [122, 127, 136, 255];

// ---------- leitura do formato de texto da IA ----------
//
// nome: Pirata do Mar Verde
// sobre: Uma frase curta.
// cor a #E8B48C pele
// [head.front]
// aaaaaaaa   (uma linha por fileira de pixels)

const KEY_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export function parseSkinText(text, { partial = false } = {}) {
  const skin = { name: "", about: "", palette: new Map(), faces: new Map(), current: null, error: null };
  const lines = String(text).split(/\r?\n/);
  // Durante o streaming a última linha pode estar pela metade.
  if (partial && !/\n$/.test(text)) lines.pop();
  let rows = null;
  let face = null;
  for (const raw of lines) {
    const line = raw.trim().replace(/^`+|`+$/g, "");
    if (!line) continue;
    let m;
    if ((m = line.match(/^!!ERRO:([a-z_]+):?(.*)$/))) {
      skin.error = { code: m[1], message: m[2].trim() };
      continue;
    }
    if ((m = line.match(/^nome\s*:\s*(.+)$/i))) {
      skin.name = m[1].trim().slice(0, 60);
      rows = null;
      continue;
    }
    if ((m = line.match(/^sobre\s*:\s*(.+)$/i))) {
      skin.about = m[1].trim().slice(0, 240);
      rows = null;
      continue;
    }
    if ((m = line.match(/^cor\s+([A-Za-z0-9])\s+#?([0-9a-fA-F]{6})\b\s*(.*)$/i))) {
      skin.palette.set(m[1], { hex: "#" + m[2].toUpperCase(), label: m[3].trim().slice(0, 40) });
      rows = null;
      continue;
    }
    if ((m = line.match(/^\[\s*([a-z]+)\s*\.\s*([a-z]+)\s*\]$/i))) {
      const key = `${m[1].toLowerCase()}.${m[2].toLowerCase()}`;
      face = FACE_BY_KEY.get(key) || null;
      rows = face ? [] : null;
      if (face) {
        skin.faces.set(key, rows);
        skin.current = key;
      }
      continue;
    }
    if (rows && face && /^[A-Za-z0-9.]+$/.test(line) && rows.length < face.h) rows.push(line);
  }
  return skin;
}

// ---------- montagem da textura ----------

function blankGrid(w, h, fill = null) {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}

function flipH(grid) {
  return grid.map((row) => row.slice().reverse());
}

function mostCommon(grid) {
  const count = new Map();
  for (const row of grid) for (const c of row) if (c && c[3] > 0) {
    const k = c.join(",");
    count.set(k, (count.get(k) || 0) + 1);
  }
  let best = null;
  let n = 0;
  for (const [k, v] of count) if (v > n) { best = k; n = v; }
  return best ? best.split(",").map(Number) : null;
}

function pendingGrid(w, h) {
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => ((x + y) % 2 ? PENDING_A : PENDING_B)));
}

// Converte as linhas de texto de uma face em uma grade de cores.
// Devolve null para as fileiras que ainda não chegaram.
function gridFromRows(rows, f, palette) {
  const grid = blankGrid(f.w, f.h);
  rows.forEach((row, y) => {
    for (let x = 0; x < f.w; x++) {
      const ch = row[x] ?? row[row.length - 1];
      if (ch === ".") grid[y][x] = CLEAR;
      else grid[y][x] = palette.get(ch) || undefined; // undefined = tecla desconhecida
    }
  });
  return grid;
}

// Completa uma face que veio sem uma ou outra parte a partir da frente.
function deriveFromFront(f, front, side) {
  const fw = front[0].length;
  const fh = front.length;
  const edgeR = (y) => front[Math.min(y, fh - 1)][0];
  const edgeL = (y) => front[Math.min(y, fh - 1)][fw - 1];
  const g = blankGrid(f.w, f.h);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    switch (f.face) {
      case "back": g[y][x] = edgeR(y); break;
      case "right": g[y][x] = edgeR(y); break;
      case "left": g[y][x] = edgeL(y); break;
      case "outer": g[y][x] = side === "r" ? edgeR(y) : edgeL(y); break;
      case "inner": g[y][x] = side === "r" ? edgeL(y) : edgeR(y); break;
      case "top": g[y][x] = front[0][Math.min(x, fw - 1)]; break;
      case "bottom": g[y][x] = front[fh - 1][Math.min(x, fw - 1)]; break;
      default: g[y][x] = PENDING_A;
    }
  }
  return g;
}

// Monta os pixels RGBA da textura a partir do resultado de parseSkinText.
// Faces ausentes são deduzidas (espelho, ou a partir da frente); o que não
// dá para deduzir fica num xadrez cinza e é listado em `missing`.
export function buildTexture(skin) {
  const palette = new Map([...skin.palette].map(([k, v]) => [k, hexToRgba(v.hex)]));
  const px = new Uint8ClampedArray(SIZE * SIZE * 4);
  const resolved = new Map(); // "part.face" -> grade final
  const missing = [];

  const given = (part) => facesOf(part).some((f) => skin.faces.get(f.key)?.length);

  for (const part of [...BASE_PARTS, ...OVERLAY_PARTS]) {
    const p = PARTS[part];
    const faces = facesOf(part);
    const mirrorAll = p.mirrorOf && !given(part) && given(p.mirrorOf);
    let front = null;
    for (const f of faces) {
      const rows = skin.faces.get(f.key);
      let grid = null;
      if (rows?.length && !mirrorAll) {
        grid = gridFromRows(rows, f, palette);
      } else if (p.mirrorOf && resolved.has(`${p.mirrorOf}.${f.face}`) && (mirrorAll || !rows)) {
        grid = flipH(resolved.get(`${p.mirrorOf}.${f.face}`));
      }
      if (p.overlay) {
        grid = grid ? grid.map((row) => row.map((c) => (c && c[3] ? c : CLEAR))) : blankGrid(f.w, f.h, CLEAR);
      } else {
        if (grid) {
          // Fileiras que ainda não chegaram ficam em xadrez; teclas
          // desconhecidas ou "." viram a cor mais comum da face.
          const fill = mostCommon(grid) || PENDING_A;
          const pend = pendingGrid(f.w, f.h);
          grid = grid.map((row, y) => row.map((c, x) => (c === null ? pend[y][x] : !c || !c[3] ? fill : c)));
        } else if (f.face !== "front" && front) {
          grid = deriveFromFront(f, front, p.side);
        } else {
          grid = pendingGrid(f.w, f.h);
          missing.push(f.key);
        }
        if (f.face === "front") front = grid;
      }
      resolved.set(f.key, grid);
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        const i = ((f.y + y) * SIZE + f.x + x) * 4;
        px.set(grid[y][x], i);
      }
    }
  }
  return { px, missing };
}

// ---------- operações sobre pixels ----------

export function readFace(px, f) {
  const g = blankGrid(f.w, f.h);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    const i = ((f.y + y) * SIZE + f.x + x) * 4;
    g[y][x] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
  }
  return g;
}

export function writeFace(px, f, grid) {
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) px.set(grid[y][x], ((f.y + y) * SIZE + f.x + x) * 4);
}

// Copia uma parte espelhada para o outro lado (ex.: braço direito → esquerdo).
export function mirrorPart(px, from, to) {
  const src = new Map(facesOf(from).map((f) => [f.face, f]));
  for (const f of facesOf(to)) writeFace(px, f, flipH(readFace(px, src.get(f.face))));
}

// Skins antigas (64×32) não têm membros esquerdos nem camadas extras.
export function upgradeLegacy(px) {
  mirrorPart(px, "rarm", "larm");
  mirrorPart(px, "rleg", "lleg");
}

function sameGrid(a, b) {
  for (let y = 0; y < a.length; y++) for (let x = 0; x < a[0].length; x++) {
    const p = a[y][x], q = b[y][x];
    if (p[3] === 0 && q[3] === 0) continue;
    if (p[0] !== q[0] || p[1] !== q[1] || p[2] !== q[2] || p[3] !== q[3]) return false;
  }
  return true;
}

// Reduz cores até caberem nas 62 teclas do formato.
function quantize(color, step) {
  if (step <= 1) return color;
  return color.map((c, i) => (i === 3 ? c : Math.min(255, Math.round(c / step) * step)));
}

// Converte a textura atual de volta para o formato de texto, para que a IA
// possa ajustar uma skin existente (inclusive o que foi pintado à mão).
export function textureToText(px, { name = "", about = "", labels = new Map() } = {}) {
  const parts = [];
  for (const part of [...BASE_PARTS, ...OVERLAY_PARTS]) {
    const p = PARTS[part];
    const faces = facesOf(part).map((f) => ({ f, grid: readFace(px, f) }));
    if (p.overlay && faces.every(({ grid }) => grid.every((row) => row.every((c) => c[3] < 128)))) continue;
    if (p.mirrorOf) {
      const src = new Map(facesOf(p.mirrorOf).map((f) => [f.face, readFace(px, f)]));
      if (faces.every(({ f, grid }) => sameGrid(grid, flipH(src.get(f.face))))) continue;
    }
    parts.push({ part, overlay: !!p.overlay, faces });
  }

  let step = 1;
  let keys;
  for (;;) {
    keys = new Map();
    for (const { overlay, faces } of parts) for (const { grid } of faces) for (const row of grid) for (const c of row) {
      if (overlay && c[3] < 128) continue;
      const hex = rgbaToHex(quantize(c, step));
      keys.set(hex, (keys.get(hex) || 0) + 1);
    }
    if (keys.size <= KEY_CHARS.length) break;
    step *= 2;
  }
  const ordered = [...keys.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
  const keyOf = new Map(ordered.map((hex, i) => [hex, KEY_CHARS[i]]));

  const out = [];
  out.push(`nome: ${name || "Skin sem nome"}`);
  if (about) out.push(`sobre: ${about}`);
  for (const hex of ordered) out.push(`cor ${keyOf.get(hex)} ${hex}${labels.get(hex) ? " " + labels.get(hex) : ""}`);
  for (const { overlay, faces } of parts) for (const { f, grid } of faces) {
    out.push(`[${f.key}]`);
    for (const row of grid) {
      out.push(row.map((c) => (overlay && c[3] < 128 ? "." : keyOf.get(rgbaToHex(quantize(c, step))))).join(""));
    }
  }
  return out.join("\n") + "\n";
}

// Vista 2D (16×32) de frente ou de costas: usada nas miniaturas e quando o
// navegador não tem WebGL para o boneco 3D.
export function flatView(px, side = "front") {
  const out = new Uint8ClampedArray(16 * 32 * 4);
  const face = side === "front" ? "front" : "back";
  // Na frente, o lado direito do personagem aparece à esquerda; nas costas, o contrário.
  const layout = side === "front"
    ? [["head", 4, 0], ["body", 4, 8], ["rarm", 0, 8], ["larm", 12, 8], ["rleg", 4, 20], ["lleg", 8, 20]]
    : [["head", 4, 0], ["body", 4, 8], ["larm", 0, 8], ["rarm", 12, 8], ["lleg", 4, 20], ["rleg", 8, 20]];
  const overlayOf = { head: "hat", body: "jacket", rarm: "rsleeve", larm: "lsleeve", rleg: "rpants", lleg: "lpants" };
  for (const [part, ox, oy] of layout) {
    for (const p of [part, overlayOf[part]]) {
      const f = FACE_BY_KEY.get(`${p}.${face}`);
      const g = readFace(px, f);
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        const c = g[y][x];
        if (c[3] < 128) continue;
        out.set([c[0], c[1], c[2], 255], ((oy + y) * 16 + ox + x) * 4);
      }
    }
  }
  return out;
}
