import { Bell, FileCheck2, Lock, ShieldCheck, Sparkles } from "lucide-react";

/**
 * Ambient editorial background layer combining 3D studio illustrations
 * and subtle die-cut UI stickers peeking behind section edges.
 * Completely pointer-events: none and hidden from screen readers.
 */
export function BackgroundArt() {
  return (
    <div className="bg-collage" aria-hidden="true">
      {/* Top-left: matte project folder peeking behind hero */}
      <div className="collage-item item-folder">
        <img src="/art/folder.jpg" alt="" decoding="async" />
        <span className="die-sticker s-tilt-neg">
          <ShieldCheck size={12} /> PII Masked
        </span>
      </div>

      {/* Top-right: folded brief + wax seal + stylus behind hero/composer corner */}
      <div className="collage-item item-seal">
        <img src="/art/brief-seal.jpg" alt="" decoding="async" />
        <span className="die-sticker s-emerald s-tilt-pos">
          <FileCheck2 size={12} /> PDF → Brief
        </span>
      </div>

      {/* Mid-left: checklist card with amber pin beside samples/playbooks */}
      <div className="collage-item item-checklist">
        <img src="/art/checklist.jpg" alt="" decoding="async" />
        <span className="die-sticker s-amber s-tilt-pos">
          <Sparkles size={11} /> P1 Check
        </span>
      </div>

      {/* Lower-right: envelope + chain link charm beside playbooks/modes */}
      <div className="collage-item item-envelope">
        <img src="/art/form-envelope.jpg" alt="" decoding="async" />
        <span className="die-sticker s-emerald s-tilt-neg">
          <Bell size={11} /> Auto-sync
        </span>
      </div>

      {/* Extra subtle floating die-cut tape accents */}
      <span className="bg-stamp stamp-1 mono">
        <Lock size={11} /> Verified quote
      </span>
      <span className="bg-stamp stamp-2 mono">01 → 03</span>
    </div>
  );
}
