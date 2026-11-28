/** Maisons et hôtel dessinés en SVG, posés sur le bord intérieur d'une case. */

function House() {
  return (
    <svg className="house" viewBox="0 0 20 20" aria-hidden>
      <path d="M10 1.5 19 9H1z" fill="#1e8f4e" />
      <path d="M3.2 8.6h13.6V19H3.2z" fill="#2ecc71" />
      <path d="M3.2 8.6h13.6v1.6H3.2z" fill="#15703c" opacity=".55" />
      <path d="M8.3 12.6h3.4V19H8.3z" fill="#0f5c31" />
      <path d="M10 1.5 19 9H1z" fill="none" stroke="#0b4626" strokeWidth="1" strokeLinejoin="round" />
      <path d="M3.2 8.6h13.6V19H3.2z" fill="none" stroke="#0b4626" strokeWidth="1" />
    </svg>
  );
}

function Hotel() {
  return (
    <svg className="hotel" viewBox="0 0 34 20" aria-hidden>
      <path d="M17 1 33 8H1z" fill="#a81d2b" />
      <path d="M3 7.6h28V19H3z" fill="#e0383e" />
      {[6, 12, 20, 26].map((x) => <rect key={x} x={x} y="10" width="3" height="3" rx=".5" fill="#ffe7a8" />)}
      <path d="M14.8 13.4h4.4V19h-4.4z" fill="#6d0f18" />
      <path d="M17 1 33 8H1z M3 7.6h28V19H3z" fill="none" stroke="#5c0a12" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

export default function Buildings({ houses }: { houses: number }) {
  if (houses <= 0) return null;
  return (
    <span className={`buildings ${houses === 5 ? 'has-hotel' : ''}`} title={houses === 5 ? 'Hôtel' : `${houses} maison${houses > 1 ? 's' : ''}`}>
      {houses === 5 ? <Hotel /> : Array.from({ length: houses }, (_, k) => <House key={k} />)}
    </span>
  );
}
