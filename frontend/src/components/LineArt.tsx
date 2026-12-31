import { memo } from "react";

function series(count: number, render: (t: number, i: number) => React.ReactNode) {
  return Array.from({ length: count }, (_, i) => render(i / (count - 1), i));
}

// Each strand interpolates between two contours. Tighter spacing creates highlights.
export const Wave = memo(function Wave() {
  return (
    <svg className="wave" viewBox="0 0 910 340" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="thread" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="currentColor" stopOpacity="0"/>
          <stop offset=".28" stopColor="currentColor" stopOpacity=".24"/>
          <stop offset=".58" stopColor="currentColor" stopOpacity=".95"/>
          <stop offset=".85" stopColor="currentColor" stopOpacity=".68"/>
          <stop offset="1" stopColor="currentColor" stopOpacity=".25"/>
        </linearGradient>
        <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".9" fill="currentColor" opacity=".22"/>
        </pattern>
      </defs>
      <rect width="910" height="340" fill="url(#dots)"/>
      <g stroke="url(#thread)" strokeWidth=".9">
        {series(54, (t, i) => (
          <path key={i} opacity={.95 - .65 * t}
            d={`M0 ${240 - 95*t} C230 ${-65 + 460*t} ${325 + 80*t} ${385 - 220*t} ${515 + 40*t} ${130 + 75*t}
                S${747 + 30*t} ${164 - 325*t} 940 ${78 + 46*t}`}/>
        ))}
        {series(36, (t, i) => (
          <path key={i} opacity={.54 - .46*t}
            d={`M0 250 C350 ${220 + 160*t} 435 ${30 - 175*t} 600 ${140 + 115*t}
                S820 ${305 - 260*t} 940 ${170 - 150*t}`}/>
        ))}
      </g>
    </svg>
  );
});

export function Sculpture({ id }: { id: string }) {
  return (
    <svg className="sculpture" viewBox="-48 -40 96 80" stroke="currentColor" fill="none" strokeWidth="1.1" aria-hidden="true">
      {id === "tech" && series(11, (t, i) => (
        <path key={i} opacity={1 - t * .6} transform={`translate(0 ${t*37-18})`}
          d="M-36 0 0-17 36 0 0 17Z"/>
      ))}
      {id === "design" && series(36, (t,i) => (
        <ellipse key={i} rx="18" ry="31" transform={`rotate(${180*t}) translate(6 0)`}/>
      ))}
      {id === "marketing" && series(24, (t,i) => (
        <path key={i} d={`M-39 ${14+t*13} C-10 ${12-68*t} -13 ${69-65*t} 39 ${-33+46*t}`}/>
      ))}
      {id === "media" && series(20, (t,i) => (
        <rect key={i} x="-22" y="-22" width="44" height="44" rx="7"
          transform={`translate(${30*t-15} ${12-24*t}) rotate(${t*86}) scale(.9)`}/>
      ))}
      {id === "writing" && series(19, (t,i) => (
        <ellipse key={i} cx="0" cy={(t-.5)*63} rx={32*Math.sin(Math.acos(1-2*t))}
          ry={8*Math.sin(Math.PI*t)} transform="rotate(35)"/>
      ))}
    </svg>
  );
}
