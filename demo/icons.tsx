const icons = {
  reorder: <path d="M3 6h2.5c5.5 0 7.5 12 13 12H21M3 18h2.5c2.4 0 3.8-2 5-4m3-4c1.5-2.6 2.8-4 5-4H21"/>,
  conflict: <><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/></>,
  remove: <><rect x="3" y="4" width="18" height="16" rx="4"/><path d="M8 12h8"/></>,
  trash: <path d="M4 6h16M9 6V3h6v3m-9 0 1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13m-8 4v7m4-7v7"/>,
  reset: <path d="M3 10a9 9 0 1 1 2.1 8M3 4v6h6"/>,
  check: <path d="m5 12 4.5 4.5L19 7"/>,
  checkCircle: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  plus: <path d="M5 12h14M12 5v14"/>,
  minus: <path d="M5 12h14"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  code: <path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16"/>,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2.4"/><path d="M4.5 15.5q-1-.5-1-2V6a3 3 0 0 1 3-3H14q1.5 0 2 1.5"/></>,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3"/>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></>,
  tools: <><path d="M3 6h9m5 0h4M3 18h4m5 0h9"/><circle cx="14.5" cy="6" r="2.5"/><circle cx="9.5" cy="18" r="2.5"/></>,
  branch: <><circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M6 7.5v9M18 7.5V9a3 3 0 0 1-3 3h-4a5 5 0 0 0-5 5"/></>,
};

export function Icon({name, size = 18}: {name: keyof typeof icons; size?: number}) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      className={'icon-' + name} stroke="currentColor" strokeWidth="1.85"
      strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>
  );
}

export function Wordmark() {
  return (
    <div className="wordmark">
      <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#087666"/>
        <path d="M7 25h3c8 0 8-14 16-14h3" stroke="#adf6d8" strokeWidth="4" fill="none" strokeLinecap="round"/>
        <path d="M7 11h3c8 0 8 14 16 14h3" stroke="#087666" strokeWidth="8" fill="none"/>
        <path d="M7 11h3c8 0 8 14 16 14h3" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round"/>
      </svg>
      Form Rebase
    </div>
  );
}

// Self-contained, decorative product glyphs for the three synthetic rows.
const illustrations = {
  42: <>
    <rect width="56" height="56" rx="14" fill="#e1f3eb"/>
    <ellipse cx="28" cy="43" rx="18" ry="3" fill="#20544d" opacity=".14"/>
    <g transform="rotate(-8,28,28)">
      <path d="M36 19c16-3 12 14-1 13" fill="none" stroke="#54877e" strokeWidth="5"/>
      <path d="M37 18c16-3 11 14-2 13" fill="none" stroke="#fffdf3" strokeWidth="3.5"/>
      <path d="M10 19q1 23 16 23t16-23" fill="#7bad9e"/>
      <path d="M10 19q1 20 15 20t14-20" fill="#fffdf3"/>
      <ellipse cx="26" cy="19" rx="16" ry="9" fill="#fdfcf4"/>
      <ellipse cx="26" cy="19" rx="14.4" ry="7.5" fill="#8d4e2c"/>
      <ellipse cx="26" cy="20" rx="13.4" ry="6.4" fill="#d58a48"/>
      <path d="M19 19q-4-5 4-4c3-4 11-2 10 2q6 5-11 7zm1 0q1-3 5-1-3-4 3-3 6 2-4 7z" fill="#fff4d8" fillRule="evenodd"/>
    </g>
  </>,
  17: <>
    <rect width="56" height="56" rx="14" fill="#fff0d6"/>
    <ellipse cx="28" cy="41" rx="19" ry="3.3" fill="#bd751c" opacity=".13"/>
    <g transform="rotate(-22,28,28)" stroke="#ae5921" strokeWidth="1.35" strokeLinejoin="round">
      <path fill="#f7af3e" d="M9 25Q6 36 17 42q-3-7 1-12zm38 0q3 11-8 17 3-7-1-12z"/>
      <path fill="#ed8a24" d="M16 17Q6 21 9 32q5-1 10 2l7-9zm24 0q10 4 7 15-5-1-10 2l-7-9z"/>
      <path fill="#ffb534" d="M23 13q-11-3-10 12l8 6q6-5 7-3l1-10zm10 0q11-3 10 12l-8 6q-6-5-7-3l-1-10z"/>
      <path fill="#e68124" d="M18 15Q22 9 28 10t10 5l-4 14q-6-2-12 0z"/>
      <path d="M22 16q5-4 11-1M23 20l5-1m-13 4 2-4m22 0 2 3" fill="none" stroke="#ffe48e" strokeWidth="2.1" strokeLinecap="round"/>
    </g>
  </>,
  25: <>
    <rect width="56" height="56" rx="14" fill="#fae8ef"/>
    <ellipse cx="28" cy="43" rx="20" ry="3.2" fill="#8d4649" opacity=".12"/>
    <path d="M10 25 31 13q14 1 16 9v16l-32 6z" fill="#b66633"/>
    <path d="M10 25 47 20v14l-33 6z" fill="#ffd589"/>
    <path d="M10 25 45 21v11l-31 6z" fill="#fff5ce"/>
    <path d="M10 25 31 13q13 0 16 8v4l-3 1q-2 8-5 .3l-26 5z" fill="#bb3f4c"/>
    <path d="M10 25 31 13q13 0 16 8l-35 7z" fill="#f3757e"/>
    <path d="M16 25 31 16q6-2 11 4z" fill="#fff2ce"/>
    <path d="M34 14q3-8 11-6-4 7-11 6" fill="#338672"/>
    <circle cx="30" cy="15" r="6" fill="#d44152"/>
    <circle cx="28" cy="13" r="1.7" fill="#ffa1a2"/>
    <circle cx="36" cy="18" r="4.3" fill="#783052"/>
    <circle cx="35" cy="16.5" r="1.4" fill="#d593b0"/>
  </>,
};

export type ProductId = keyof typeof illustrations;

export function Product({id}: {id: ProductId}) {
  return <svg className="product" aria-hidden="true" width="44" height="44" viewBox="0 0 56 56">
    {illustrations[id]}
  </svg>;
}
