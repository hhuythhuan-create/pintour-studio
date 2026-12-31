import React from 'react';

interface TravelIllustrationProps {
  className?: string;
}

/**
 * Lightweight inline vector illustration in Tropical Teal style:
 * sunny sky, palm tree, coral camper van & suitcases on golden beach, and turquoise ocean waves.
 */
export const TravelIllustration: React.FC<TravelIllustrationProps> = ({
  className = 'h-36 w-52',
}) => {
  return (
    <svg
      viewBox="0 0 240 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Soft tropical sky halo */}
      <ellipse cx="120" cy="88" rx="98" ry="62" fill="#E8F5F3" className="dark:fill-slate-800/70" />

      {/* Warm golden sun & breathing glow */}
      <circle cx="172" cy="46" r="24" fill="#FFD166" fillOpacity="0.28" className="anim-sun-pulse" />
      <circle cx="172" cy="46" r="15" fill="#FFD166" />
      <g stroke="#FFD166" strokeWidth="2.4" strokeLinecap="round" className="anim-sun-pulse">
        <line x1="172" y1="22" x2="172" y2="26" />
        <line x1="172" y1="66" x2="172" y2="70" />
        <line x1="148" y1="46" x2="152" y2="46" />
        <line x1="192" y1="46" x2="196" y2="46" />
        <line x1="155" y1="29" x2="158" y2="32" />
        <line x1="186" y1="60" x2="189" y2="63" />
        <line x1="189" y1="29" x2="186" y2="32" />
      </g>

      {/* Soft floating clouds */}
      <path
        d="M52 46C52 41.6 55.6 38 60 38C61.2 38 62.4 38.3 63.4 38.8C65.2 35.4 68.8 33 73 33C79.1 33 84 37.9 84 44C84 44.3 84 44.7 83.9 45C87.4 45.5 90 48.5 90 52C90 55.9 86.9 59 83 59H58C54.1 59 51 55.9 51 52C51 49.4 51.4 47.4 52 46Z"
        fill="#FFFFFF"
        className="anim-cloud-drift dark:fill-slate-700"
      />
      <path
        d="M114 34C114 31.2 116.2 29 119 29C120.8 29 122.4 30 123.3 31.4C124.2 30.8 125.3 30.5 126.5 30.5C129.5 30.5 132 33 132 36C132 39 129.5 41.5 126.5 41.5H118C115.8 41.5 114 39.7 114 37.5V34Z"
        fill="#FFFFFF"
        fillOpacity="0.85"
        className="anim-cloud-drift-reverse dark:fill-slate-700/80"
      />

      {/* Distant turquoise island hill */}
      <path
        d="M36 112C54 90 88 86 118 106C138 92 174 92 198 112H36Z"
        fill="#B6E6DC"
        className="dark:fill-teal-900/50"
      />

      {/* Gently swaying palm tree (left) */}
      <g className="anim-palm-sway">
        <path
          d="M54 116C54 96 58 78 68 63"
          stroke="#8C5A3C"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path d="M68 63C54 54 42 58 34 68C46 66 56 66 68 63Z" fill="#00A886" />
        <path d="M68 63C58 48 48 44 38 47C49 52 58 56 68 63Z" fill="#008F72" />
        <path d="M68 63C74 48 86 45 96 50C85 54 76 58 68 63Z" fill="#00A886" />
        <path d="M68 63C80 56 92 60 100 71C88 68 78 66 68 63Z" fill="#008F72" />
        <circle cx="65" cy="67" r="2.8" fill="#6E442B" />
        <circle cx="71" cy="68" r="2.8" fill="#6E442B" />
      </g>

      {/* Coral Tropical Camper Van (soft bobbing wrapper) */}
      <g className="anim-van-bob">
        <g transform="translate(88, 76)">
          {/* Luggage rack + suitcase + surfboard */}
          <rect x="14" y="0" width="38" height="4" rx="2" fill="#247BA0" />
          <rect x="20" y="-8" width="16" height="9" rx="2.5" fill="#FFD166" />
          <rect x="38" y="-6" width="11" height="7" rx="2" fill="#00A886" />
          {/* Van body */}
          <path
            d="M6 16C6 9.4 11.4 4 18 4H58C64.6 4 70 9.4 72 16L76 28C77 31 75 34 72 34H8C5.8 34 4 32.2 4 30V18C4 16.9 4.9 16 6 16Z"
            fill="#FFFFFF"
            stroke="#D4ECE7"
            strokeWidth="1.5"
          />
          {/* Lower coral band */}
          <path
            d="M4 21H74L76 28C77 31 75 34 72 34H8C5.8 34 4 32.2 4 30V21Z"
            fill="#FF6B5B"
          />
          {/* Windows */}
          <rect x="12" y="9" width="14" height="9" rx="2.5" fill="#247BA0" fillOpacity="0.82" />
          <rect x="30" y="9" width="15" height="9" rx="2.5" fill="#247BA0" fillOpacity="0.82" />
          <path d="M49 9H60C62.5 9 64.5 11 65.5 13.5L67 18H49V9Z" fill="#247BA0" fillOpacity="0.88" />
          {/* Headlight */}
          <circle cx="72" cy="26" r="2.5" fill="#FFD166" />
          {/* Wheels */}
          <circle cx="20" cy="34" r="6.5" fill="#12303B" />
          <circle cx="20" cy="34" r="2.8" fill="#E8F5F3" />
          <circle cx="58" cy="34" r="6.5" fill="#12303B" />
          <circle cx="58" cy="34" r="2.8" fill="#E8F5F3" />
        </g>
      </g>

      {/* Turquoise & Ocean Blue Waves */}
      <g className="anim-wave-float">
        <path
          d="M24 122C42 114 60 114 78 122C96 130 114 130 132 122C150 114 168 114 186 122C198 127 208 128 218 124V136C204 142 184 144 120 144C56 144 36 142 24 134V122Z"
          fill="#00A886"
          fillOpacity="0.22"
        />
        <path
          d="M34 129C52 123 68 123 86 129C104 135 122 135 140 129C158 123 176 123 194 129C201 131.5 206 132 212 131"
          stroke="#00A886"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      <path
        d="M54 138C70 134 86 134 102 138C118 142 134 142 150 138C166 134 180 134 192 138"
        stroke="#247BA0"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeOpacity="0.7"
        className="anim-cloud-drift-reverse"
      />
    </svg>
  );
};
