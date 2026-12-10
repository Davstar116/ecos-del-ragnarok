import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import type { AnyCard, AtkType, BeastCard, ClassCard, ForgeCard, PactCard, Rarity, Rune, Runes } from '../../engine/cardTypes';
import { asset } from '../../data/db';
import { RichText } from './RichText';
import { CardBack } from './CardBack';

export interface CardLive {
  dur?: number;
  atk?: number;
  vid?: number;
  damage?: number;
  poison?: number;
  exhausted?: boolean;
  resonance?: boolean;
  connected?: boolean;
  chained?: boolean;
}

export interface GameCardProps {
  card: AnyCard;
  face?: 'front' | 'trophy' | 'back';
  detail?: 'compact' | 'full';
  live?: CardLive;
  className?: string;
  onClick?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  highlight?: 'green' | 'gold' | 'red' | null;
}

const RUNE_IMG: Record<Rune, string> = {
  R: '/assets/ui/runa_R.webp',
  Az: '/assets/ui/runa_Az.webp',
  V: '/assets/ui/runa_V.webp',
  Am: '/assets/ui/runa_Am.webp',
  Pr: '/assets/ui/runa_Pr.webp',
};

const ATK_IMG: Record<AtkType, string> = {
  Fisico: '/assets/ui/icono_fisico.webp',
  Distancia: '/assets/ui/icono_distancia.webp',
  Magico: '/assets/ui/icono_magico.webp',
};

const TYPE_LABEL: Record<string, string> = {
  EQ: 'EQUIPO',
  ES: 'ESTRUCTURA',
  TE: 'TÉCNICA',
  RE: 'RELÁMPAGO',
};

const RARITY_STYLE: Record<Rarity, { filter: string; bg: string; accent: string; border?: string }> = {
  Común: {
    filter: 'grayscale(0.88) brightness(0.95) contrast(1.06)',
    bg: 'radial-gradient(circle at 50% 35%, #2b3442 0%, #141a24 58%, #070b12 100%)',
    accent: '#8D99AE',
  },
  Frecuente: {
    filter: 'hue-rotate(-46deg) saturate(1.15) brightness(0.96)',
    bg: 'radial-gradient(circle at 50% 35%, #123b38 0%, #0b2224 58%, #070b12 100%)',
    accent: '#2EC4B6',
  },
  Rara: {
    filter: 'saturate(1.15) brightness(1.0)',
    bg: 'radial-gradient(circle at 50% 35%, #132c57 0%, #0c1933 58%, #070b12 100%)',
    accent: '#3A86FF',
  },
  Épica: {
    filter: 'hue-rotate(64deg) saturate(1.3) brightness(0.96)',
    bg: 'radial-gradient(circle at 50% 35%, #341957 0%, #1c0f33 58%, #070b12 100%)',
    accent: '#9B5DE5',
  },
  Legendaria: {
    filter: 'hue-rotate(178deg) sepia(0.35) saturate(2.1) brightness(1.06)',
    bg: 'radial-gradient(circle at 50% 35%, #523012 0%, #261608 58%, #070b12 100%)',
    accent: '#F4A261',
  },
  Absoluta: {
    filter: 'grayscale(0.92) brightness(0.38) contrast(1.55)',
    bg: 'radial-gradient(circle at 50% 35%, #3b0d17 0%, #14080d 55%, #050508 100%)',
    accent: '#E63946',
    border: 'inset 0 0 0 2px rgba(230,57,70,0.85), 0 0 18px rgba(230,57,70,0.45)',
  },
};

const TIER_STYLE: Record<1 | 2 | 3, { filter: string; bg: string; accent: string }> = {
  1: {
    filter: 'hue-rotate(160deg) sepia(0.35) saturate(1.3) brightness(0.88)',
    bg: 'radial-gradient(circle at 50% 35%, #3f2818 0%, #1d120b 58%, #070b12 100%)',
    accent: '#CD7F32',
  },
  2: {
    filter: 'hue-rotate(148deg) saturate(1.85) brightness(0.92)',
    bg: 'radial-gradient(circle at 50% 35%, #5c2410 0%, #290e07 58%, #070b12 100%)',
    accent: '#F97316',
  },
  3: {
    filter: 'hue-rotate(138deg) saturate(2.1) brightness(0.55) contrast(1.35)',
    bg: 'radial-gradient(circle at 50% 35%, #590c18 0%, #24050a 55%, #060408 100%)',
    accent: '#EF4444',
  },
};

const TROPHY_STYLE = {
  filter: 'hue-rotate(174deg) sepia(0.28) saturate(1.8) brightness(1.0)',
  bg: 'radial-gradient(circle at 50% 35%, #3b2d12 0%, #1c1608 58%, #070b12 100%)',
  accent: '#F59E0B',
};

function FallbackArt({ kind, subType, accent, compact }: { kind: string; subType?: string; accent: string; compact: boolean }) {
  const typeImg =
    subType && ['EQ', 'ES', 'TE', 'RE'].includes(subType) ? `/assets/ui/tipo_${subType}.webp` : null;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      {/* Subtle Nordic rune circle watermark */}
      <svg
        viewBox="0 0 200 200"
        className="absolute w-[82%] opacity-20"
        style={{ top: '18%' }}
      >
        <circle cx="100" cy="100" r="88" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="6 4" />
        <circle cx="100" cy="100" r="68" fill="none" stroke={accent} strokeWidth="1" />
        <polygon points="100,16 172,140 28,140" fill="none" stroke={accent} strokeWidth="1.1" opacity="0.6" />
        <polygon points="100,184 172,60 28,60" fill="none" stroke={accent} strokeWidth="1.1" opacity="0.6" />
      </svg>

      {typeImg ? (
        <img
          src={typeImg}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          className="relative -mt-[12%] w-[44%] object-contain opacity-90"
          style={{ filter: compact ? undefined : `drop-shadow(0 0 18px ${accent})` }}
        />
      ) : (
        <svg
          viewBox="0 0 120 120"
          className="relative -mt-[12%] w-[44%] opacity-85"
          style={{ filter: compact ? undefined : `drop-shadow(0 0 14px ${accent})` }}
        >
          {kind === 'trophy' ? (
            <path
              d="M32 24h56v24c0 18-12 31-28 34-16-3-28-16-28-34V24zm-12 8h12v18c-8 0-12-5-12-12v-6zm68 0h12v6c0 7-4 12-12 12V32zM48 84h24v10H48V84zm-10 10h44v8H38v-8z"
              fill={accent}
            />
          ) : (
            <path
              d="M60 16c-22 0-38 16-38 38 0 14 7 24 14 30v14h10v-8h8v8h12v-8h8v8h10V84c7-6 14-16 14-30 0-22-16-38-38-38zm-14 44a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm28 0a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm-14 6l6 12H54l6-12z"
              fill={accent}
            />
          )}
        </svg>
      )}
    </div>
  );
}

function RuneSockets({ runas, compact }: { runas: Runes; compact: boolean }) {
  const size = compact ? '15.8%' : '10.6%';
  const sockets: { key: keyof Runes; left: string; top: string }[] = [
    { key: 'up', left: '50%', top: '5.1%' },
    { key: 'down', left: '50%', top: '94.3%' },
    { key: 'left', left: '8.4%', top: '50%' },
    { key: 'right', left: '91.6%', top: '50%' },
  ];

  return (
    <>
      {sockets.map(({ key, left, top }) => {
        const r = runas[key];
        if (!r) {
          if (compact) return null;
          return (
            <div
              key={key}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-500/25 bg-slate-950/60"
              style={{ left, top, width: '5.2%', aspectRatio: '1/1' }}
            />
          );
        }
        return (
          <img
            key={key}
            src={RUNE_IMG[r]}
            alt={r}
            draggable={false}
            loading="lazy"
            decoding="async"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
            style={{ left, top, width: size, aspectRatio: '1/1' }}
          />
        );
      })}
    </>
  );
}

function StatCircles({
  dur,
  atk,
  tipoAtk,
  vid,
  live,
  compact,
}: {
  dur: number | null;
  atk: number | null;
  tipoAtk: AtkType | null;
  vid: number | null;
  live?: CardLive;
  compact: boolean;
}) {
  const effDur = live?.dur ?? dur;
  const effAtk = live?.atk ?? atk;
  const effVid = live?.vid ?? vid;

  const items: { idx: number; icon: string; val: number; base: number }[] = [];
  if (effDur !== null && dur !== null) items.push({ idx: 0, icon: '/assets/ui/icono_dur.webp', val: effDur, base: dur });
  if (effAtk !== null && atk !== null && atk > 0 && tipoAtk)
    items.push({ idx: 1, icon: ATK_IMG[tipoAtk], val: effAtk, base: atk });
  if (effVid !== null && vid !== null) items.push({ idx: 2, icon: '/assets/ui/icono_vid.webp', val: effVid, base: vid });

  if (!items.length) return null;

  // Exact centers from ensamblar_cartas.py: (982,2057), (1214,2057), (1446,2057) over 1762x2400
  const xs = [55.73, 68.9, 82.07];

  return (
    <>
      {items.map((it) => {
        const cx = `${xs[it.idx]}%`;
        const valColor =
          it.val > it.base ? '#4ADE80' : it.val < it.base ? '#F87171' : '#F4FAFF';
        return (
          <React.Fragment key={it.idx}>
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center"
              style={{
                left: cx,
                top: '85.7%',
                width: compact ? '15.2%' : '10.1%',
                aspectRatio: '1/1',
                background: 'rgba(10,18,30,0.84)',
                border: '1.5px solid rgba(155,220,250,0.75)',
              }}
            >
              <img
                src={it.icon}
                alt=""
                draggable={false}
                loading="lazy"
                decoding="async"
                className="w-[84%] h-[84%] object-contain"
              />
            </div>
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center font-extrabold leading-none"
              style={{
                left: cx,
                top: '91.2%',
                fontSize: compact ? '9.8cqw' : '3.8cqw',
                color: valColor,
                textShadow: '0 1px 3px rgba(0,0,0,0.98), 0 0 6px rgba(0,0,0,0.95)',
              }}
            >
              {it.val}
            </div>
          </React.Fragment>
        );
      })}
    </>
  );
}

function getFooterText(card: AnyCard): string {
  const num = card.id.replace(/^\D+/, '');
  if (card.kind === 'clase') return `Ecos del Ragnarök®  ·  Clases  ·  ${card.id} (${num}/10)  ·  2026`;
  if (card.kind === 'pacto') return `Ecos del Ragnarök®  ·  Pactos Divinos  ·  ${card.id} (${num}/15)  ·  2026`;
  if (card.kind === 'forja') return `Ecos del Ragnarök®  ·  Mazo de la Forja  ·  ${card.id} (${num}/111)  ·  2026`;
  return `Ecos del Ragnarök®  ·  Bestias y Trofeos  ·  ${card.id} (${num}/40)  ·  2026`;
}

function CardFaceContent({
  card,
  face,
  detail,
  live,
}: {
  card: AnyCard;
  face: 'front' | 'trophy';
  detail: 'compact' | 'full';
  live?: CardLive;
}) {
  const compact = detail === 'compact';

  // Determine frame, art, title, subtitle, runes, stats, body
  let frameSrc = '/assets/ui/marco_clases.webp';
  let frameFilter: string | undefined;
  let fallbackBg = 'radial-gradient(circle at 50% 35%, #192b45 0%, #0a1320 65%, #070b12 100%)';
  let accent = '#38BDF8';
  let extraBorder: string | undefined;

  let artUrl: string | null = null;
  let artDy = 0;
  let artZoom = 1.02;
  let title = '';
  let subtitle = '';
  let runas: Runes | null = null;
  let topRuneOnly: Rune | null = null;
  let dur: number | null = null;
  let atk: number | null = null;
  let tipoAtk: AtkType | null = null;
  let vid: number | null = null;
  let cost: number | null = null;
  let forgeType: string | null = null;
  let bodyNode: React.ReactNode = null;
  let hasStats = false;

  if (card.kind === 'clase') {
    const c = card as ClassCard;
    artUrl = asset(c.arte);
    artDy = c.dy;
    artZoom = c.zoom;
    title = c.nombre;
    subtitle = c.reino;
    topRuneOnly = c.runaArriba;
    dur = c.dur;
    atk = c.atk;
    tipoAtk = c.tipoAtk;
    vid = c.vid;
    hasStats = true;
    const len = (c.notaAtaque + c.habilidad).length;
    const fs = len > 175 ? '2.25cqw' : len > 130 ? '2.5cqw' : '2.75cqw';
    bodyNode = (
      <div style={{ fontSize: fs, lineHeight: 1.2 }} className="text-[#E0ECF6] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
        {c.notaAtaque && (
          <p className="mb-[0.35em]">
            <RichText text={c.notaAtaque} palette="clase" />
          </p>
        )}
        <p>
          <RichText text={c.habilidad} palette="clase" />
        </p>
      </div>
    );
  } else if (card.kind === 'pacto') {
    const p = card as PactCard;
    frameSrc = '/assets/ui/marco_pactos.webp';
    artUrl = asset(p.arte);
    artDy = p.dy;
    artZoom = p.zoom;
    title = p.nombre;
    subtitle = p.titulo;
    const len = p.efecto.length;
    const fs = len > 200 ? '2.15cqw' : len > 150 ? '2.45cqw' : '2.7cqw';
    bodyNode = (
      <div className="flex h-full flex-col items-center justify-center text-center">
        {p.frecuencia && (
          <>
            <div
              className="font-bold tracking-wider text-[#D6E2F0] uppercase"
              style={{ fontSize: '2.05cqw', textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
            >
              PACTO DIVINO · {p.frecuencia}
            </div>
            <div className="my-[1.2%] h-[1px] w-[52%] bg-slate-300/45" />
          </>
        )}
        <p style={{ fontSize: fs, lineHeight: 1.21 }} className="text-[#E6ECF4] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          <RichText text={p.efecto} palette="pacto" />
        </p>
      </div>
    );
  } else if (card.kind === 'forja') {
    const f = card as ForgeCard;
    const st = RARITY_STYLE[f.rareza] || RARITY_STYLE.Común;
    frameFilter = st.filter;
    fallbackBg = st.bg;
    accent = st.accent;
    extraBorder = st.border;
    artUrl = asset(f.arte);
    artDy = f.dy;
    artZoom = f.zoom;
    title = f.nombre;
    subtitle = `${TYPE_LABEL[f.tipo] || f.tipo} · ${f.rareza.toUpperCase()}`;
    cost = f.coste;
    forgeType = f.tipo;
    if (f.tipo !== 'RE') {
      runas = f.runas;
      dur = f.dur;
      atk = f.atk;
      tipoAtk = f.tipoAtk;
      vid = f.vid;
      hasStats = dur !== null || vid !== null;
    }
    const len = f.efecto.length;
    const fs = len > 235 ? '1.95cqw' : len > 175 ? '2.2cqw' : len > 125 ? '2.45cqw' : '2.65cqw';
    bodyNode = (
      <div style={{ fontSize: fs, lineHeight: 1.19 }} className="text-[#E0ECF6] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
        <RichText text={f.efecto} palette="forja" />
      </div>
    );
  } else {
    const b = card as BeastCard;
    if (face === 'trophy') {
      frameFilter = TROPHY_STYLE.filter;
      fallbackBg = TROPHY_STYLE.bg;
      accent = TROPHY_STYLE.accent;
      artUrl = asset(b.trofeo.arte);
      artDy = b.trofeo.dy;
      artZoom = b.trofeo.zoom;
      title = b.trofeo.nombre;
      subtitle = `TROFEO · ${TYPE_LABEL[b.trofeo.tipo] || b.trofeo.tipo}`;
      runas = b.trofeo.runas;
      dur = b.trofeo.dur;
      vid = b.trofeo.vid;
      hasStats = true;
      const len = b.trofeo.efecto.length;
      const fs = len > 170 ? '2.2cqw' : '2.55cqw';
      bodyNode = (
        <div style={{ fontSize: fs, lineHeight: 1.2 }} className="text-[#FEF3C7] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          <RichText text={b.trofeo.efecto} palette="bestia" />
        </div>
      );
    } else {
      const st = TIER_STYLE[b.tier];
      frameFilter = st.filter;
      fallbackBg = st.bg;
      accent = st.accent;
      artUrl = asset(b.arte);
      artDy = b.dy;
      artZoom = b.zoom;
      title = b.nombre;
      subtitle = b.tier === 3 ? 'TIER 3 · JEFE DEL RAGNARÖK' : `TIER ${b.tier} · BESTIA ${b.nivel.toUpperCase()}`;
      dur = b.dur;
      vid = b.vid;
      hasStats = true;
      const textAll = `**Agro:** ${b.agro} **Cataclismo:** ${b.cataclismo}`;
      const fs = textAll.length > 190 ? '2.1cqw' : '2.4cqw';
      bodyNode = (
        <div style={{ fontSize: fs, lineHeight: 1.19 }} className="text-[#FFEDD5] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          <p className="mb-[0.3em]">
            <RichText text={`**Agro:** ${b.agro}`} palette="bestia" />
          </p>
          <p>
            <RichText text={`**Cataclismo:** ${b.cataclismo}`} palette="bestia" />
          </p>
        </div>
      );
    }
  }

  const titleLen = title.length;
  const titleSize = compact
    ? titleLen > 18
      ? '6.1cqw'
      : '7.2cqw'
    : titleLen > 24
      ? '3.9cqw'
      : titleLen > 16
        ? '4.6cqw'
        : '5.5cqw';

  return (
    /* Master 1762x2400 canvas mapped inside 63:88 net cut (1608x2246) */
    <div
      className="absolute bg-black"
      style={{
        width: `${(1762 / 1608) * 100}%`,
        height: `${(2400 / 2246) * 100}%`,
        left: `${(-77 / 1608) * 100}%`,
        top: `${(-77 / 2246) * 100}%`,
      }}
    >
      {/* Safe-scale front composition (0.970, shiftY -22px) */}
      <div
        className="absolute inset-0"
        style={{
          transform: detail === 'full' ? 'translateY(-0.92%) scale(0.97)' : 'scale(1.0)',
          transformOrigin: 'center center',
        }}
      >
        {/* Art window CAJA_ARTE = (155,145)-(1607,2255) */}
        <div
          className="absolute overflow-hidden"
          style={{
            left: '8.8%',
            top: '6.04%',
            width: '82.4%',
            height: '87.92%',
            background: fallbackBg,
          }}
        >
          {artUrl ? (
            <img
              src={artUrl}
              alt={title}
              draggable={false}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              style={{
                transform: `translateY(${(artDy / 2110) * 100}%) scale(${artZoom})`,
              }}
            />
          ) : (
            <FallbackArt
              kind={card.kind === 'bestia' && face === 'trophy' ? 'trophy' : card.kind}
              subType={forgeType || undefined}
              accent={accent}
              compact={compact}
            />
          )}
        </div>

        {/* Official Semi Full-Art Frame Overlay */}
        <img
          src={frameSrc}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-fill"
          style={frameFilter ? { filter: frameFilter } : undefined}
        />

        {/* Absoluta crimson/gold inner edge glow */}
        {extraBorder && (
          <div
            className="pointer-events-none absolute rounded-[3%]"
            style={{ inset: '4.5%', boxShadow: extraBorder }}
          />
        )}

        {/* Top Rune for Classes */}
        {topRuneOnly && (
          <img
            src={RUNE_IMG[topRuneOnly]}
            alt={topRuneOnly}
            draggable={false}
            loading="lazy"
            decoding="async"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
            style={{ left: '50%', top: '5.1%', width: compact ? '15.8%' : '10.9%', aspectRatio: '1/1' }}
          />
        )}

        {/* 4 Directional Runes for Forja & Trophies */}
        {runas && <RuneSockets runas={runas} compact={compact} />}

        {/* Sacrifice Cost Badge (Forja) */}
        {cost !== null && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
            style={{ left: '15.2%', top: '12.5%', width: compact ? '20.5%' : '13.5%', aspectRatio: '1/1' }}
          >
            <img
              src="/assets/ui/icono_coste.webp"
              alt=""
              draggable={false}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
            />
            <span
              className="absolute font-extrabold text-white leading-none"
              style={{ fontSize: compact ? '10.5cqw' : '5.2cqw', textShadow: '0 1px 4px #000, 0 0 8px #000' }}
            >
              {cost}
            </span>
          </div>
        )}

        {/* Forge Type Badge (top-right) */}
        {forgeType && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full bg-slate-950/85 border border-slate-400/50"
            style={{ left: '84.8%', top: '12.5%', width: compact ? '15.8%' : '10.5%', aspectRatio: '1/1' }}
          >
            <img
              src={`/assets/ui/tipo_${forgeType}.webp`}
              alt={forgeType}
              draggable={false}
              loading="lazy"
              decoding="async"
              className="w-[82%] h-[82%] object-contain"
            />
          </div>
        )}

        {/* Title Plaque — center (881, 317) */}
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center text-center px-1"
          style={{ top: '13.2%', width: '58%' }}
        >
          <span
            className="font-epic font-bold uppercase tracking-wide leading-tight line-clamp-1"
            style={{
              fontSize: titleSize,
              color: card.kind === 'pacto' ? '#F8FAFE' : '#F0F7FF',
              textShadow: '0 2px 4px rgba(5,10,18,0.95)',
            }}
          >
            {title}
          </span>
        </div>

        {/* Subtitle Plaque — center (881, 464) */}
        {!compact && (
          <div
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center text-center"
            style={{ top: '19.33%', width: '48%' }}
          >
            <span
              className="font-epic font-semibold uppercase tracking-wider line-clamp-1"
              style={{
                fontSize: '2.35cqw',
                color: card.kind === 'pacto' ? '#D4E0EE' : '#C0EAFC',
                textShadow: '0 1px 3px rgba(5,10,18,0.95)',
              }}
            >
              {subtitle}
            </span>
          </div>
        )}

        {/* Body Text Box (only in full detail) */}
        {!compact && (
          <div
            className="pointer-events-none absolute overflow-hidden"
            style={{
              left: card.kind === 'pacto' ? '16.8%' : '15.8%',
              top: '69.8%',
              width: '66.4%',
              height: '15.1%',
            }}
          >
            {hasStats && (
              /* Reserve bottom-right space for the 3 stat circles */
              <div
                style={{
                  float: 'right',
                  width: '51%',
                  height: '44%',
                  marginTop: '12.5%',
                }}
              />
            )}
            {bodyNode}
          </div>
        )}

        {/* Stat Circles + Number Ovals */}
        {hasStats && (
          <StatCircles
            dur={dur}
            atk={atk}
            tipoAtk={tipoAtk}
            vid={vid}
            live={live}
            compact={compact}
          />
        )}
      </div>

      {/* Legal Footer (full detail only) */}
      {!compact && (
        <div
          className="pointer-events-none absolute font-bold tracking-tight"
          style={{
            right: '7.15%',
            top: '95.4%',
            transform: 'translateY(-50%)',
            fontSize: '1.65cqw',
            color: card.kind === 'pacto' ? '#D6DEE8' : '#CADEEE',
          }}
        >
          {getFooterText(card)}
        </div>
      )}
    </div>
  );
}

export const GameCard: React.FC<GameCardProps> = React.memo(
  ({
    card,
    face = 'front',
    detail = 'compact',
    live,
    className = '',
    onClick,
    onLongPress,
    selected = false,
    highlight = null,
  }) => {
    const timerRef = useRef<number | null>(null);
    const longPressedRef = useRef(false);

    const startPress = () => {
      longPressedRef.current = false;
      if (!onLongPress) return;
      timerRef.current = window.setTimeout(() => {
        longPressedRef.current = true;
        onLongPress();
      }, 420);
    };

    const cancelPress = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const handleClick = () => {
      if (longPressedRef.current) {
        longPressedRef.current = false;
        return;
      }
      onClick?.();
    };

    if (face === 'back') {
      const deck = card.kind === 'pacto' ? 'pacto' : card.kind === 'clase' ? 'clase' : card.kind === 'bestia' ? 'bestia' : 'forja';
      return (
        <div
          onClick={handleClick}
          className={`relative w-full ${className}`}
        >
          <CardBack deck={deck} />
        </div>
      );
    }

    const ringClass = selected
      ? 'ring-2 ring-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.6)]'
      : highlight === 'gold'
        ? 'ring-2 ring-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.55)]'
        : highlight === 'green'
          ? 'ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.5)]'
          : highlight === 'red'
            ? 'ring-2 ring-rose-500 shadow-[0_0_18px_rgba(244,63,94,0.6)]'
            : live?.resonance
              ? 'ring-2 ring-amber-300/90 shadow-[0_0_18px_rgba(251,191,36,0.55)]'
              : '';

    const isBeastFlip = card.kind === 'bestia';

    return (
      <div
        onClick={handleClick}
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerLeave={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={(e) => {
          if (onLongPress) {
            e.preventDefault();
            onLongPress();
          }
        }}
        className={`relative w-full aspect-[63/88] overflow-hidden rounded-[5.5%] select-none transition-shadow ${ringClass} ${onClick || onLongPress ? 'cursor-pointer' : ''} ${className}`}
        style={{ containerType: 'inline-size' }}
      >
        {isBeastFlip ? (
          <motion.div
            className="relative h-full w-full"
            initial={false}
            animate={{ rotateY: face === 'trophy' ? 180 : 0 }}
            transition={{ duration: 0.5, type: 'spring', stiffness: 220, damping: 24 }}
            style={{ transformStyle: 'preserve-3d' }}
          >
            <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
              <CardFaceContent card={card} face="front" detail={detail} live={live} />
            </div>
            <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
              <CardFaceContent card={card} face="trophy" detail={detail} live={live} />
            </div>
          </motion.div>
        ) : (
          <CardFaceContent card={card} face={face} detail={detail} live={live} />
        )}

        {/* Live overlays: Exhausted / Chained */}
        {live?.exhausted && (
          <div className="pointer-events-none absolute inset-0 bg-slate-950/45 backdrop-saturate-50 flex items-center justify-center">
            <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-300 border border-slate-500/40">
              {live.chained ? 'Encadenada' : 'Agotada'}
            </span>
          </div>
        )}

        {/* Resonance ✦ Badge */}
        {live?.resonance && (
          <div
            className="pointer-events-none absolute right-[5%] top-[5%] flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-[0_0_12px_rgba(251,191,36,0.95)]"
            title="Resonancia Total"
          >
            ✦
          </div>
        )}

        {/* Connected to Core indicator */}
        {live?.connected && !live?.resonance && (
          <div
            className="pointer-events-none absolute left-[5%] top-[5%] h-2.5 w-2.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38BDF8] ring-1 ring-white/80"
            title="Conectada al Núcleo"
          />
        )}

        {/* Damage Tokens (Fichas) */}
        {live && (live.damage ?? 0) > 0 && (
          <div className="pointer-events-none absolute left-[5%] bottom-[6%] flex flex-wrap gap-0.5 max-w-[52%]">
            {Array.from({ length: Math.min(live.damage ?? 0, 6) }).map((_, i) => (
              <span
                key={i}
                className="h-3 w-3 rounded-full bg-rose-500 border border-rose-200 shadow-[0_0_6px_rgba(244,63,94,0.9)]"
              />
            ))}
            {(live.damage ?? 0) > 6 && (
              <span className="rounded bg-rose-600 px-1 text-[9px] font-bold text-white">+{live.damage! - 6}</span>
            )}
          </div>
        )}

        {/* Poison Badge */}
        {live && (live.poison ?? 0) > 0 && (
          <div
            className="pointer-events-none absolute right-[5%] top-[24%] rounded-full bg-emerald-600/95 px-1.5 py-0.5 text-[9px] font-extrabold text-white shadow border border-emerald-300/60"
            title="Veneno"
          >
            ☠{live.poison}
          </div>
        )}
      </div>
    );
  },
);

GameCard.displayName = 'GameCard';

