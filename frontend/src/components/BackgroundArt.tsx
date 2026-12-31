/** A two-colour coastal engraving for the fictional client's letterhead. */
function Lighthouse() {
  return (
    <g transform="translate(232 35) scale(.86)" stroke="#224486" strokeWidth="1" fill="none" strokeLinecap="round">
      <circle cx="96" cy="32" r="17" fill="#dbe6fc" stroke="none" />
      <path d="M4 73h130M18 71l16-6 9-1 10-6 19-5 8 4 13-1 8 7 11 3 5 6" fill="#eef3fc" />
      <path d="M38 70l16-9-5 5 14-8-6 6 13-8-4 6 7-4-1 6 10-5 11 1 7 6 8 3m-49-4-8 5 18-6-8 6 18-7-7 6 16-6-8 6 15-4-7 5 13-2M15 76h22m6 0h18m15 0h43m-91 4h20m8 0h29m8 0h10m-59 4h18m7 0h10" />
      <path d="M63 55l4-35h10l4 36-8-3z" fill="#fff" />
      <path d="M74 21h3l4 35-5-2zM66 30h12v5H65zM64 44h15v5H64zM62 18h20v3H62zM65 10l7-6 7 6z" fill="#224486" />
      <path d="M72 1v4m-6 6v6m4-6v6m5-6v6m3-6v6m-16-3h20M40 63v-8l7-6 7 6v3m-7-9h12l5 6H54m-10 3v3m5-4v4m12-3v-2m-5 2v-2M10 35q5-3 9 1 3-6 9-6m0-9q4-2 7 1 2-4 6-5m66 29q4-1 6 2 2-5 7-5" />
    </g>
  );
}

/** The cover, sheets and clip share a viewBox so the illustration scales as one piece. */
export function BackgroundArt() {
  return (
    <svg className="folio" viewBox="0 0 540 420" role="img" aria-label="An illustrated Harbor House website brief with the budget marked for confirmation">
      <defs>
        <linearGradient id="cloth" x2=".8" y2="1">
          <stop stopColor="#547ded" />
          <stop offset=".42" stopColor="#274fbc" />
          <stop offset="1" stopColor="#103483" />
        </linearGradient>
        <linearGradient id="stationery" x2=".8" y2=".9">
          <stop stopColor="white" />
          <stop offset=".8" stopColor="#fafbff" />
          <stop offset="1" stopColor="#e8ecf4" />
        </linearGradient>
        <linearGradient id="steel" x2="1" y2=".1">
          <stop stopColor="#72809b" />
          <stop offset=".18" stopColor="#fafcff" />
          <stop offset=".45" stopColor="#7f8796" />
          <stop offset=".84" stopColor="#fff" />
          <stop offset="1" stopColor="#657389" />
        </linearGradient>
        <path id="cover" d="M0 10Q0 0 10 0H128Q136 0 142 7L154 21Q159 27 168 27H414Q424 27 424 37V319Q424 329 414 329H10Q0 329 0 319Z" />
        <pattern id="fibres" width="168" height="168" patternUnits="userSpaceOnUse">
          <image href="/paper-grain.svg" width="168" height="168" />
        </pattern>
        <path id="clip" d="M5 11V1a10 10 0 0 1 20 0v52a7 7 0 0 1-14 0V10" />
      </defs>
      <g transform="translate(64 39) rotate(7 212 164)">
        <use href="#cover" y="3" fill="#112966" className="folio-cover" />
        <use href="#cover" fill="url(#cloth)" stroke="#537ad3" />
        <use href="#cover" fill="url(#fibres)" opacity=".32" />
        <path d="M12 10V318m4 0V10" stroke="#102c73" opacity=".45" />
        <path d="M13 10V318m4 0V10" stroke="white" opacity=".26" />
        <text x="32" y="21" className="folio-code" fill="white">BR / 001</text>
        <path d="M380 46h25m-25 4h25m-25 4h25" stroke="#b7ccff" />
      </g>
      <g transform="translate(76 72)">
        <rect width="380" height="280" rx="3" fill="#dadee8" transform="rotate(3 190 140)" className="folio-paper" />
        <rect width="380" height="280" rx="3" fill="#f3f6fa" transform="rotate(-1 190 140)" className="folio-paper" />
        <g transform="rotate(-6 190 140)">
          <rect width="380" height="280" rx="3" fill="url(#stationery)" className="folio-paper" />
          <rect width="380" height="280" rx="3" fill="url(#fibres)" opacity=".12" />
          <g fill="#17243d">
            <text x="28" y="36" className="folio-code" fill="#214da8">PROJECT BRIEF</text>
            <text x="27" y="83" className="folio-title">Harbor House</text>
            <text x="29" y="106" fontSize="13">Website redesign</text>
            <Lighthouse />
            <path d="M28 127H352" stroke="#25395a" />
            <path d="M28 166H352M28 204H352M28 242H352" stroke="#d1d7e1" />
            <g className="folio-code" fill="#475877">
              <text x="28" y="151">SCOPE</text>
              <text x="28" y="189">LAUNCH</text>
              <text x="28" y="227">BUDGET</text>
            </g>
            <g fontSize="14" fontWeight="510">
              <text x="146" y="152">Rooms &amp; online booking</text>
              <text x="146" y="190">September 15</text>
              <text x="146" y="228" fill="#214da8">To confirm</text>
            </g>
            <path d="M210 213C153 206 119 225 143 233S242 234 227 218Q218 209 179 212" fill="none" stroke="#315bc3" strokeWidth="1.6" strokeLinecap="round" />
          </g>
          <g transform="translate(310 0) rotate(9)" fill="none" strokeLinecap="round">
            <use href="#clip" x="1.6" y="2" stroke="#11213d" strokeWidth="4" opacity=".18" />
            <use href="#clip" stroke="#596579" strokeWidth="3.8" />
            <use href="#clip" stroke="url(#steel)" strokeWidth="2.9" />
            <use href="#clip" stroke="white" strokeWidth=".8" opacity=".88" />
          </g>
        </g>
      </g>
    </svg>
  );
}
