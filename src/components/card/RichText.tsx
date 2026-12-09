import React from 'react';

interface RichTextProps {
  text: string;
  palette?: 'clase' | 'pacto' | 'forja' | 'bestia';
  className?: string;
}

function SymbolSvg({ ch, color }: { ch: '✦' | '◯' | '◈'; color: string }) {
  if (ch === '✦') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="inline-block align-[-0.14em] mx-[0.06em]"
        style={{ width: '0.92em', height: '0.92em', filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,0.9))' }}
        aria-label="Resonancia Total"
      >
        <polygon
          points="12,1 14.9,9.1 23,12 14.9,14.9 12,23 9.1,14.9 1,12 9.1,9.1"
          fill={color}
        />
      </svg>
    );
  }
  if (ch === '◯') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="inline-block align-[-0.14em] mx-[0.06em]"
        style={{ width: '0.88em', height: '0.88em', filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,0.9))' }}
        aria-label="Despliegue"
      >
        <circle cx="12" cy="12" r="8.5" fill="none" stroke={color} strokeWidth="2.8" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className="inline-block align-[-0.14em] mx-[0.06em]"
      style={{ width: '0.9em', height: '0.9em', filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,0.9))' }}
      aria-label="Enlace"
    >
      <polygon points="12,2 22,12 12,22 2,12" fill="none" stroke={color} strokeWidth="2.4" />
      <polygon points="12,7.2 16.8,12 12,16.8 7.2,12" fill={color} />
    </svg>
  );
}

function renderWithSymbols(str: string, symColor: string, keyPrefix: string) {
  const parts = str.split(/([✦◯◈])/g);
  return parts.map((p, idx) => {
    if (p === '✦' || p === '◯' || p === '◈') {
      return <SymbolSvg key={`${keyPrefix}-${idx}`} ch={p} color={symColor} />;
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{p}</React.Fragment>;
  });
}

export const RichText: React.FC<RichTextProps> = React.memo(({ text, palette = 'clase', className = '' }) => {
  if (!text) return null;

  const symColor =
    palette === 'pacto'
      ? '#F2F8FF'
      : palette === 'bestia'
        ? '#FDE047'
        : '#B4EEFF';

  const boldColor =
    palette === 'pacto'
      ? '#FAFCFF'
      : palette === 'bestia'
        ? '#FFF7ED'
        : '#F6FBFF';

  const italColor = palette === 'pacto' ? '#C4CEDC' : '#BCD0E0';

  const regex = /(\*\*.*?\*\*|\*[^*]+?\*)/g;
  const tokens: { text: string; style: 'reg' | 'bold' | 'ital' }[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) tokens.push({ text: text.slice(last, m.index), style: 'reg' });
    const raw = m[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ text: raw.slice(2, -2), style: 'bold' });
    } else {
      tokens.push({ text: raw.slice(1, -1), style: 'ital' });
    }
    last = m.index + raw.length;
  }
  if (last < text.length) tokens.push({ text: text.slice(last), style: 'reg' });

  return (
    <span className={className}>
      {tokens.map((t, i) => {
        if (t.style === 'bold') {
          return (
            <strong key={i} style={{ color: boldColor, fontWeight: 700 }}>
              {renderWithSymbols(t.text, symColor, `b${i}`)}
            </strong>
          );
        }
        if (t.style === 'ital') {
          return (
            <em key={i} style={{ color: italColor, fontStyle: 'italic' }}>
              {renderWithSymbols(t.text, symColor, `i${i}`)}
            </em>
          );
        }
        return <React.Fragment key={i}>{renderWithSymbols(t.text, symColor, `r${i}`)}</React.Fragment>;
      })}
    </span>
  );
});

RichText.displayName = 'RichText';

