import React, { useId } from 'react';
import { TEAM_PALETTE } from '../game/constants';
import type { CardId, Team } from '../game/types';

interface CardArtProps {
  cardId: CardId;
  team: Team;
  className?: string;
}

export const CardArt: React.FC<CardArtProps> = ({ cardId, team, className = 'w-10 h-10' }) => {
  const pal = TEAM_PALETTE[team];
  const uid = useId().replace(/:/g, '');

  switch (cardId) {
    case 'fighter':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="46%" r="55%">
              <stop offset="0%" stopColor={pal.bright} stopOpacity="0.58" />
              <stop offset="100%" stopColor={pal.primary} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-blade`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={pal.primary} />
              <stop offset="55%" stopColor={pal.core} />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <linearGradient id={`${uid}-armor`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={pal.metalLight} />
              <stop offset="55%" stopColor={pal.metalMid} />
              <stop offset="100%" stopColor={pal.metalDark} />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Plasma greatsword & guard */}
          <polygon points="48,6 56,9 43,41 36,37" fill={`url(#${uid}-blade)`} stroke={pal.bright} strokeWidth="1.6" />
          <line x1="33" y1="35" x2="46" y2="43" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
          {/* Pauldrons */}
          <polygon points="14,22 25,18 24,33 13,34" fill={`url(#${uid}-armor)`} stroke={pal.bright} strokeWidth="2" />
          <polygon points="48,22 37,18 38,33 49,34" fill={`url(#${uid}-armor)`} stroke={pal.bright} strokeWidth="2" />
          {/* Knight torso & visor */}
          <polygon points="31,11 43,22 39,53 23,53 19,22" fill={`url(#${uid}-armor)`} stroke="#e2e8f0" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="31,20 39,26 31,29 23,26" fill={pal.core} />
          <polygon points="31,32 37,40 31,48 25,40" fill={pal.primary} />
          <polygon points="31,35 34,40 31,45 28,40" fill="#ffffff" />
          {/* Holographic curved buckler shield */}
          <path d="M9 27 C9 19 20 17 25 22 L27 38 C22 46 14 47 10 41 Z" fill={pal.deep} fillOpacity="0.92" stroke={pal.core} strokeWidth="2.4" />
          <path d="M13 27 L21 24 L22 36 L14 40 Z" fill={pal.bright} fillOpacity="0.35" />
        </svg>
      );

    case 'valkyrie':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.55" />
              <stop offset="65%" stopColor="#f59e0b" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#000" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-cres`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor="#fde047" />
              <stop offset="100%" stopColor={pal.bright} />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Circular whirlwind ribbon trails */}
          <path d="M10 26 A23 23 0 0 1 48 13" fill="none" stroke="#fde047" strokeWidth="3.2" strokeLinecap="round" strokeOpacity="0.85" />
          <path d="M54 38 A23 23 0 0 1 16 51" fill="none" stroke={pal.bright} strokeWidth="3.2" strokeLinecap="round" strokeOpacity="0.85" />
          {/* Diagonal double-headed plasma glaive */}
          <line x1="12" y1="52" x2="52" y2="12" stroke="#e2e8f0" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M36 16 Q50 5 57 14 Q52 24 44 24 Q46 18 36 16 Z" fill={`url(#${uid}-cres)`} stroke={pal.primary} strokeWidth="1.4" />
          <path d="M28 48 Q14 59 7 50 Q12 40 20 40 Q18 46 28 48 Z" fill={`url(#${uid}-cres)`} stroke={pal.primary} strokeWidth="1.4" />
          {/* Winged armored core */}
          <polygon points="32,16 49,26 42,42 32,48 22,42 15,26" fill={pal.metalMid} stroke="#fde047" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="32,21 41,31 32,41 23,31" fill={pal.deep} stroke={pal.core} strokeWidth="1.6" />
          <polygon points="32,25 36.5,31 32,37 27.5,31" fill="#fef08a" />
        </svg>
      );

    case 'archer':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Dual recurve arc rail-bow */}
          <path d="M21 10 C45 12 52 24 52 32 C52 40 45 52 21 54" fill="none" stroke="#a78bfa" strokeWidth="5.4" strokeLinecap="round" />
          <path d="M21 10 C45 12 52 24 52 32 C52 40 45 52 21 54" fill="none" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" />
          <polygon points="21,6 25,11 21,15 17,11" fill={pal.core} />
          <polygon points="21,49 25,53 21,58 17,53" fill={pal.core} />
          <polyline points="21,12 10,32 21,52" fill="none" stroke="#e0f2fe" strokeOpacity="0.78" strokeWidth="1.7" />
          {/* Ranger cloak & prism hood */}
          <polygon points="40,32 16,19 22,32 16,45" fill={pal.deep} stroke={pal.bright} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="33,32 22,25 25,32 22,39" fill={pal.core} />
          {/* Charged bolt */}
          <line x1="11" y1="32" x2="55" y2="32" stroke={pal.bright} strokeWidth="3.8" strokeLinecap="round" />
          <line x1="16" y1="32" x2="54" y2="32" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
          <polygon points="60,32 46,24.5 49,32 46,39.5" fill="#ffffff" />
        </svg>
      );

    case 'cryomage':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="46%" r="55%">
              <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.6" />
              <stop offset="65%" stopColor="#0284c7" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#000" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-robe`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="45%" stopColor={pal.primary} />
              <stop offset="100%" stopColor="#0c4a6e" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Arcane frost ring */}
          <polygon points="32,7 54,20 54,44 32,57 10,44 10,20" fill="none" stroke="#7dd3fc" strokeWidth="1.5" strokeOpacity="0.6" />
          {/* Frost mantle */}
          <polygon points="32,12 49,49 32,42 15,49" fill={`url(#${uid}-robe)`} stroke="#e0f2fe" strokeWidth="2.1" strokeLinejoin="round" />
          {/* Crystalline crown spikes */}
          <polygon points="22,22 25,11 29,21" fill="#e0f2fe" />
          <polygon points="32,7 36,20 28,20" fill="#ffffff" />
          <polygon points="42,22 39,11 35,21" fill="#e0f2fe" />
          {/* Core glowing visage */}
          <polygon points="32,20 39,29 32,37 25,29" fill="#0c4a6e" stroke="#bae6fd" strokeWidth="1.8" />
          <polygon points="32,23 36,29 32,34 28,29" fill="#ffffff" />
          {/* Orbiting ice diamonds */}
          <polygon points="11,29 15,34 11,39 7,34" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.1" />
          <polygon points="53,29 57,34 53,39 49,34" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.1" />
          <polygon points="32,47 36,53 32,59 28,53" fill="#bae6fd" stroke="#ffffff" strokeWidth="1.1" />
        </svg>
      );

    case 'sniper':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="52%" cy="46%" r="55%">
              <stop offset="0%" stopColor="#c084fc" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#581c87" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Mach shock rings & targeting beam */}
          <line x1="20" y1="44" x2="58" y2="8" stroke="#e879f9" strokeWidth="6" strokeOpacity="0.35" strokeLinecap="round" />
          <line x1="20" y1="44" x2="58" y2="8" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" />
          <ellipse cx="47" cy="18" rx="3.2" ry="9" transform="rotate(-44 47 18)" fill="none" stroke="#f5d0fe" strokeWidth="1.8" />
          {/* Twin electromagnetic rail barrel */}
          <g transform="translate(30,34) rotate(-44)">
            <rect x="-22" y="-7.5" width="38" height="4.5" rx="1.5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.2" />
            <rect x="-22" y="3" width="38" height="4.5" rx="1.5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.2" />
            <rect x="-20" y="-2.2" width="36" height="4.4" fill="#e879f9" />
            <rect x="-18" y="-1" width="34" height="2" fill="#ffffff" />
            <polygon points="-24,-10 -8,-10 -4,0 -8,10 -24,10" fill={pal.metalMid} stroke={pal.bright} strokeWidth="2" />
            <circle cx="-13" cy="0" r="3.6" fill="#ffffff" stroke="#c084fc" strokeWidth="1.6" />
          </g>
          {/* Muzzle convergence flare */}
          <circle cx="42" cy="23" r="5" fill="#ffffff" />
          <circle cx="42" cy="23" r="9.5" fill="#e879f9" fillOpacity="0.45" />
        </svg>
      );

    case 'golemite':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="36" r="22" fill="#f59e0b" fillOpacity="0.16" />
          <polygon points="32,10 48,22 44,50 20,50 16,22" fill="#78350f" stroke="#fbbf24" strokeWidth="2.6" />
          <circle cx="26" cy="28" r="4" fill="#fde047" />
          <circle cx="38" cy="28" r="4" fill="#fde047" />
          <path d="M22 42 Q32 36 42 42" stroke="#fbbf24" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M20 22 L12 14 M44 22 L52 14" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'golem':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#b45309" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-rock`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="52%" stopColor={pal.metalMid} />
              <stop offset="100%" stopColor="#090e1a" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Dorsal crystal horns */}
          <polygon points="21,15 16,6 27,12" fill={pal.bright} />
          <polygon points="43,15 48,6 37,12" fill={pal.bright} />
          <polygon points="28,11 32,4 36,11" fill="#fbbf24" />
          {/* Massive piston siege gauntlets */}
          <polygon points="4,24 15,16 22,29 14,45 5,39" fill={`url(#${uid}-rock)`} stroke="#fbbf24" strokeWidth="2.5" />
          <polygon points="60,24 49,16 42,29 50,45 59,39" fill={`url(#${uid}-rock)`} stroke="#fbbf24" strokeWidth="2.5" />
          {/* Hexagonal titan body */}
          <polygon points="32,10 50,21 46,46 32,56 18,46 14,21" fill={`url(#${uid}-rock)`} stroke={pal.bright} strokeWidth="2.8" strokeLinejoin="round" />
          {/* Molten fissures */}
          <path d="M18,24 L32,35 L46,24 M21,44 L32,35 L43,44 M32,54 L32,35" stroke="#f59e0b" strokeWidth="2.2" fill="none" />
          {/* Glowing furnace visor */}
          <rect x="21" y="17" width="22" height="5.2" rx="2.2" fill="#0f172a" />
          <rect x="23" y="18.2" width="18" height="2.8" rx="1.4" fill={pal.core} />
          {/* Core furnace */}
          <polygon points="32,26 41,35 32,44 23,35" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />
          <polygon points="32,30 37,35 32,40 27,35" fill="#ffffff" />
        </svg>
      );

    case 'dreadnought':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="56%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.52" />
              <stop offset="60%" stopColor={pal.primary} stopOpacity="0.22" />
              <stop offset="100%" stopColor="#000" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Side thruster struts & spinning hover-turbine rings */}
          <rect x="11" y="29" width="42" height="8" rx="2" fill="#334155" />
          {[12, 52].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="33" r="9.5" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.4" />
              <circle cx={cx} cy="33" r="6" fill={pal.bright} />
              <circle cx={cx} cy="33" r="2.6" fill="#ffffff" />
            </g>
          ))}
          {/* Rear amber exhaust */}
          <polygon points="24,48 32,60 40,48" fill="#f59e0b" />
          <polygon points="27,48 32,56 37,48" fill="#fef08a" />
          {/* Colossal central aerial battleship hull */}
          <polygon points="32,7 43,19 42,46 37,51 27,51 22,46 21,19" fill={pal.metalMid} stroke={pal.bright} strokeWidth="2.4" strokeLinejoin="round" />
          {/* Golden bow ram */}
          <polygon points="32,6 40,18 32,14 24,18" fill="#fbbf24" />
          {/* Reactor bay core */}
          <rect x="26" y="22" width="12" height="21" rx="4" fill={pal.deep} stroke={pal.core} strokeWidth="1.4" />
          <polygon points="32,26 37.5,32.5 32,39 26.5,32.5" fill="#f59e0b" />
          <polygon points="32,29 35,32.5 32,36 29,32.5" fill="#ffffff" />
        </svg>
      );

    case 'swarm':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {[
            { x: 21, y: 20, r: -18 },
            { x: 43, y: 19, r: 16 },
            { x: 19, y: 43, r: -10 },
            { x: 44, y: 42, r: 12 },
          ].map((d, idx) => (
            <g key={idx} transform={`translate(${d.x}, ${d.y}) rotate(${d.r})`}>
              <polygon points="-2.5,5 0,13 2.5,5" fill={pal.bright} />
              <polygon points="0,-12 10,7 0,2.5 -10,7" fill={pal.primary} stroke={pal.core} strokeWidth="2" strokeLinejoin="round" />
              <line x1="-4" y1="-8" x2="-3" y2="-13" stroke="#ffffff" strokeWidth="1.4" />
              <line x1="4" y1="-8" x2="3" y2="-13" stroke="#ffffff" strokeWidth="1.4" />
              <circle cx="0" cy="-2" r="2.8" fill="#ffffff" />
            </g>
          ))}
        </svg>
      );

    case 'interceptor':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="55%">
              <stop offset="0%" stopColor={pal.rim} stopOpacity="0.54" />
              <stop offset="100%" stopColor={pal.primary} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Plasma afterburners */}
          <polygon points="20,44 26,44 23,59" fill={pal.bright} />
          <polygon points="38,44 44,44 41,59" fill={pal.bright} />
          {/* Detached floating neon wingtip fins */}
          <polygon points="10,27 4,42 8,45 14,32" fill={pal.bright} />
          <polygon points="54,27 60,42 56,45 50,32" fill={pal.bright} />
          {/* Stealth delta fuselage */}
          <polygon points="32,7 40,24 54,37 49,44 39,37 32,44 25,37 15,44 10,37 24,24" fill={pal.metalMid} stroke={pal.bright} strokeWidth="2.4" strokeLinejoin="round" />
          <line x1="25" y1="25" x2="14" y2="39" stroke={pal.core} strokeWidth="2" />
          <line x1="39" y1="25" x2="50" y2="39" stroke={pal.core} strokeWidth="2" />
          <polygon points="32,14 37.5,27 32,35 26.5,27" fill="#ffffff" />
          <polygon points="32,18 35,27 32,31 29,27" fill={pal.bright} />
        </svg>
      );

    case 'orb':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="46%" cy="54%" r="54%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="34%" stopColor="#fde047" />
              <stop offset="68%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path d="M57,7 L37,43 L21,27 Z" fill="#f97316" fillOpacity="0.68" />
          <path d="M51,13 L35,40 L24,29 Z" fill="#fde047" fillOpacity="0.9" />
          <circle cx="27" cy="37" r="22" fill={`url(#${uid}-bg)`} />
          <circle cx="27" cy="37" r="10.5" fill="#ffffff" />
          <polygon points="11,19 14.5,23 11,27 7.5,23" fill="#fde047" />
          <polygon points="45,45 49,48.5 45,52 41,48.5" fill="#fb923c" />
        </svg>
      );

    case 'frost':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.72" />
              <stop offset="52%" stopColor="#38bdf8" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {[0, 60, 120].map((deg) => (
            <g key={deg} transform={`translate(32,32) rotate(${deg})`}>
              <line x1="0" y1="-23" x2="0" y2="23" stroke="#e0f2fe" strokeWidth="3.2" strokeLinecap="round" />
              <polyline points="-6,-15 0,-10 6,-15" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="-6,15 0,10 6,15" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ))}
          <polygon points="32,22 40.5,27 40.5,37 32,42 23.5,37 23.5,27" fill="#38bdf8" stroke="#ffffff" strokeWidth="2" />
          <polygon points="32,26 37,29 37,35 32,38 27,35 27,29" fill="#ffffff" />
        </svg>
      );

    case 'haste':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#e879f9" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#9333ea" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          <circle cx="32" cy="32" r="23" fill="none" stroke="#e879f9" strokeWidth="3" strokeDasharray="10 6" />
          <polyline points="18,45 32,31 46,45" fill="none" stroke="#f0abfc" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points="18,32 32,18 46,32" fill="none" stroke="#fde047" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'drill':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="55%" r="55%">
              <stop offset="0%" stopColor="#a8a29e" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#57534e" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="34" r="27" fill={`url(#${uid}-bg)`} />
          <line x1="14" y1="52" x2="24" y2="38" stroke="#57534e" strokeWidth="4.6" strokeLinecap="round" />
          <line x1="50" y1="52" x2="40" y2="38" stroke="#57534e" strokeWidth="4.6" strokeLinecap="round" />
          <line x1="32" y1="56" x2="32" y2="42" stroke="#57534e" strokeWidth="4.6" strokeLinecap="round" />
          <rect x="19" y="20" width="26" height="20" rx="4" fill="#334155" stroke="#f59e0b" strokeWidth="2.4" />
          <rect x="26" y="12" width="12" height="9" rx="2" fill="#57534e" stroke="#d6d3d1" strokeWidth="2" />
          <g stroke="#e7e5e4" strokeWidth="2.6" fill="none" strokeLinecap="round">
            <path d="M24 42 Q32 36 40 42" />
            <path d="M25 47 Q32 41 39 47" />
            <path d="M27 52 Q32 47 37 52" />
          </g>
          <polygon points="32,56 36,49 28,49" fill="#fbbf24" stroke="#57534e" strokeWidth="1.4" />
        </svg>
      );

    case 'log':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#d97706" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#78350f" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-wood`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#92400e" />
              <stop offset="45%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="27" fill={`url(#${uid}-bg)`} />
          <g transform="rotate(-18 32 32)">
            <rect x="9" y="24" width="46" height="16" rx="8" fill={`url(#${uid}-wood)`} stroke="#451a03" strokeWidth="2.4" />
            <line x1="20" y1="26" x2="20" y2="38" stroke="rgba(69,26,3,0.55)" strokeWidth="1.4" />
            <line x1="30" y1="26" x2="30" y2="38" stroke="rgba(69,26,3,0.55)" strokeWidth="1.4" />
            <line x1="40" y1="26" x2="40" y2="38" stroke="rgba(69,26,3,0.55)" strokeWidth="1.4" />
            <ellipse cx="9" cy="32" rx="7" ry="8" fill="#fbbf24" stroke="#451a03" strokeWidth="2" />
            <ellipse cx="55" cy="32" rx="7" ry="8" fill="#fbbf24" stroke="#451a03" strokeWidth="2" />
            <circle cx="9" cy="32" r="3.4" fill="#78350f" />
            <circle cx="55" cy="32" r="3.4" fill="#78350f" />
          </g>
        </svg>
      );

    case 'crossbow':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="42%" r="58%">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="28" r="27" fill={`url(#${uid}-bg)`} />
          <polygon points="12,50 22,42 42,42 52,50 44,58 20,58" fill={pal.metalMid} stroke={pal.bright} strokeWidth="2.4" />
          <rect x="28" y="25" width="8" height="21" rx="2.5" fill={pal.metalMid} stroke={pal.bright} strokeWidth="2" />
          <path d="M8 26 Q32 8 56 26" fill="none" stroke="#fbbf24" strokeWidth="4.4" strokeLinecap="round" />
          <line x1="8" y1="26" x2="32" y2="35" stroke="#e2e8f0" strokeWidth="1.8" />
          <line x1="56" y1="26" x2="32" y2="35" stroke="#e2e8f0" strokeWidth="1.8" />
          <line x1="32" y1="35" x2="32" y2="10" stroke="#fde68a" strokeWidth="3.4" strokeLinecap="round" />
          <polygon points="32,5 35.5,13 28.5,13" fill="#fff7ed" />
        </svg>
      );

    case 'pylon':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="32%" r="58%">
              <stop offset="0%" stopColor={pal.bright} stopOpacity="0.58" />
              <stop offset="100%" stopColor={pal.primary} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="24" r="26" fill={`url(#${uid}-bg)`} />
          <polygon points="13,50 21,42 43,42 51,50 44,57 20,57" fill={pal.metalMid} stroke={pal.bright} strokeWidth="2.4" />
          <ellipse cx="32" cy="40" rx="11" ry="4" fill="none" stroke="#94a3b8" strokeWidth="2.4" />
          <ellipse cx="32" cy="34" rx="8.5" ry="3.2" fill="none" stroke={pal.core} strokeWidth="2" />
          <line x1="19" y1="49" x2="29" y2="28" stroke="#cbd5e1" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="45" y1="49" x2="35" y2="28" stroke="#cbd5e1" strokeWidth="3.2" strokeLinecap="round" />
          <polygon points="32,6 43,23 32,38 21,23" fill={pal.bright} stroke="#ffffff" strokeWidth="2" />
          <polygon points="32,6 36.5,23 32,34 27.5,23" fill="#ffffff" fillOpacity="0.72" />
          <polyline points="10,16 17,21 13,26" fill="none" stroke={pal.core} strokeWidth="2.2" strokeLinecap="round" />
          <polyline points="54,16 47,21 51,26" fill="none" stroke={pal.core} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'reactor':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.6" />
              <stop offset="65%" stopColor={pal.primary} stopOpacity="0.2" />
              <stop offset="100%" stopColor="#000" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${uid}-core`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="42%" stopColor="#34d399" />
              <stop offset="100%" stopColor={pal.deep} />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Armored hex synthesizer frame */}
          <polygon points="32,7 54,19 54,45 32,57 10,45 10,19" fill={pal.metalMid} stroke="#34d399" strokeWidth="2.8" strokeLinejoin="round" />
          {/* Inner glowing vortex portal */}
          <circle cx="32" cy="32" r="16.5" fill={`url(#${uid}-core)`} stroke="#a7f3d0" strokeWidth="2" />
          {/* Emerging cyber-drone silhouette */}
          <polygon points="32,19 42,39 32,34 22,39" fill={pal.metalDark} stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="32" cy="29" r="2.8" fill="#6ee7b7" />
        </svg>
      );

    case 'bulwark':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="56%">
              <stop offset="0%" stopColor="#cbd5e1" stopOpacity="0.5" />
              <stop offset="100%" stopColor={pal.primary} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-plate`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="45%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Maul behind the wall */}
          <rect x="41" y="8" width="4.5" height="20" rx="2" fill="#94a3b8" transform="rotate(18 43 18)" />
          <rect x="37" y="4" width="13" height="7" rx="2" fill="#0f172a" stroke={pal.core} strokeWidth="1.4" />
          {/* Helmet peeking over */}
          <polygon points="30,14 40,20 39,29 30,28 25,21" fill="#1e293b" stroke={pal.bright} strokeWidth="2" />
          <rect x="31" y="20" width="8" height="2.6" rx="1" fill={pal.core} />
          {/* Tower shield */}
          <path d="M14 22 H46 Q49 22 49 26 V46 Q49 55 30 60 Q11 55 11 46 V26 Q11 22 14 22 Z" fill={`url(#${uid}-plate)`} stroke={pal.bright} strokeWidth="2.6" />
          {[29, 40, 51].map((y) => (
            <g key={y}>
              <polygon points={`30,${y - 5} 35,${y - 2} 35,${y + 3} 30,${y + 6} 25,${y + 3} 25,${y - 2}`} fill={pal.deep} stroke={pal.core} strokeWidth="1.2" />
              <circle cx="30" cy={y} r="1.6" fill={pal.core} />
            </g>
          ))}
        </svg>
      );

    case 'medic':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#4ade80" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#065f46" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${uid}-pod`} cx="42%" cy="36%" r="62%">
              <stop offset="0%" stopColor="#f0fdf4" />
              <stop offset="50%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#065f46" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Rotor arms */}
          {[-1, 0, 1].map((i) => {
            const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
            const ax = 32 + Math.cos(a) * 21;
            const ay = 32 + Math.sin(a) * 15;
            return (
              <g key={i}>
                <line x1="32" y1="32" x2={ax} y2={ay} stroke="#475569" strokeWidth="3" strokeLinecap="round" />
                <circle cx={ax} cy={ay} r="4" fill="#0f172a" stroke="#4ade80" strokeWidth="1.6" />
              </g>
            );
          })}
          {/* Pod */}
          <polygon points="32,13 45,19 49,32 45,45 32,51 19,45 15,32 19,19" fill={`url(#${uid}-pod)`} stroke="#dcfce7" strokeWidth="2.2" />
          <rect x="29" y="20" width="6" height="22" rx="1.4" fill="#f0fdf4" />
          <rect x="21" y="28" width="22" height="6" rx="1.4" fill="#f0fdf4" />
          <circle cx="42" cy="33" r="3" fill="#0f172a" />
          <circle cx="42" cy="33" r="1.5" fill="#86efac" />
        </svg>
      );

    case 'stalker':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="52%" r="58%">
              <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#0b0518" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Ragged cloak */}
          <path d="M30 20 C18 24 16 38 22 48 L30 55 L38 48 C44 38 42 24 30 20 Z" fill="#1e1b4b" stroke="#7c3aed" strokeWidth="2" />
          <path d="M24 44 L20 54 L27 50 Z" fill="#4c1d95" />
          <path d="M40 44 L44 54 L37 50 Z" fill="#4c1d95" />
          {/* Hood + eyes */}
          <path d="M32 12 C40 12 45 19 44 27 L32 24 L20 27 C19 19 24 12 32 12 Z" fill="#0f0a24" stroke="#a78bfa" strokeWidth="2" />
          <rect x="26" y="21" width="5" height="2.4" rx="1" fill="#c4b5fd" />
          <rect x="34" y="21" width="5" height="2.4" rx="1" fill="#c4b5fd" />
          {/* Twin curved daggers */}
          <path d="M42 30 C50 32 54 39 51 46" fill="none" stroke="#c4b5fd" strokeWidth="3" strokeLinecap="round" />
          <path d="M22 30 C14 32 10 39 13 46" fill="none" stroke="#c4b5fd" strokeWidth="3" strokeLinecap="round" />
          <path d="M47 33 L52 32 L50 37 Z" fill="#f5f3ff" />
          <path d="M17 33 L12 32 L14 37 Z" fill="#f5f3ff" />
        </svg>
      );

    case 'mortar':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="55%" r="55%">
              <stop offset="0%" stopColor="#fb923c" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#431407" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-hill`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="34" r="30" fill={`url(#${uid}-bg)`} />
          {/* Tracks */}
          <rect x="12" y="41" width="40" height="12" rx="6" fill="#0f172a" stroke="#475569" strokeWidth="2" />
          {[18, 25, 32, 39, 46].map((x) => (
            <circle key={x} cx={x} cy="47" r="3" fill="#64748b" />
          ))}
          {/* Hull */}
          <rect x="17" y="31" width="30" height="13" rx="4" fill={`url(#${uid}-hill)`} stroke="#fb923c" strokeWidth="2" />
          {/* Elevated howitzer barrel */}
          <g transform="rotate(-42 23 36)">
            <rect x="20" y="33" width="30" height="7" rx="3.5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.8" />
            <rect x="47" y="31.5" width="6" height="10" rx="2" fill="#fb923c" />
          </g>
          <circle cx="24" cy="37" r="4" fill="#334155" stroke="#fb923c" strokeWidth="1.6" />
          {/* Rangefinder */}
          <line x1="42" y1="31" x2="48" y2="22" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="48" cy="21" r="2.6" fill="#fde68a" />
        </svg>
      );

    case 'leviathan':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="58%">
              <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#042f2e" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-shell`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#5eead4" />
              <stop offset="55%" stopColor="#0d9488" />
              <stop offset="100%" stopColor="#134e4a" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Spiked tail */}
          <path d="M24 36 C14 38 10 30 6 28 C12 30 16 28 20 30 C22 28 24 30 26 32 Z" fill="#0f766e" stroke="#5eead4" strokeWidth="1.6" />
          {/* Side fins */}
          <path d="M28 42 L18 52 L32 48 Z" fill="#14b8a6" fillOpacity="0.65" stroke="#5eead4" strokeWidth="1.4" />
          <path d="M38 42 L48 52 L34 48 Z" fill="#14b8a6" fillOpacity="0.65" stroke="#5eead4" strokeWidth="1.4" />
          {/* Legs */}
          <path d="M24 44 L21 53" stroke="#134e4a" strokeWidth="4" strokeLinecap="round" />
          <path d="M40 44 L43 53" stroke="#134e4a" strokeWidth="4" strokeLinecap="round" />
          {/* Carapace */}
          <ellipse cx="33" cy="34" rx="21" ry="14" fill={`url(#${uid}-shell)`} stroke="#99f6e4" strokeWidth="2.2" />
          <path d="M22 30 Q33 24 44 30" fill="none" stroke="#134e4a" strokeWidth="1.6" />
          <path d="M20 36 Q33 31 46 36" fill="none" stroke="#134e4a" strokeWidth="1.6" />
          {/* Head */}
          <path d="M48 29 C56 31 57 37 48 40 C45 36 45 33 48 29 Z" fill="#115e59" stroke="#99f6e4" strokeWidth="1.6" />
          <circle cx="52" cy="33" r="2" fill="#fef08a" />
          <circle cx="52" cy="37" r="2" fill="#fef08a" />
        </svg>
      );

    case 'imp':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="52%" r="55%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#431407" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${uid}-body`} cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="48%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#7c2d12" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {/* Spikes */}
          {Array.from({ length: 10 }).map((_, i) => {
            const a = (i / 10) * Math.PI * 2;
            const x1 = 32 + Math.cos(a) * 16;
            const y1 = 36 + Math.sin(a) * 16;
            const x2 = 32 + Math.cos(a) * 25;
            const y2 = 36 + Math.sin(a) * 25;
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#b45309" strokeWidth="3.4" strokeLinecap="round" />;
          })}
          {/* Legs */}
          <path d="M26 50 L21 58 M38 50 L43 58" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
          {/* Body */}
          <circle cx="32" cy="36" r="17" fill={`url(#${uid}-body)`} stroke="#fde68a" strokeWidth="2" />
          {/* Single eye */}
          <circle cx="38" cy="35" r="6.5" fill="#fff7ed" />
          <circle cx="39.5" cy="35" r="3" fill="#7c2d12" />
          {/* Fuse */}
          <path d="M26 20 C22 14 28 10 30 6" fill="none" stroke="#a16207" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="30" cy="5" r="3" fill="#fef08a" />
          <circle cx="30" cy="5" r="1.4" fill="#ffffff" />
        </svg>
      );

    case 'shards':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="56%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-shard`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="46%" stopColor="#7dd3fc" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          <polygon points="32,5 55,17 57,39 32,58 9,41 8,18" fill="none" stroke="#38bdf8" strokeWidth="1" strokeOpacity="0.34" />
          {[
            { x: 21, y: 22, s: 1.15, r: -16 },
            { x: 43, y: 24, s: 1, r: 18 },
            { x: 32, y: 43, s: 1.22, r: 5 },
          ].map((s, i) => (
            <g key={i} transform={`translate(${s.x}, ${s.y}) rotate(${s.r}) scale(${s.s})`}>
              <polygon
                points="0,-12 7,-5 4,2 9,8 1,5 -6,11 -3,0 -9,-6"
                fill={`url(#${uid}-shard)`}
                stroke="#f0f9ff"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
              <polygon points="0,-6 3,-1 0,4 -3,0" fill="#ffffff" />
              <polygon points="-3,-9 -1,-4 -6,-2" fill="#bae6fd" fillOpacity="0.8" />
            </g>
          ))}
          <circle cx="21" cy="22" r="13" fill="#38bdf8" fillOpacity="0.12" />
          <circle cx="43" cy="24" r="11" fill="#38bdf8" fillOpacity="0.1" />
          <circle cx="32" cy="43" r="14" fill="#38bdf8" fillOpacity="0.14" />
        </svg>
      );

    case 'wasps':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="56%">
              <stop offset="0%" stopColor="#a3e635" stopOpacity="0.42" />
              <stop offset="55%" stopColor="#7c3aed" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-abd`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#4c1d95" />
              <stop offset="60%" stopColor="#7c3aed" />
              <stop offset="100%" stopColor="#a3e635" />
            </linearGradient>
            <radialGradient id={`${uid}-wing`} cx="30%" cy="50%" r="70%">
              <stop offset="0%" stopColor="#ecfccb" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#a3e635" stopOpacity="0.05" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {[
            { x: 22, y: 22, r: -24 },
            { x: 43, y: 29, r: 18 },
            { x: 28, y: 45, r: -8 },
          ].map((d, i) => (
            <g key={i} transform={`translate(${d.x}, ${d.y}) rotate(${d.r})`}>
              <ellipse cx="-5" cy="-4.6" rx="9.5" ry="3.1" transform="rotate(-22 -5 -4.6)" fill={`url(#${uid}-wing)`} stroke="#f5f3ff" strokeWidth="0.8" strokeOpacity="0.7" />
              <ellipse cx="-5" cy="4.6" rx="9.5" ry="3.1" transform="rotate(22 -5 4.6)" fill={`url(#${uid}-wing)`} stroke="#f5f3ff" strokeWidth="0.8" strokeOpacity="0.7" />
              <line x1="-5" y1="-3" x2="-5" y2="3" stroke="#4c1d95" strokeWidth="1.2" />
              <ellipse cx="-4" cy="0" rx="8.4" ry="4.4" fill={`url(#${uid}-abd)`} stroke="#ecfccb" strokeWidth="1" />
              <line x1="-7.5" y1="-3.2" x2="-7.5" y2="3.2" stroke="#ecfccb" strokeWidth="1" strokeOpacity="0.8" />
              <line x1="-0.5" y1="-3.8" x2="-0.5" y2="3.8" stroke="#ecfccb" strokeWidth="1" strokeOpacity="0.8" />
              <circle cx="1.6" cy="0" r="1.9" fill="#a3e635" stroke="#f5f3ff" strokeWidth="0.7" />
              <circle cx="5.8" cy="0" r="1.5" fill="#ede9fe" />
              <line x1="7" y1="0" x2="12.4" y2="0" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" />
              <polygon points="14.6,0 12,-1.3 12,1.3" fill="#f5f3ff" />
            </g>
          ))}
        </svg>
      );

    case 'flak':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="62%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.55" />
              <stop offset="45%" stopColor="#f97316" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${uid}-burst`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#fde047" />
              <stop offset="75%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          <polygon points="8,56 20,48 34,52 30,62 14,62" fill="#0f172a" stroke="#f97316" strokeWidth="1.6" />
          <polygon points="16,54 22,50 27,56 20,58" fill="#f59e0b" fillOpacity="0.7" />
          <g stroke="#fb923c" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="4 5">
            <line x1="24" y1="48" x2="38" y2="34" />
            <line x1="25" y1="50" x2="43" y2="39" />
            <line x1="23" y1="47" x2="31" y2="28" />
          </g>
          <circle cx="40" cy="27" r="18" fill={`url(#${uid}-burst)`} />
          <circle cx="40" cy="27" r="19" fill="none" stroke="#fef08a" strokeWidth="1.6" strokeOpacity="0.8" strokeDasharray="7 6" />
          <circle cx="40" cy="27" r="25" fill="none" stroke="#fb923c" strokeWidth="1.2" strokeOpacity="0.45" strokeDasharray="3 6" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <g key={deg} transform={`translate(40, 27) rotate(${deg})`}>
              <polygon points="0,-13 3.2,-21 0,-27 -3.2,-21" fill="#fef08a" fillOpacity="0.92" />
              <circle cx="0" cy="-16" r="1.6" fill="#ffffff" />
            </g>
          ))}
          <circle cx="40" cy="27" r="6" fill="#ffffff" />
          <circle cx="40" cy="27" r="9" fill="#fde047" fillOpacity="0.55" />
          <g fill="#fdba74">
            <circle cx="18" cy="20" r="2.4" />
            <circle cx="15" cy="30" r="1.8" />
            <circle cx="52" cy="48" r="2.1" />
          </g>
        </svg>
      );

    case 'raider':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="58%">
              <stop offset="0%" stopColor="#f97316" stopOpacity="0.5" />
              <stop offset="60%" stopColor="#b91c1c" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-hull`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="55%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0b1220" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          <g transform="rotate(-14 32 32)">
            <polygon points="6,42 0,34 2,26 8,32" fill="#fb923c" fillOpacity="0.85" />
            <polygon points="8,40 4,35 6,30 10,35" fill="#fef08a" fillOpacity="0.9" />
            <circle cx="17" cy="36" r="8.4" fill="#0f172a" stroke="#f97316" strokeWidth="2.2" />
            <g stroke="#fb923c" strokeWidth="1.4">
              <line x1="10.4" y1="36" x2="23.6" y2="36" />
              <line x1="17" y1="29.4" x2="17" y2="42.6" />
            </g>
            <circle cx="17" cy="36" r="2.4" fill="#fbbf24" />
            <polygon points="55,32 40,24 22,25 14,32 22,40 40,41" fill={`url(#${uid}-hull)`} stroke="#fb923c" strokeWidth="2" strokeLinejoin="round" />
            <rect x="23" y="25.4" width="4" height="14" fill="#ef4444" />
            <rect x="33" y="25.8" width="3" height="13.4" fill="#fb923c" fillOpacity="0.85" />
            <polygon points="55,32 46,27 46,37" fill="#1e293b" />
            <polygon points="45,28 57,22 48,31" fill="#f8fafc" />
            <polygon points="45,36 57,42 48,33" fill="#f8fafc" />
            <polygon points="30,24 36,17 42,25" fill="#7f1d1d" stroke="#fb923c" strokeWidth="1.2" />
            <rect x="32" y="15" width="7" height="3" rx="1" fill="#f8fafc" />
            <line x1="24" y1="21" x2="56" y2="15" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="30" y1="20" x2="55" y2="15.4" stroke="#fde68a" strokeWidth="1" strokeLinecap="round" />
            <polygon points="60,13.8 52,14.4 53,18" fill="#ffffff" />
            <circle cx="58" cy="15.6" r="2.6" fill="#f97316" fillOpacity="0.6" />
          </g>
        </svg>
      );

    case 'duelist':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="58%">
              <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-plate`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id={`${uid}-blade`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0ea5e9" />
              <stop offset="55%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          <line x1="14" y1="52" x2="53" y2="11" stroke="#38bdf8" strokeWidth="7" strokeOpacity="0.24" strokeLinecap="round" />
          <line x1="16" y1="50" x2="55" y2="9" stroke={`url(#${uid}-blade)`} strokeWidth="4.2" strokeLinecap="round" />
          <line x1="20" y1="47" x2="52" y2="13" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="12" y="48" width="9" height="3.4" rx="1.6" transform="rotate(-46 16 50)" fill="#0f172a" />
          <rect x="15" y="44" width="4" height="9" rx="1" transform="rotate(-46 17 48)" fill="#facc15" />
          {[-1, 1].map((side) => (
            <g key={side}>
              <polygon
                points="32,26 43,22 46,32 37,38 28,34"
                transform={`translate(0, ${side * 12})`}
                fill={side < 0 ? '#e2e8f0' : '#cbd5e1'}
                stroke="#38bdf8"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <rect x={side < 0 ? 33 : 34} y={32 + side * 12 - 1.4} width="8" height="2.8" fill="#38bdf8" />
            </g>
          ))}
          <polygon points="32,15 45,24 43,45 32,53 21,45 19,24" fill={`url(#${uid}-plate)`} stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="32,26 38,33 32,41 26,33" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.4" />
          <polygon points="32,30 34.5,33 32,37 29.5,33" fill="#ffffff" />
          <polygon points="32,16 39,22 36,30 28,30 25,22" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="27" y="24" width="10" height="2.6" rx="1.2" fill="#38bdf8" />
          <polygon points="24,47 31,50 28,56 21,53" fill="#1e293b" />
          <polygon points="40,47 33,50 36,56 43,53" fill="#1e293b" />
          <polygon points="32,16 32,10 36,14" fill="#facc15" />
        </svg>
      );

    case 'pyromancer':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="58%">
              <stop offset="0%" stopColor="#fb923c" stopOpacity="0.5" />
              <stop offset="55%" stopColor="#e879f9" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-robe`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#a855f7" />
              <stop offset="55%" stopColor="#4c1d95" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <radialGradient id={`${uid}-tip`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#fde047" />
              <stop offset="75%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#e879f9" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          <polygon points="32,4 54,17 55,38 32,60 9,39 10,17" fill="none" stroke="#e879f9" strokeWidth="1" strokeOpacity="0.32" />
          <path d="M32,14 C43,16 47,27 44,38 L40,52 L24,52 L20,38 C17,27 21,16 32,14 Z" fill={`url(#${uid}-robe)`} stroke="#c084fc" strokeWidth="2" strokeLinejoin="round" />
          <path d="M27,50 L23,57 L32,53 L41,57 L37,50 Z" fill="#2e1065" stroke="#a855f7" strokeWidth="1.2" />
          <path d="M29,11 L32,4 L35,11 L38,18 L26,18 Z" fill="#2e1065" stroke="#c084fc" strokeWidth="1.4" />
          <polygon points="28,17 36,17 34,23 30,23" fill="#f8fafc" fillOpacity="0.18" stroke="#e879f9" strokeWidth="1" />
          <circle cx="30.5" cy="20" r="1.4" fill="#fdba74" />
          <circle cx="33.5" cy="20" r="1.4" fill="#fdba74" />
          <rect x="30" y="26" width="4" height="14" rx="1.6" fill="#f97316" fillOpacity="0.8" />
          <line x1="17" y1="50" x2="50" y2="18" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="17" y1="50" x2="50" y2="18" stroke="#e2e8f0" strokeWidth="1" strokeLinecap="round" />
          <circle cx="51.5" cy="16.5" r="8" fill={`url(#${uid}-tip)`} />
          <circle cx="51.5" cy="16.5" r="3" fill="#ffffff" />
          <circle cx="51.5" cy="16.5" r="10" fill="none" stroke="#fde047" strokeWidth="1.2" strokeDasharray="3 4" strokeOpacity="0.75" />
          {[
            { x: 14, y: 24, r: 3.4 },
            { x: 20, y: 12, r: 2.6 },
            { x: 48, y: 42, r: 3 },
            { x: 55, y: 30, r: 2.2 },
          ].map((e, i) => (
            <polygon
              key={i}
              points={`${e.x},${e.y - e.r * 1.8} ${e.x + e.r},${e.y} ${e.x},${e.y + e.r * 1.8} ${e.x - e.r},${e.y}`}
              fill={i % 2 === 0 ? '#fdba74' : '#e879f9'}
              opacity="0.9"
            />
          ))}
        </svg>
      );

    case 'colossus':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="52%" r="58%">
              <stop offset="0%" stopColor="#facc15" stopOpacity="0.34" />
              <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-steel`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="50%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          {[24, 32, 40].map((x, i) => (
            <g key={x}>
              <path d={`M${x - 3},42 L${x - 5},${52 + i} L${x + 1},${54 + i} L${x + 2},43`} fill="none" stroke="#334155" strokeWidth="3.4" strokeLinecap="round" />
              <circle cx={x - 5} cy={52 + i} r="1.8" fill="#facc15" />
              <path d={`M${x - 3},22 L${x - 5},${12 - i} L${x + 1},${10 - i} L${x + 2},21`} fill="none" stroke="#334155" strokeWidth="3.4" strokeLinecap="round" />
              <circle cx={x - 5} cy={12 - i} r="1.8" fill="#facc15" />
            </g>
          ))}
          <path d="M14,32 L18,20 L44,18 L50,26 L50,38 L44,44 L18,41 Z" fill={`url(#${uid}-steel)`} stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={17 + i * 4} y="24" width="3" height="17" fill={i % 2 === 0 ? '#facc15' : '#0f172a'} />
          ))}
          <rect x="30" y="26" width="30" height="6" rx="2" fill="#0f172a" />
          <rect x="32" y="27" width="26" height="1.6" fill="#f59e0b" />
          <rect x="32" y="29.4" width="26" height="1.4" fill="#f59e0b" />
          <rect x="30" y="22" width="8" height="3" fill="#334155" />
          <rect x="30" y="33" width="8" height="3" fill="#334155" />
          <rect x="57" y="25.6" width="4" height="6.8" fill="#fde68a" />
          <circle cx="23" cy="32" r="3.4" fill="#f97316" />
          <circle cx="23" cy="32" r="1.3" fill="#ffffff" />
          <line x1="20" y1="20" x2="16" y2="12" stroke="#facc15" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="15.5" cy="11" r="2" fill="#ef4444" />
          <circle cx="12" cy="44" r="3" fill="#94a3b8" fillOpacity="0.32" />
          <circle cx="8" cy="37" r="2.2" fill="#94a3b8" fillOpacity="0.22" />
        </svg>
      );

    case 'glitch':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="60%">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.55" />
              <stop offset="55%" stopColor="#6d28d9" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-crack`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#e879f9" />
            </linearGradient>
            <clipPath id={`${uid}-clip`}>
              <circle cx="32" cy="32" r="29" />
            </clipPath>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${uid}-bg)`} />
          <g clipPath={`url(#${uid}-clip)`} stroke="#22d3ee" strokeOpacity="0.22" strokeWidth="0.7">
            {[8, 16, 24, 32, 40, 48, 56].map((v) => (
              <line key={`v${v}`} x1={v} y1="0" x2={v} y2="64" />
            ))}
            {[8, 16, 24, 32, 40, 48, 56].map((v) => (
              <line key={`h${v}`} x1="0" y1={v} x2="64" y2={v} />
            ))}
          </g>
          <polygon points="32,5 55,18 55,46 32,59 9,46 9,18" fill="none" stroke="#c084fc" strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="32,12 48,21 48,43 32,52 16,43 16,21" fill="#2e1065" fillOpacity="0.55" stroke="#22d3ee" strokeWidth="1.2" strokeLinejoin="round" />
          <polygon points="32,20 41,26 41,38 32,44 23,38 23,26" fill="none" stroke="#f0abfc" strokeWidth="1.6" />
          <polygon points="32,25 37,29 32,36 27,29" fill="#e879f9" />
          <polygon points="32,28 34.5,29.8 32,33 29.5,29.8" fill="#ffffff" />
          <path d="M32,8 L27,21 L36,27 L28,38 L34,46 L30,56" fill="none" stroke={`url(#${uid}-crack)`} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M27,21 L19,24 M36,27 L44,23 M28,38 L20,42 M34,46 L42,49" fill="none" stroke="#e879f9" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
          {[
            { x: 12, y: 30, s: 3 },
            { x: 20, y: 52, s: 2.4 },
            { x: 46, y: 38, s: 3.4 },
            { x: 52, y: 22, s: 2.2 },
            { x: 40, y: 54, s: 2.6 },
            { x: 15, y: 14, s: 2 },
            { x: 50, y: 52, s: 2.2 },
          ].map((p, i) => (
            <rect
              key={i}
              x={p.x}
              y={p.y}
              width={p.s}
              height={p.s}
              fill={i % 3 === 0 ? '#22d3ee' : i % 3 === 1 ? '#e879f9' : '#ffffff'}
              opacity={0.55 + (i % 3) * 0.15}
            />
          ))}
          <circle cx="32" cy="32" r="29" fill="none" stroke="#22d3ee" strokeWidth="0.8" strokeDasharray="3 6" strokeOpacity="0.6" />
        </svg>
      );
  }
};
