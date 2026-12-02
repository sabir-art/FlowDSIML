/**
 * INSPECTOR-01 §3.2 et L62 §1 : drapeau de 18 × 13 px devant le nom d'une langue, dessiné en SVG (jamais en
 * emoji), coins de 2 px et filet léger. Décoratif : le nom de la langue est toujours écrit à côté.
 * L'arabe n'a pas de drapeau (aucun pays ne la représente seul) : un globe neutre à la place.
 */
const STRIPES: Record<string, { dir: 'v' | 'h'; colors: string[]; weights?: number[] }> = {
  fr: { dir: 'v', colors: ['#0055a4', '#ffffff', '#ef4135'] },
  it: { dir: 'v', colors: ['#009246', '#ffffff', '#ce2b37'] },
  de: { dir: 'h', colors: ['#000000', '#dd0000', '#ffce00'] },
  es: { dir: 'h', colors: ['#aa151b', '#f1bf00', '#aa151b'], weights: [1, 2, 1] },
  pt: { dir: 'v', colors: ['#006600', '#ff0000'], weights: [2, 3] },
};

export function Flag({ lang }: { lang: string }) {
  const code = lang.slice(0, 2).toLowerCase();
  const W = 18;
  const H = 13;
  const s = STRIPES[code];
  return (
    <svg className="insp-flag" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <clipPath id={`flag-clip-${code}`}>
        <rect width={W} height={H} rx="2" />
      </clipPath>
      <g clipPath={`url(#flag-clip-${code})`}>
        {s ? (
          (() => {
            const weights = s.weights ?? s.colors.map(() => 1);
            const total = weights.reduce((a, b) => a + b, 0);
            let at = 0;
            return s.colors.map((c, i) => {
              const size = ((s.dir === 'v' ? W : H) * weights[i]!) / total;
              const r =
                s.dir === 'v' ? (
                  <rect key={i} x={at} y={0} width={size} height={H} fill={c} />
                ) : (
                  <rect key={i} x={0} y={at} width={W} height={size} fill={c} />
                );
              at += size;
              return r;
            });
          })()
        ) : code === 'en' ? (
          // Royaume-Uni, simplifié à l'échelle de 18 px
          <>
            <rect width={W} height={H} fill="#012169" />
            <path d="M0 0L18 13M18 0L0 13" stroke="#ffffff" strokeWidth="2.6" />
            <path d="M0 0L18 13M18 0L0 13" stroke="#c8102e" strokeWidth="1" />
            <path d="M9 0V13M0 6.5H18" stroke="#ffffff" strokeWidth="4" />
            <path d="M9 0V13M0 6.5H18" stroke="#c8102e" strokeWidth="2.2" />
          </>
        ) : (
          <>
            <rect width={W} height={H} fill="var(--fd-insp-fill-hover)" />
            <circle cx="9" cy="6.5" r="4" fill="none" stroke="var(--fd-insp-meta)" strokeWidth="1" />
            <path
              d="M5 6.5H13M9 2.5C7 5 7 8 9 10.5M9 2.5C11 5 11 8 9 10.5"
              fill="none"
              stroke="var(--fd-insp-meta)"
              strokeWidth="0.8"
            />
          </>
        )}
      </g>
      <rect
        x="0.25"
        y="0.25"
        width={W - 0.5}
        height={H - 0.5}
        rx="2"
        fill="none"
        stroke="rgba(0,0,0,.15)"
        strokeWidth="0.5"
      />
    </svg>
  );
}
