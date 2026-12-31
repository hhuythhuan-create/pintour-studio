import React, { useId } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { springMorph } from '../utils/motion';

interface TravelIllustrationProps {
  isDark: boolean;
  className?: string;
}

const NIGHT_FOUR_POINT_STARS: {
  id: string;
  x: number;
  y: number;
  scale: number;
  color: string;
  delay: string;
}[] = [
  { id: 's1', x: 46, y: 34, scale: 0.92, color: '#FFFFFF', delay: '0s' },
  { id: 's2', x: 96, y: 26, scale: 1.05, color: '#BAE6FD', delay: '0.8s' },
  { id: 's3', x: 134, y: 44, scale: 0.72, color: '#FFFFFF', delay: '1.5s' },
  { id: 's4', x: 203, y: 34, scale: 0.85, color: '#BAE6FD', delay: '2.15s' },
  { id: 's5', x: 208, y: 66, scale: 0.65, color: '#FFFFFF', delay: '1.15s' },
];

const NIGHT_STAR_DOTS: {
  id: string;
  cx: number;
  cy: number;
  r: number;
  color: string;
  delay: string;
}[] = [
  { id: 'd1', cx: 68, cy: 25, r: 1.3, color: '#BAE6FD', delay: '0.4s' },
  { id: 'd2', cx: 146, cy: 26, r: 1.5, color: '#FFFFFF', delay: '1.9s' },
  { id: 'd3', cx: 192, cy: 76, r: 1.2, color: '#BAE6FD', delay: '2.6s' },
];

/**
 * Lightweight inline vector illustration in Ocean Azure / Midnight Ocean style.
 * Driven directly by React boolean `isDark` (never relying solely on CSS dark: selectors):
 * - Light mode: sunny sky, golden sun + rays, clouds, palm tree, coral camper van & waves.
 * - Dark mode: starry midnight sky, bright pure-white crescent moon with icy glow,
 *   twinkling white/ice-blue stars, soft white camper headlight beam & cozy lit cabin.
 */
export const TravelIllustration: React.FC<TravelIllustrationProps> = ({
  isDark,
  className = 'h-36 w-52',
}) => {
  const uid = useId().replace(/:/g, '');
  const moonFillId = `pt-moon-fill-${uid}`;
  const moonGlowId = `pt-moon-glow-${uid}`;
  const headlightBeamId = `pt-van-beam-${uid}`;

  return (
    <svg
      viewBox="0 0 240 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        {/* Pure bright white -> subtle cool silver gradient for the crescent moon */}
        <linearGradient id={moonFillId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>

        {/* Soft white-ice radial glow around the crescent moon (GPU-friendly, zero blur filter) */}
        <radialGradient id={moonGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.38" />
          <stop offset="48%" stopColor="#E0F2FE" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0" />
        </radialGradient>

        {/* Soft cool-warm white headlight beam for nighttime seaside camping */}
        <linearGradient id={headlightBeamId} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
          <stop offset="50%" stopColor="#E0F2FE" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Soft sky halo (explicit JS color driven by isDark) */}
      <ellipse
        cx="120"
        cy="88"
        rx="98"
        ry="62"
        fill={isDark ? '#16304F' : '#E0F2FE'}
        className="transition-colors duration-300"
      />

      {/* Twinkling white & ice-blue night stars (Dark Mode only) */}
      <AnimatePresence initial={false}>
        {isDark && (
          <motion.g
            key="night-stars"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={springMorph}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            {NIGHT_FOUR_POINT_STARS.map((star) => (
              <g key={star.id} transform={`translate(${star.x}, ${star.y}) scale(${star.scale})`}>
                <path
                  d="M0 -5 Q0.8 -0.8 5 0 Q0.8 0.8 0 5 Q-0.8 0.8 -5 0 Q-0.8 -0.8 0 -5 Z"
                  fill={star.color}
                  className="anim-star-twinkle"
                  style={{ animationDelay: star.delay }}
                />
              </g>
            ))}
            {NIGHT_STAR_DOTS.map((dot) => (
              <circle
                key={dot.id}
                cx={dot.cx}
                cy={dot.cy}
                r={dot.r}
                fill={dot.color}
                className="anim-star-twinkle"
                style={{ animationDelay: dot.delay }}
              />
            ))}
          </motion.g>
        )}
      </AnimatePresence>

      {/* Celestial Slot: Sun (isDark=false) <-> Pure Bright White Crescent Moon (isDark=true) */}
      <g transform="translate(172, 46)">
        <AnimatePresence mode="wait" initial={false}>
          {!isDark ? (
            <motion.g
              key="sun"
              initial={{ opacity: 0, scale: 0.65, rotate: -36, y: 6 }}
              animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.65, rotate: -36, y: 6 }}
              transition={springMorph}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              className="will-change-transform"
            >
              <circle
                cx="0"
                cy="0"
                r="24"
                fill="#FDE68A"
                fillOpacity="0.4"
                className="anim-sun-pulse"
              />
              <circle cx="0" cy="0" r="15" fill="#F59E0B" />
              <g
                stroke="#F59E0B"
                strokeWidth="2.4"
                strokeLinecap="round"
                className="anim-sun-pulse"
              >
                <line x1="0" y1="-24" x2="0" y2="-20" />
                <line x1="0" y1="20" x2="0" y2="24" />
                <line x1="-24" y1="0" x2="-20" y2="0" />
                <line x1="20" y1="0" x2="24" y2="0" />
                <line x1="-17" y1="-17" x2="-14" y2="-14" />
                <line x1="14" y1="14" x2="17" y2="17" />
                <line x1="17" y1="-17" x2="14" y2="-14" />
              </g>
            </motion.g>
          ) : (
            <motion.g
              key="moon"
              initial={{ opacity: 0, scale: 0.65, rotate: 36, y: 6 }}
              animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.65, rotate: 36, y: 6 }}
              transition={springMorph}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              className="will-change-transform"
            >
              {/* Soft icy-white radial glow halo */}
              <circle
                cx="-1"
                cy="1"
                r="30"
                fill={`url(#${moonGlowId})`}
                className="anim-moon-glow"
              />
              {/* Crisp pure-white crescent moon (minor inner cutout arc: large-arc=0, sweep=1) */}
              <path
                d="M4 -13.94 A14.5 14.5 0 1 0 13.79 4.48 A11.8 11.8 0 0 1 4 -13.94 Z"
                fill={`url(#${moonFillId})`}
              />
              {/* Subtle bright white inner edge specular */}
              <path
                d="M2.2 -13.2 A13.6 13.6 0 0 0 -10.8 7.6"
                stroke="#FFFFFF"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeOpacity="0.9"
              />
            </motion.g>
          )}
        </AnimatePresence>
      </g>

      {/* Soft floating clouds */}
      <path
        d="M52 46C52 41.6 55.6 38 60 38C61.2 38 62.4 38.3 63.4 38.8C65.2 35.4 68.8 33 73 33C79.1 33 84 37.9 84 44C84 44.3 84 44.7 83.9 45C87.4 45.5 90 48.5 90 52C90 55.9 86.9 59 83 59H58C54.1 59 51 55.9 51 52C51 49.4 51.4 47.4 52 46Z"
        fill={isDark ? '#1E3A5F' : '#FFFFFF'}
        className="anim-cloud-drift transition-colors duration-300"
      />
      <path
        d="M114 34C114 31.2 116.2 29 119 29C120.8 29 122.4 30 123.3 31.4C124.2 30.8 125.3 30.5 126.5 30.5C129.5 30.5 132 33 132 36C132 39 129.5 41.5 126.5 41.5H118C115.8 41.5 114 39.7 114 37.5V34Z"
        fill={isDark ? '#1E3A5F' : '#FFFFFF'}
        fillOpacity={isDark ? 0.8 : 0.88}
        className="anim-cloud-drift-reverse transition-colors duration-300"
      />

      {/* Distant sky-blue island silhouette */}
      <path
        d="M36 112C54 90 88 86 118 106C138 92 174 92 198 112H36Z"
        fill={isDark ? '#0369A1' : '#BAE6FD'}
        fillOpacity={isDark ? 0.42 : 1}
        className="transition-colors duration-300"
      />

      {/* Gently swaying palm tree (left) */}
      <g className="anim-palm-sway">
        <path
          d="M54 116C54 96 58 78 68 63"
          stroke="#8C5A3C"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path d="M68 63C54 54 42 58 34 68C46 66 56 66 68 63Z" fill="#0284C7" />
        <path d="M68 63C58 48 48 44 38 47C49 52 58 56 68 63Z" fill="#0369A1" />
        <path d="M68 63C74 48 86 45 96 50C85 54 76 58 68 63Z" fill="#0EA5E9" />
        <path d="M68 63C80 56 92 60 100 71C88 68 78 66 68 63Z" fill="#0284C7" />
        <circle cx="65" cy="67" r="2.8" fill="#6E442B" />
        <circle cx="71" cy="68" r="2.8" fill="#6E442B" />
      </g>

      {/* Warm Coral-Orange Camper Van */}
      <g className="anim-van-bob">
        <g transform="translate(88, 76)">
          {/* Nighttime soft white headlight beam cone */}
          <motion.g
            initial={false}
            animate={{ opacity: isDark ? 1 : 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <path d="M74 23.5 L118 16 L118 36 L74 28.5 Z" fill={`url(#${headlightBeamId})`} />
            <circle cx="72.5" cy="26" r="5.5" fill="#FFFFFF" fillOpacity="0.35" />
          </motion.g>

          {/* Luggage rack + suitcase + surfboard */}
          <rect x="14" y="0" width="38" height="4" rx="2" fill="#0369A1" />
          <rect x="20" y="-8" width="16" height="9" rx="2.5" fill="#FDE68A" />
          <rect x="38" y="-6" width="11" height="7" rx="2" fill="#0EA5E9" />

          {/* Van body */}
          <path
            d="M6 16C6 9.4 11.4 4 18 4H58C64.6 4 70 9.4 72 16L76 28C77 31 75 34 72 34H8C5.8 34 4 32.2 4 30V18C4 16.9 4.9 16 6 16Z"
            fill="#FFFFFF"
            stroke="#DCEBF7"
            strokeWidth="1.5"
          />

          {/* Lower coral-orange band */}
          <path
            d="M4 21H74L76 28C77 31 75 34 72 34H8C5.8 34 4 32.2 4 30V21Z"
            fill="#F97316"
          />

          {/* Camper Windows — Ocean Azure by day, soft warm-white cabin light at night */}
          <rect
            x="12"
            y="9"
            width="14"
            height="9"
            rx="2.5"
            fill={isDark ? '#E0F2FE' : '#0284C7'}
            fillOpacity={isDark ? 0.92 : 0.82}
            className="transition-colors duration-300"
          />
          <rect
            x="30"
            y="9"
            width="15"
            height="9"
            rx="2.5"
            fill={isDark ? '#E0F2FE' : '#0284C7'}
            fillOpacity={isDark ? 0.92 : 0.82}
            className="transition-colors duration-300"
          />
          <path
            d="M49 9H60C62.5 9 64.5 11 65.5 13.5L67 18H49V9Z"
            fill={isDark ? '#BAE6FD' : '#0369A1'}
            fillOpacity={isDark ? 0.86 : 0.88}
            className="transition-colors duration-300"
          />

          {/* Headlight bulb */}
          <circle
            cx="72"
            cy="26"
            r="2.6"
            fill={isDark ? '#FFFFFF' : '#FDE68A'}
            className="transition-colors duration-300"
          />

          {/* Wheels */}
          <circle cx="20" cy="34" r="6.5" fill="#0F2942" />
          <circle cx="20" cy="34" r="2.8" fill="#E0F2FE" />
          <circle cx="58" cy="34" r="6.5" fill="#0F2942" />
          <circle cx="58" cy="34" r="2.8" fill="#E0F2FE" />
        </g>
      </g>

      {/* Ocean Azure Waves */}
      <g className="anim-wave-float">
        <path
          d="M24 122C42 114 60 114 78 122C96 130 114 130 132 122C150 114 168 114 186 122C198 127 208 128 218 124V136C204 142 184 144 120 144C56 144 36 142 24 134V122Z"
          fill="#0284C7"
          fillOpacity={isDark ? 0.28 : 0.2}
        />
        <path
          d="M34 129C52 123 68 123 86 129C104 135 122 135 140 129C158 123 176 123 194 129C201 131.5 206 132 212 131"
          stroke={isDark ? '#38BDF8' : '#0284C7'}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      <path
        d="M54 138C70 134 86 134 102 138C118 142 134 142 150 138C166 134 180 134 192 138"
        stroke={isDark ? '#7DD3FC' : '#0EA5E9'}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeOpacity="0.78"
        className="anim-cloud-drift-reverse"
      />
    </svg>
  );
};
