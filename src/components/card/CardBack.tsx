import React from 'react';

interface CardBackProps {
  deck?: 'clase' | 'pacto' | 'forja' | 'bestia';
  className?: string;
  onClick?: () => void;
}

export const CardBack: React.FC<CardBackProps> = React.memo(({ deck = 'forja', className = '', onClick }) => {
  const src = deck === 'pacto' ? '/assets/ui/reverso_pactos.webp' : '/assets/ui/reverso_clases.webp';
  const filter =
    deck === 'forja'
      ? 'hue-rotate(-14deg) saturate(0.95) brightness(0.92)'
      : deck === 'bestia'
        ? 'hue-rotate(140deg) saturate(1.45) brightness(0.82)'
        : undefined;

  return (
    <div
      onClick={onClick}
      className={`relative aspect-[63/88] overflow-hidden rounded-[6%] bg-[#070B12] select-none shadow-md ${className}`}
    >
      <img
        src={src}
        alt="Reverso de carta"
        draggable={false}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover scale-[1.07]"
        style={filter ? { filter } : undefined}
      />
      <img
        src="/assets/ui/logo.webp"
        alt=""
        draggable={false}
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute left-1/2 top-[15%] w-[36%] -translate-x-1/2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
      />
    </div>
  );
});

CardBack.displayName = 'CardBack';

