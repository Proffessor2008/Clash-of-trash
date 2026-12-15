import React from 'react';
import type { EmoteDef } from '../game/emotes';
import { UnitRig } from './UnitRig';

interface EmoteArtProps {
  emote: EmoteDef;
  className?: string;
  /** Hide the exclamation badge on very small tiles. */
  showShout?: boolean;
  /** Hide the corner SVG emotion badge. */
  showBadge?: boolean;
}

/**
 * Animated emote sticker: the real in-game unit rig (close-up thumb) plus a
 * per-emote CSS motion, shout and SVG emotion glyph. Used in battle bubbles,
 * the 4×2 picker and the emote deck editor.
 */
export const EmoteArt: React.FC<EmoteArtProps> = ({
  emote,
  className = '',
  showShout = true,
  showBadge = true,
}) => (
  <div
    className={`emote-art ${emote.animation} ${className}`}
    style={{ '--emote-accent': emote.accent } as React.CSSProperties}
    data-emote-art={emote.id}
    aria-hidden="true"
  >
    <span
      className="emote-art-aura"
      style={{ background: `radial-gradient(circle at 50% 44%, ${emote.accent}88, transparent 70%)` }}
    />
    <UnitRig cardId={emote.unit} state="idle" mode="thumb" className="emote-art-unit" />
    {showShout && <span className="emote-art-shout">{emote.shout}</span>}
    {showBadge && (
      <span className="emote-art-badge" dangerouslySetInnerHTML={{ __html: emote.svgIcon }} />
    )}
  </div>
);
