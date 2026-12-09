// Ecos del Ragnarök — Sincronizador de datos y assets para la PWA
// Lee los CSV balanceados de ../datos y genera src/data/cards.json, y optimiza las
// imágenes oficiales del proyecto hacia public/assets (webp) para carga offline instantánea.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, '..');
const ROOT = path.resolve(APP, '..');
const OUT_JSON = path.join(APP, 'src', 'data', 'cards.json');
const PUB = path.join(APP, 'public');
const ASSETS = path.join(PUB, 'assets');
const FORCE = process.argv.includes('--force');

const DIRS = {
  clases: path.join(ROOT, '01_Clases'),
  pactos: path.join(ROOT, '02_Pactos_Divinos'),
  forja: path.join(ROOT, '03_Mazo_de_la_Forja'),
  bestias: path.join(ROOT, '04_Bestias_y_Trofeos'),
  ui: path.join(ROOT, '05_Marcos_Reversos_e_Iconos'),
};

function readCsv(name) {
  const file = path.join(ROOT, 'datos', name);
  let text = fs.readFileSync(file, 'utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const res = Papa.parse(text, { header: true, skipEmptyLines: true });
  if (res.errors.length) {
    console.warn(`[AVISO] ${name}:`, res.errors.slice(0, 3));
  }
  return res.data.map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) o[k.trim()] = typeof v === 'string' ? v.trim() : v;
    return o;
  });
}

const num = (v, d = 0) => {
  if (v === undefined || v === null || v === '') return d;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : d;
};
const optNum = (v) => (v === undefined || v === null || v === '' ? null : num(v));
const rune = (v) => {
  const s = (v || '').trim();
  return ['R', 'Az', 'V', 'Am', 'Pr'].includes(s) ? s : null;
};
const atkType = (v) => {
  const s = (v || '').trim().toLowerCase();
  if (s.startsWith('fis') || s.startsWith('fís')) return 'Fisico';
  if (s.startsWith('dis')) return 'Distancia';
  if (s.startsWith('mag') || s.startsWith('mág')) return 'Magico';
  return null;
};

function ensureDir(d) {
  fs.mkdirSync(d, { recursive: true });
}

function findFile(dir, file) {
  if (!file || !fs.existsSync(dir)) return null;
  const direct = path.join(dir, file);
  if (fs.existsSync(direct)) return direct;
  const base = file.replace(/\.[^.]+$/, '').toLowerCase();
  const hit = fs
    .readdirSync(dir)
    .find((f) => f.replace(/\.[^.]+$/, '').toLowerCase() === base && /\.(png|jpe?g|webp)$/i.test(f));
  return hit ? path.join(dir, hit) : null;
}

let converted = 0;
let skipped = 0;
async function toWebp(src, destRel, width, quality = 84) {
  const dest = path.join(ASSETS, destRel);
  ensureDir(path.dirname(dest));
  if (!FORCE && fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs) {
    skipped++;
    return 'assets/' + destRel.replace(/\\/g, '/');
  }
  await sharp(src).resize({ width, withoutEnlargement: true }).webp({ quality, alphaQuality: 90 }).toFile(dest);
  converted++;
  return 'assets/' + destRel.replace(/\\/g, '/');
}

async function art(dirKey, file, width = 900) {
  const src = findFile(DIRS[dirKey], file);
  if (!src) return null;
  const out = file.replace(/\.[^.]+$/, '') + '.webp';
  return toWebp(src, path.join(dirKey, out), width);
}

async function main() {
  ensureDir(ASSETS);
  const missing = [];

  // ---------- Clases ----------
  const clasesRows = readCsv('clases.csv');
  const clases = [];
  for (const r of clasesRows) {
    const arte = await art('clases', r.archivo_arte);
    if (!arte) missing.push(`${r.id} ${r.archivo_arte}`);
    clases.push({
      kind: 'clase',
      id: r.id,
      nombre: r.nombre,
      reino: r.reino,
      runaArriba: rune(r.runa_arriba),
      dur: num(r.dur),
      atk: num(r.atk),
      tipoAtk: atkType(r.tipo_atk) || 'Fisico',
      vid: num(r.vid),
      notaAtaque: r.nota_ataque || '',
      habilidad: r.habilidad || '',
      arte,
      dy: num(r.desplazamiento_y),
      zoom: num(r.zoom_arte, 1.02),
      copias: num(r.copias, 1),
    });
  }

  // ---------- Pactos ----------
  const pactosRows = readCsv('pactos.csv');
  const pactos = [];
  for (const r of pactosRows) {
    const arte = await art('pactos', r.archivo_arte);
    if (!arte) missing.push(`${r.id} ${r.archivo_arte}`);
    pactos.push({
      kind: 'pacto',
      id: r.id,
      nombre: r.nombre,
      titulo: r.titulo,
      sinergia: r.sinergia || '',
      frecuencia: r.frecuencia || '',
      efecto: r.efecto || '',
      arte,
      dy: num(r.desplazamiento_y),
      zoom: num(r.zoom_arte, 1.02),
      copias: num(r.copias, 1),
    });
  }

  // ---------- Forja ----------
  const forjaRows = readCsv('forja.csv');
  const forja = [];
  let forjaArt = 0;
  for (const r of forjaRows) {
    const arte = await art('forja', r.archivo_arte, 700);
    if (arte) forjaArt++;
    forja.push({
      kind: 'forja',
      id: r.id,
      nombre: r.nombre,
      rareza: r.rareza,
      colorMarco: r.color_marco,
      coste: num(r.coste),
      tipo: r.tipo,
      dur: optNum(r.dur),
      vid: optNum(r.vid),
      atk: optNum(r.atk),
      tipoAtk: atkType(r.tipo_atk),
      runas: { up: rune(r.runa_arriba), down: rune(r.runa_abajo), left: rune(r.runa_izq), right: rune(r.runa_der) },
      sinergia: r.sinergia || '',
      efecto: r.efecto || '',
      arte,
      dy: num(r.desplazamiento_y),
      zoom: num(r.zoom_arte, 1.02),
      copias: num(r.copias, 1),
    });
  }

  // ---------- Bestias ----------
  const bestiasRows = readCsv('bestias.csv');
  const bestias = [];
  let bestiaArt = 0;
  for (const r of bestiasRows) {
    const arte = await art('bestias', r.archivo_arte_bestia, 700);
    const arteT = await art('bestias', r.archivo_arte_trofeo, 700);
    if (arte) bestiaArt++;
    const nivel = r.nivel;
    const tier = nivel.startsWith('B') ? 1 : nivel.startsWith('I') ? 2 : 3;
    bestias.push({
      kind: 'bestia',
      id: r.id,
      nivel,
      tier,
      colorMarco: r.color_marco_bestia,
      nombre: r.nombre_bestia,
      dur: num(r.dur_bestia),
      vid: num(r.vid_bestia),
      agro: r.agro || '',
      cataclismo: r.cataclismo || '',
      arte,
      dy: num(r.desplazamiento_y_bestia),
      zoom: num(r.zoom_arte_bestia, 1.02),
      trofeo: {
        nombre: r.nombre_trofeo,
        tipo: r.tipo_trofeo || 'ES',
        dur: num(r.dur_trofeo),
        vid: num(r.vid_trofeo),
        runas: { up: rune(r.runa_arriba), down: rune(r.runa_abajo), left: rune(r.runa_izq), right: rune(r.runa_der) },
        efecto: r.efecto_trofeo || '',
        arte: arteT,
        dy: num(r.desplazamiento_y_trofeo),
        zoom: num(r.zoom_arte_trofeo, 1.02),
      },
      copias: num(r.copias, 1),
    });
  }

  // ---------- Validación ----------
  const sum = (arr) => arr.reduce((a, c) => a + c.copias, 0);
  const report = {
    clases: [clases.length, sum(clases)],
    pactos: [pactos.length, sum(pactos)],
    forja: [forja.length, sum(forja)],
    bestias: [bestias.length, sum(bestias)],
  };
  const total = sum(clases) + sum(pactos) + sum(forja) + sum(bestias);
  const expect = { clases: [10, 10], pactos: [15, 15], forja: [111, 300], bestias: [40, 90] };
  let ok = true;
  for (const k of Object.keys(expect)) {
    const [d, c] = report[k];
    const [ed, ec] = expect[k];
    const good = d === ed && c === ec;
    if (!good) ok = false;
    console.log(`${good ? '✔' : '✘'} ${k.padEnd(8)} ${d} diseños / ${c} copias (esperado ${ed}/${ec})`);
  }
  console.log(`${total === 415 ? '✔' : '✘'} TOTAL ${total} cartas (esperado 415)`);
  const ids = new Set();
  for (const c of [...clases, ...pactos, ...forja, ...bestias]) {
    if (ids.has(c.id)) {
      ok = false;
      console.log('✘ ID duplicado', c.id);
    }
    ids.add(c.id);
  }

  ensureDir(path.dirname(OUT_JSON));
  fs.writeFileSync(
    OUT_JSON,
    JSON.stringify({ version: 'v2.1', generado: new Date().toISOString(), clases, pactos, forja, bestias }, null, 1),
    'utf8',
  );
  console.log(`→ ${path.relative(APP, OUT_JSON)} escrito`);

  // ---------- UI: marcos, reversos, iconos, runas, logo ----------
  const ui = [
    ['Ecos del Ragnarök - Marco Pactos Divinos Semi Full-Art (HD).png', 'ui/marco_pactos.webp', 1100, 92],
    ['Ecos del Ragnarök - Reverso Clases (HD 649DPI).png', 'ui/reverso_clases.webp', 700, 82],
    ['Ecos del Ragnarök - Reverso Pactos Divinos (HD 649DPI).png', 'ui/reverso_pactos.webp', 700, 82],
    ['Ecos del Ragnarök - Logo Oficial (Sin Fondo HD).png', 'ui/logo.webp', 1100, 90],
    ['icono_stat_dur_escudo.png', 'ui/icono_dur.webp', 220, 90],
    ['icono_stat_vid_corazon.png', 'ui/icono_vid.webp', 220, 90],
    ['icono_atk_fisico_espada.png', 'ui/icono_fisico.webp', 220, 90],
    ['icono_atk_distancia_arco.png', 'ui/icono_distancia.webp', 220, 90],
    ['icono_atk_magico_cristal.png', 'ui/icono_magico.webp', 220, 90],
    ['icono_coste_sacrificio.png', 'ui/icono_coste.webp', 220, 90],
    ['icono_tipo_equipo_yunque.png', 'ui/tipo_EQ.webp', 220, 90],
    ['icono_tipo_estructura_obelisco.png', 'ui/tipo_ES.webp', 220, 90],
    ['icono_tipo_tecnica_vortice.png', 'ui/tipo_TE.webp', 220, 90],
    ['icono_tipo_relampago_rayo.png', 'ui/tipo_RE.webp', 220, 90],
    ['runa_roja_fehu.png', 'ui/runa_R.webp', 200, 90],
    ['runa_azul_ansuz.png', 'ui/runa_Az.webp', 200, 90],
    ['runa_verde_algiz.png', 'ui/runa_V.webp', 200, 90],
    ['runa_amarilla_sowilo.png', 'ui/runa_Am.webp', 200, 90],
    ['runa_prismatica_othala.png', 'ui/runa_Pr.webp', 200, 90],
  ];
  // Marco de Clases: está en 05_ o en la raíz del proyecto
  const marcoClases =
    findFile(DIRS.ui, 'Ecos del Ragnarök - Marco Clases Semi Full-Art (HD).png') ||
    findFile(ROOT, 'Ecos del Ragnarök - Marco Clases Semi Full-Art (HD).png');
  if (marcoClases) await toWebp(marcoClases, 'ui/marco_clases.webp', 1100, 92);
  else missing.push('Marco Clases Semi Full-Art (HD).png');
  for (const [file, dest, w, q] of ui) {
    const src = findFile(DIRS.ui, file);
    if (!src) {
      missing.push(file);
      continue;
    }
    await toWebp(src, dest, w, q);
  }

  // ---------- Iconos PWA (logo sobre obsidiana) ----------
  const logoSrc = findFile(DIRS.ui, 'Ecos del Ragnarök - Logo Oficial (Sin Fondo HD).png');
  ensureDir(path.join(ASSETS, 'icons'));
  if (logoSrc) {
    for (const [size, pad, name] of [
      [192, 0.06, 'icon-192.png'],
      [512, 0.06, 'icon-512.png'],
      [512, 0.18, 'icon-512-maskable.png'],
      [180, 0.08, 'apple-touch-icon.png'],
    ]) {
      const dest = path.join(ASSETS, 'icons', name);
      if (!FORCE && fs.existsSync(dest)) continue;
      const inner = Math.round(size * (1 - pad * 2));
      const logo = await sharp(logoSrc).trim().resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
      await sharp({ create: { width: size, height: size, channels: 4, background: '#070B12' } })
        .composite([{ input: logo, gravity: 'center' }])
        .png()
        .toFile(dest);
    }
  }

  // ---------- Fuentes ----------
  const fontsDir = path.join(PUB, 'fonts');
  ensureDir(fontsDir);
  for (const f of ['Cinzel-Bold.ttf', 'Cinzel-SemiBold.ttf', 'NotoSans-Regular.ttf', 'NotoSans-Bold.ttf', 'NotoSans-Italic.ttf', 'NotoSans-ExtraBold.ttf']) {
    const src = path.join(ROOT, 'fuentes', f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(fontsDir, f));
    else missing.push('fuentes/' + f);
  }

  console.log(`✔ Imágenes: ${converted} convertidas, ${skipped} al día. Arte Forja: ${forjaArt}/111 · Arte Bestias: ${bestiaArt}/40 (el resto usa fondo atmosférico).`);
  if (missing.length) console.log('Faltantes:', missing);
  if (!ok) {
    console.error('✘ Validación de datos falló');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

