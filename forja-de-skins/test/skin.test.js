import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SIZE, ALL_FACES, FACE_BY_KEY, REQUIRED_KEYS, faceAt, parseSkinText, buildTexture,
  textureToText, readFace, mirrorPart, flatView,
} from "../public/skin.js";
import { EXEMPLO } from "../public/exemplo.js";
import { buildPrompt, buildSinglePrompt } from "../public/prompt.js";

const pixel = (px, x, y) => Array.from(px.slice((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4));

test("as faces cobrem as áreas oficiais da textura sem se sobrepor", () => {
  const seen = new Set();
  for (const f of ALL_FACES) for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) {
    const k = `${x},${y}`;
    assert.ok(!seen.has(k), `pixel ${k} usado duas vezes (${f.key})`);
    assert.ok(x < SIZE && y < SIZE);
    seen.add(k);
  }
  // Base + camada externa do modelo clássico = 2 × (384 + 352 + 4 × 224) pixels.
  assert.equal(seen.size, 2 * (384 + 352 + 4 * 224));
  // Pontos conhecidos do layout padrão.
  assert.equal(faceAt(8, 8).key, "head.front");
  assert.equal(faceAt(40, 8).key, "hat.front");
  assert.equal(faceAt(20, 20).key, "body.front");
  assert.equal(faceAt(44, 20).key, "rarm.front");
  assert.equal(faceAt(40, 20).key, "rarm.outer");
  assert.equal(faceAt(36, 52).key, "larm.front");
  assert.equal(faceAt(40, 52).key, "larm.outer");
  assert.equal(faceAt(4, 20).key, "rleg.front");
  assert.equal(faceAt(20, 52).key, "lleg.front");
  assert.equal(faceAt(0, 0), null);
});

test("o exemplo tem todas as faces obrigatórias com o tamanho certo", () => {
  const skin = parseSkinText(EXEMPLO);
  assert.equal(skin.name, "Exploradora");
  for (const key of REQUIRED_KEYS) {
    const rows = skin.faces.get(key);
    const f = FACE_BY_KEY.get(key);
    assert.ok(rows, `falta ${key}`);
    assert.equal(rows.length, f.h, `${key}: linhas`);
    for (const r of rows) {
      assert.equal(r.length, f.w, `${key}: largura de "${r}"`);
      for (const ch of r) assert.ok(ch === "." || skin.palette.has(ch), `${key}: tecla ${ch}`);
    }
  }
  const { missing } = buildTexture(skin);
  assert.deepEqual(missing, []);
});

test("membros esquerdos ausentes viram o espelho dos direitos", () => {
  const { px } = buildTexture(parseSkinText(EXEMPLO));
  for (const face of ["front", "back", "outer", "inner", "top", "bottom"]) {
    const r = readFace(px, FACE_BY_KEY.get(`rarm.${face}`));
    const l = readFace(px, FACE_BY_KEY.get(`larm.${face}`));
    assert.deepEqual(l, r.map((row) => row.slice().reverse()), face);
  }
  // A mão (pele) fica embaixo nos dois braços.
  assert.deepEqual(pixel(px, 36, 61), [0xf1, 0xc7, 0xa1, 255]);
});

test("camada externa: '.' é transparente, o resto é opaco", () => {
  const { px } = buildTexture(parseSkinText(EXEMPLO));
  assert.equal(pixel(px, 40, 8)[3], 0); // hat.front linha 0
  assert.deepEqual(pixel(px, 41, 9), [0x2f, 0x6e, 0x8f, 255]); // lente dos óculos
  assert.equal(pixel(px, 20, 36)[3], 0); // jaqueta vazia
  assert.equal(pixel(px, 8, 8)[3], 255); // base sempre opaca
});

test("streaming: linha incompleta é ignorada e faces que faltam ficam pendentes", () => {
  const parcial = "nome: Teste\ncor a #FF0000 vermelho\n[head.front]\naaaaaaaa\naaa";
  const skin = parseSkinText(parcial, { partial: true });
  assert.equal(skin.faces.get("head.front").length, 1);
  const { missing } = buildTexture(skin);
  assert.ok(missing.includes("body.front"));
  assert.ok(!missing.includes("head.front"));
  assert.ok(!missing.includes("head.back"), "a nuca é deduzida da frente");
});

test("texto → textura → texto preserva os pixels (ida e volta)", () => {
  const { px } = buildTexture(parseSkinText(EXEMPLO));
  px.set([12, 200, 99, 255], (20 * SIZE + 21) * 4); // pintura à mão no tronco
  px.set([250, 250, 0, 255], (52 * SIZE + 37) * 4); // braço esquerdo diferente do direito
  const texto = textureToText(px, { name: "Exploradora", about: "teste" });
  assert.match(texto, /\[larm\.front\]/);
  assert.doesNotMatch(texto, /\[lleg\.front\]/, "perna igual ao espelho não precisa ser enviada");
  const { px: de_novo, missing } = buildTexture(parseSkinText(texto));
  assert.deepEqual(missing, []);
  assert.deepEqual(Array.from(de_novo), Array.from(px));
});

test("muitas cores são reduzidas para caber nas 62 teclas", () => {
  const { px } = buildTexture(parseSkinText(EXEMPLO));
  let n = 0;
  for (const f of ALL_FACES.filter((f) => !f.overlay)) for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) {
    px.set([n % 256, (n * 7) % 256, (n * 13) % 256, 255], (y * SIZE + x) * 4);
    n++;
  }
  const texto = textureToText(px);
  const cores = texto.split("\n").filter((l) => l.startsWith("cor ")).length;
  assert.ok(cores <= 62, `${cores} cores`);
  assert.deepEqual(buildTexture(parseSkinText(texto)).missing, []);
});

test("espelhar parte e vista plana", () => {
  const { px } = buildTexture(parseSkinText(EXEMPLO));
  px.set([1, 2, 3, 255], (20 * SIZE + 44) * 4);
  mirrorPart(px, "rarm", "larm");
  assert.deepEqual(pixel(px, 39, 52), [1, 2, 3, 255]);
  const frente = flatView(px, "front");
  assert.equal(frente.length, 16 * 32 * 4);
  // Cabeça na vista de frente com a lente dos óculos (camada externa) por cima.
  assert.deepEqual(Array.from(frente.slice((1 * 16 + 5) * 4, (1 * 16 + 5) * 4 + 4)), [0x2f, 0x6e, 0x8f, 255]);
});

test("o prompt inclui o pedido e, no ajuste, a skin atual", () => {
  const novo = buildPrompt({ ideia: "capivara de moletom" });
  assert.match(novo.user, /capivara de moletom/);
  assert.match(novo.system, /\[parte\.face\]/);
  const ajuste = buildSinglePrompt({ ideia: "cabelo azul", base: "nome: X\n" });
  assert.match(ajuste, /Esta é a skin atual/);
  assert.match(ajuste, /cabelo azul/);
});
