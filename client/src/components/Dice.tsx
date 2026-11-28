import { useEffect, useState } from 'react';

/** Positions des points (grille 3×3, index 0-8) pour chaque face. */
const PIPS: Record<number, number[]> = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

function Die({ value, rolling, delay }: { value: number; rolling: boolean; delay: number }) {
  const [face, setFace] = useState(value);
  useEffect(() => {
    if (!rolling) { setFace(value); return; }
    const t = setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 70);
    return () => clearInterval(t);
  }, [rolling, value]);
  return (
    <span className={`die ${rolling ? 'rolling' : 'landed'}`} style={{ animationDelay: `${delay}ms` }} key={rolling ? 'r' : `v${value}`}>
      {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[face]?.includes(i) ? 'on' : ''} />)}
    </span>
  );
}

export default function Dice({ dice, rolling, double }: { dice: [number, number] | null; rolling: boolean; double?: boolean }) {
  const [a, b] = dice ?? [1, 1];
  return (
    <div className={`dice ${!dice && !rolling ? 'idle' : ''} ${double && !rolling ? 'double' : ''}`} aria-label={dice ? `Dés : ${a} et ${b}` : 'Dés'}>
      <Die value={a} rolling={rolling} delay={0} />
      <Die value={b} rolling={rolling} delay={60} />
    </div>
  );
}
