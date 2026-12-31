import { useEffect, useRef, useState } from "react";
import { Bell, FolderKanban, Link2, Zap } from "lucide-react";

/**
 * Scroll-reveal hook using IntersectionObserver with reduced-motion fallback.
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14, rootMargin: "0px 0px -30px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return { ref, visible };
}

/**
 * Reusable animated circular SVG progress ring (overview header, project cards).
 */
export function ReadinessRing({
  percent,
  size = 56,
  stroke = 5,
  label,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div
      className="readiness-ring"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${clamped}% ready`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
        />
        <circle
          className="ring-progress"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          style={{
            strokeDashoffset: offset,
            ["--ring-c" as string]: c,
            ["--ring-o" as string]: offset,
          }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-center mono">
        <strong>{clamped}%</strong>
        {label && <span>{label}</span>}
      </div>
    </div>
  );
}

/**
 * Custom layered geometric mini-illustrations for the 5 project categories.
 */
export function CategoryIllustration({ id }: { id: string }) {
  if (id === "tech") {
    return (
      <svg className="cat-art" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <rect className="art-layer-back" x="14" y="14" width="84" height="46" rx="8" fill="var(--accent-soft)" stroke="var(--accent-border)" />
        <rect className="art-layer-front" x="24" y="8" width="82" height="46" rx="8" fill="var(--surface)" stroke="var(--cat-tech)" strokeWidth="1.5" />
        <circle cx="34" cy="17" r="2.2" fill="var(--cat-tech)" opacity="0.5" />
        <circle cx="41" cy="17" r="2.2" fill="var(--amber)" opacity="0.7" />
        <circle cx="48" cy="17" r="2.2" fill="var(--border)" />
        <rect x="33" y="26" width="32" height="6" rx="3" fill="var(--cat-tech)" opacity="0.2" />
        <rect className="art-pulse-bar" x="33" y="37" width="48" height="5" rx="2.5" fill="var(--cat-tech)" />
        <rect x="70" y="24" width="26" height="20" rx="5" fill="var(--accent-soft)" stroke="var(--cat-tech)" strokeOpacity="0.4" />
        <path d="M78 34l3.5 3.5L88 31" stroke="var(--cat-tech)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (id === "design") {
    return (
      <svg className="cat-art" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <rect className="art-swatch s1" x="22" y="16" width="34" height="42" rx="7" fill="color-mix(in srgb, var(--cat-design) 14%, var(--surface))" stroke="var(--cat-design)" strokeOpacity="0.35" transform="rotate(-10 39 37)" />
        <rect className="art-swatch s2" x="43" y="11" width="34" height="44" rx="7" fill="var(--surface)" stroke="var(--cat-design)" strokeWidth="1.5" />
        <circle cx="60" cy="27" r="9" fill="color-mix(in srgb, var(--cat-design) 18%, transparent)" stroke="var(--cat-design)" strokeWidth="1.4" />
        <rect x="50" y="42" width="20" height="4" rx="2" fill="var(--cat-design)" opacity="0.55" />
        <circle className="art-node" cx="89" cy="22" r="10" fill="var(--cat-design)" opacity="0.16" />
        <path className="art-node" d="M84 48 L96 18 L100 22 L88 52 Z" fill="var(--cat-design)" opacity="0.82" />
      </svg>
    );
  }

  if (id === "marketing") {
    return (
      <svg className="cat-art" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <rect x="16" y="10" width="88" height="48" rx="9" fill="var(--surface)" stroke="color-mix(in srgb, var(--cat-marketing) 35%, var(--line))" strokeWidth="1.4" />
        <rect className="art-bar b1" x="28" y="38" width="10" height="12" rx="3" fill="color-mix(in srgb, var(--cat-marketing) 28%, transparent)" />
        <rect className="art-bar b2" x="44" y="30" width="10" height="20" rx="3" fill="color-mix(in srgb, var(--cat-marketing) 48%, transparent)" />
        <rect className="art-bar b3" x="60" y="24" width="10" height="26" rx="3" fill="color-mix(in srgb, var(--cat-marketing) 72%, transparent)" />
        <rect className="art-bar b4" x="76" y="17" width="10" height="33" rx="3" fill="var(--cat-marketing)" />
        <path className="art-trend" d="M29 33 L49 24 L65 20 L84 12" stroke="var(--cat-marketing)" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 3" />
        <circle className="art-ping" cx="92" cy="18" r="4" fill="var(--cat-marketing)" />
      </svg>
    );
  }

  if (id === "media") {
    return (
      <svg className="cat-art" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <rect x="14" y="10" width="92" height="34" rx="8" fill="var(--surface)" stroke="color-mix(in srgb, var(--cat-media) 45%, var(--line))" strokeWidth="1.5" />
        <rect x="20" y="15" width="38" height="24" rx="5" fill="color-mix(in srgb, var(--cat-media) 14%, transparent)" />
        <path d="M35 21 L46 27 L35 33 Z" fill="var(--cat-media)" />
        <rect x="64" y="19" width="34" height="4" rx="2" fill="var(--cat-media)" opacity="0.55" />
        <rect x="64" y="27" width="22" height="4" rx="2" fill="var(--border)" />
        {/* Timeline strip */}
        <rect x="14" y="49" width="92" height="10" rx="5" fill="color-mix(in srgb, var(--cat-media) 12%, var(--input))" />
        <rect x="20" y="51" width="28" height="6" rx="3" fill="var(--cat-media)" opacity="0.8" />
        <rect x="52" y="51" width="22" height="6" rx="3" fill="var(--cat-media)" opacity="0.45" />
        <rect className="art-playhead" x="46" y="45" width="3" height="18" rx="1.5" fill="var(--ink)" />
      </svg>
    );
  }

  return (
    <svg className="cat-art" viewBox="0 0 120 68" fill="none" aria-hidden="true">
      <rect className="art-layer-back" x="22" y="12" width="66" height="48" rx="7" fill="color-mix(in srgb, var(--cat-writing) 10%, var(--surface))" stroke="var(--cat-writing)" strokeOpacity="0.28" transform="rotate(-4 55 36)" />
      <rect className="art-layer-front" x="30" y="8" width="66" height="50" rx="7" fill="var(--surface)" stroke="var(--cat-writing)" strokeWidth="1.5" />
      <rect x="40" y="18" width="26" height="5" rx="2.5" fill="var(--cat-writing)" />
      <rect className="art-write-line" x="40" y="29" width="46" height="4" rx="2" fill="var(--border)" />
      <rect x="40" y="37" width="40" height="4" rx="2" fill="color-mix(in srgb, var(--cat-writing) 30%, var(--line))" />
      <rect x="40" y="45" width="32" height="4" rx="2" fill="var(--border)" />
      <circle cx="89" cy="48" r="10" fill="var(--surface)" stroke="var(--cat-writing)" strokeWidth="1.4" />
      <path d="M85 48.5l2.5 2.5 5-5" stroke="var(--cat-writing)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Compact visual header graphic for the Quick Brief mode card.
 */
export function MiniQuickGraphic() {
  return (
    <div className="mode-graphic quick" aria-hidden="true">
      <div className="mg-chip">
        <Zap size={14} />
        <span>Drop</span>
      </div>
      <div className="mg-arrow-line">
        <span className="mg-dot" />
      </div>
      <div className="mg-doc">
        <span className="mg-line w1" />
        <span className="mg-line w2" />
        <span className="mg-pill mono">PDF</span>
      </div>
    </div>
  );
}

/**
 * Compact visual header graphic for the Saved Projects & Client Forms mode card.
 */
export function MiniProjectsGraphic() {
  return (
    <div className="mode-graphic pro" aria-hidden="true">
      <div className="mg-chip em">
        <FolderKanban size={14} />
        <span>Project</span>
      </div>
      <div className="mg-arrow-line em">
        <span className="mg-dot em" />
      </div>
      <div className="mg-chip em-soft">
        <Link2 size={14} />
        <span>Form</span>
      </div>
      <div className="mg-arrow-line em">
        <span className="mg-dot em delay" />
      </div>
      <div className="mg-bell">
        <Bell size={14} />
        <span className="mg-bell-dot" />
      </div>
    </div>
  );
}
