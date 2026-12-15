import React from 'react';
import { getEmoteItem, type EmoteKind } from '../game/emotes';
import type { Team } from '../game/types';
import { EmoteArt } from './EmoteArt';

export interface EmoteBubbleData {
  /** Monotonic key so a repeated emote restarts its pop animation. */
  key: number;
  kind: EmoteKind;
  id: string;
  team: Team;
}

interface EmoteBubbleLayerProps {
  bubbles: Record<Team, EmoteBubbleData | null>;
}

/**
 * Arena overlay for battle speech bubbles. Blue is always the local side
 * (bottom king tower), red is the opponent side (top king tower); both bubbles
 * sit to the right of their king and point their tail back at it.
 */
export const EmoteBubbleLayer: React.FC<EmoteBubbleLayerProps> = ({ bubbles }) => {
  const teams: Team[] = ['red', 'blue'];
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" data-emote-layer>
      {teams.map((team) => {
        const bubble = bubbles[team];
        if (!bubble) return null;
        const item = getEmoteItem(bubble.kind, bubble.id);
        if (!item) return null;
        return (
          <div
            key={`${team}-${bubble.key}`}
            className={`emote-bubble-slot emote-bubble-slot--${team === 'red' ? 'top' : 'bottom'}`}
            data-emote-bubble={team}
            aria-label={`${team === 'blue' ? 'Ваша эмоция' : 'Эмоция соперника'}: ${item.name}`}
          >
            <div
              className={`emote-bubble emote-bubble--${
                item.category === 'exclusive' ? 'exclusive' : 'standard'
              }`}
            >
              {'unit' in item ? (
                <div className="emote-bubble-art">
                  <EmoteArt emote={item} />
                </div>
              ) : (
                <div className="emote-bubble-phrase">{item.name}</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
