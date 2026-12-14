import React from "react";

// Palette tokens: exact Cat_1 colors in light mode, white cat in dark mode ([data-theme="ink"]).
const FUR = "var(--cat-fur, #353535)";
const DARK = "var(--cat-dark, #232323)";
const MASK = "var(--cat-mask, #232323)";
const EYE = "var(--cat-eye, #f9e451)";
const WHISKER = "var(--cat-whisker, #8c8c8c)";
const PAW = "var(--cat-paw, #9b9b9b)";
const MOUTH = "var(--cat-mouth, #4e4e4e)";
const SHADOW = "var(--cat-shadow, rgba(240, 240, 240, 0.65))";

// Exact pixel rectangles extracted from Cat_1 (8-bit-cat.json) so both
// the sitting idle cat and the running cat keep the exact same appearance.
const CAT_HEAD_RECTS = [
  [8, 16, 85, 70, FUR],
  [24, 16, 69, 77, FUR],
  [93, 24, 9, 62, FUR],
  [52, 94, 8, 8, "#242321"],
  [52, 68, 8, 8, MOUTH],
  [68, 68, 8, 8, MOUTH],
  [60, 60, 8, 8, "#ee8998"],
  [60, 94, 8, 8, "#f9e451"],
  [24, 86, 60, 8, "#82180f"],
  [8, 78, 16, 8, "#82180f"],
  [0, 32, 8, 44, DARK],
  [8, 16, 8, 16, DARK],
  [85, 8, 8, 16, DARK],
  [60, 8, 33, 8, DARK],
  [69, 0, 16, 16, DARK],
  [25, 43, 68, 16, MASK],
  [41, 34, 35, 25, MASK],
  [16, 8, 33, 8, DARK],
  [25, 0, 16, 16, DARK],
  [33, 16, 8, 8, "#eb8997"],
  [33, 8, 8, 8, "#ce5b72"],
  [77, 16, 8, 8, "#eb8997"],
  [77, 8, 8, 8, "#ce5b72"],
  [47, 86, 30, 8, "#b9271a"],
  [0, 68, 17, 8, WHISKER],
  [0, 50, 17, 8, WHISKER],
  [102, 68, 8, 8, WHISKER],
  [102, 50, 8, 8, WHISKER],
  [33, 43, 8, 16, EYE],
  [76, 43, 8, 16, EYE],
];

const IDLE_FRAMES = [
  // Frame 0 (t=0): eyes open
  [
    [37, 139, 18, 16, DARK],
    [55, 208, 25, 16, DARK],
    [46, 147, 18, 69, DARK],
    [167, 208, 25, 16, FUR],
    [72, 164, 111, 60, FUR],
    [80, 147, 103, 17, FUR],
    [88, 139, 95, 8, FUR],
    [72, 164, 8, 50, DARK],
    [80, 147, 8, 17, DARK],
    [123, 199, 8, 25, DARK],
    [161, 199, 8, 25, DARK],
    [115, 208, 8, 8, DARK],
    [169, 208, 8, 8, DARK],
    [88, 139, 8, 8, DARK],
    [96, 131, 27, 8, DARK],
    [99, 216, 24, 8, PAW],
    [169, 216, 23, 8, PAW],
    [107, 61, 85, 70, FUR],
    [123, 61, 69, 77, FUR],
    [192, 69, 9, 62, FUR],
    [151, 139, 8, 8, "#242321"],
    [151, 113, 8, 8, MOUTH],
    [167, 113, 8, 8, MOUTH],
    [159, 105, 8, 8, "#ee8998"],
    [159, 139, 8, 8, "#f9e451"],
    [123, 131, 60, 8, "#82180f"],
    [107, 123, 16, 8, "#82180f"],
    [99, 77, 8, 44, DARK],
    [107, 61, 8, 16, DARK],
    [184, 53, 8, 16, DARK],
    [159, 53, 33, 8, DARK],
    [168, 45, 16, 16, DARK],
    [124, 88, 68, 16, MASK],
    [140, 79, 35, 25, MASK],
    [115, 53, 33, 8, DARK],
    [124, 45, 16, 16, DARK],
    [132, 61, 8, 8, "#eb8997"],
    [132, 53, 8, 8, "#ce5b72"],
    [176, 61, 8, 8, "#eb8997"],
    [176, 53, 8, 8, "#ce5b72"],
    [146, 131, 30, 8, "#b9271a"],
    [99, 113, 17, 8, WHISKER],
    [99, 95, 17, 8, WHISKER],
    [201, 113, 8, 8, WHISKER],
    [201, 95, 8, 8, WHISKER],
    [132, 88, 8, 16, EYE],
    [175, 88, 8, 16, EYE],
  ],
  // Frame 1 (t=13): eyes blinking + subtle bob
  [
    [37, 157, 18, 16, DARK],
    [55, 208, 25, 16, DARK],
    [46, 166, 18, 50, DARK],
    [167, 209.4, 25, 14.6, FUR],
    [72, 169.2, 111, 54.8, FUR],
    [80, 153.6, 103, 15.5, FUR],
    [88, 146.3, 95, 7.3, FUR],
    [72, 169.2, 8, 45.7, DARK],
    [80, 153.6, 8, 15.5, DARK],
    [123, 201.2, 8, 22.9, DARK],
    [161, 201.2, 8, 22.9, DARK],
    [115, 209.4, 8, 7.3, DARK],
    [169, 209.4, 8, 7.3, DARK],
    [88, 146.3, 8, 7.3, DARK],
    [96, 139, 27, 7.3, DARK],
    [99, 216.7, 24, 7.3, PAW],
    [169, 216.7, 23, 7.3, PAW],
    [107, 69, 85, 70, FUR],
    [123, 69, 69, 77, FUR],
    [192, 77, 9, 62, FUR],
    [151, 147, 8, 8, "#242321"],
    [151, 121, 8, 4, MOUTH],
    [167, 121, 8, 4, MOUTH],
    [159, 113, 8, 8, "#ee8998"],
    [159, 147, 8, 8, "#f9e451"],
    [123, 139, 60, 8, "#82180f"],
    [107, 131, 16, 8, "#82180f"],
    [99, 85, 8, 44, DARK],
    [107, 69, 8, 16, DARK],
    [184, 61, 8, 16, DARK],
    [159, 61, 33, 8, DARK],
    [168, 53, 16, 16, DARK],
    [124, 96, 68, 16, MASK],
    [140, 87, 35, 25, MASK],
    [115, 61, 33, 8, DARK],
    [124, 53, 16, 16, DARK],
    [132, 69, 8, 8, "#eb8997"],
    [132, 61, 8, 8, "#ce5b72"],
    [176, 69, 8, 8, "#eb8997"],
    [176, 61, 8, 8, "#ce5b72"],
    [146, 139, 30, 8, "#b9271a"],
    [99, 121, 17, 8, WHISKER],
    [99, 103, 17, 8, WHISKER],
    [201, 121, 8, 8, WHISKER],
    [201, 103, 8, 8, WHISKER],
    [132, 102, 8, 5, EYE],
    [175, 102, 8, 5, EYE],
  ],
];

// Each running pose is drawn on a 32px grid using the exact Cat_1 colors & head.
const poses = [
  { hip: 9, y: 20, tail: "M10 21H5V19H3V14", rear: [[6, 26], [9, 26]], front: [[17, 25], [20, 24]] },
  { hip: 8, y: 18, tail: "M9 19H5V17H2V13", rear: [[3, 25], [6, 26]], front: [[20, 22], [24, 21]] },
  { hip: 7, y: 16, tail: "M8 17H4V16H2V13", rear: [[2, 21], [5, 23]], front: [[23, 19], [27, 18]] },
  { hip: 8, y: 19, tail: "M9 20H5V17H2V13", rear: [[6, 22], [10, 24]], front: [[23, 26], [20, 26]] },
  { hip: 11, y: 19, tail: "M12 20H7V18H4V12H6", rear: [[16, 24], [13, 24]], front: [[17, 23], [14, 23]] },
  { hip: 10, y: 20, tail: "M11 21H6V19H3V12H5", rear: [[13, 26], [10, 26]], front: [[15, 24], [18, 24]] },
];

function Leg({ x, y, paw: [toe, ground], far }) {
  const knee = Math.round((x + toe) / 2);
  return (
    <g>
      <path
        stroke={far ? DARK : FUR}
        strokeWidth="3"
        fill="none"
        d={`M${x} ${y}H${knee}V${ground - 1}H${toe}`}
      />
      <rect x={toe} y={ground - 1} width="3" height="2" fill={PAW} />
    </g>
  );
}

export default function CatRun() {
  return (
    <svg className="cat-run" viewBox="0 0 192 32" shapeRendering="crispEdges" fill={FUR}>
      <defs>
        <g id="cat-run-head" transform="translate(15.2 -13.2) scale(0.135)">
          {CAT_HEAD_RECTS.map(([x, y, w, h, fill], idx) => (
            <rect key={idx} x={x} y={y} width={w} height={h} fill={fill} />
          ))}
        </g>
      </defs>
      {poses.map(({ hip, y, tail, rear, front }, i) => (
        <g key={i} transform={`translate(${32 * i} 0)`}>
          <path d={tail} stroke={DARK} strokeWidth="3" fill="none" />
          {[0, 1].map((side) => (
            <g key={side}>
              <Leg x={hip + 2} y={y + 1} paw={rear[side]} far={!side} />
              <Leg x={18} y={y + 1} paw={front[side]} far={!side} />
            </g>
          ))}
          <rect x={hip} y={y - 2} width={21 - hip} height="6" fill={FUR} />
          <rect x={hip + 2} y={y - 3} width={18 - hip} height="2" fill={FUR} />
          <rect x={hip} y={y - 2} width="2" height="5" fill={DARK} />
          <rect x={hip + 2} y={y - 3} width={14 - hip > 2 ? 14 - hip : 3} height="1" fill={DARK} />
          <use href="#cat-run-head" y={y} />
        </g>
      ))}
    </svg>
  );
}

export function CatPlay({ game }) {
  return (
    <svg className={`cat-play cat-${game}`} viewBox="0 0 256 256" shapeRendering="crispEdges" fill={FUR}>
      <ellipse cx="118" cy="226" rx="90" ry="12" fill={SHADOW} />
      <g className="cat-spring">
        <path className="cat-tail" fill={DARK} d="M85 218H35v-10H22v-52h16v40h10v8h37z" />
        <path d="M60 216v-52h12v-12h25v-26h66v90z" />
        <path fill={DARK} d="M60 216v-46h10v35h28v11zm60 0v-45h10v45z" />
        <path fill={PAW} d="M83 212h30v12H83zm52 0h32v12h-32z" />
        <g transform="translate(78 55)">
          {CAT_HEAD_RECTS.map(([x, y, w, h, fill], i) =>
            <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />)}
        </g>
        <g className="cat-wave-paw">
          <path fill={DARK} d="M150 164h24v-10h12v-22h19v34h-9v11h-46z" />
          <path d="M180 142v-23h7v-7h19v7h7v23z" />
          <path fill="#ef899d" d="M190 129h13v9h-13zm-4-9h6v6h-6zm15 0h6v6h-6z" />
        </g>
      </g>
      {game === "butterfly" && <g className="cat-flutter">
        <path fill="#ec915e" d="M202 63h-12V45h8v5h7v10h5V49h7v-6h8v20h-10v8h-17v-8z" />
        <path d="M205 54h6v18h-6z" />
      </g>}
    </svg>
  );
}

function CatRest({ asleep }) {
  return (
    <svg viewBox="0 0 256 256" shapeRendering="crispEdges" fill={FUR}>
      <ellipse cx="128" cy="226" rx="116" ry="12" fill={SHADOW} />
      <path className="cat-tail" fill={DARK} d="M70 218H25v-8H13v-24h9v-10h13v17H29v7h41z" />
      <path d="M44 216v-40h10v-14h13v-9h63v9h23v16h32v38z" />
      <path fill={DARK} d="M44 216h72v-10H78v-18H66v18H44z" />
      <path fill={PAW} d="M76 212h36v10H76zm77 0h30v10h-30zm44 0h35v10h-35z" />
      <g transform={asleep ? "translate(120 110)" : "translate(120 91)"}>
        {CAT_HEAD_RECTS.map(([x, y, w, h, fill], i) => (
          fill === EYE && asleep
            ? <path key={i} fill={MOUTH} d={`M${x - 5} 51h5v4h9v-4h5v8h-19z`} />
            : <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />
        ))}
      </g>
      {asleep && <g className="cat-snore" fill={FUR}>
        <path id="cat-z" d="M95 105h24v6h-6v6h-6v6h12v6H95v-6h6v-6h6v-6H95z" />
        <use href="#cat-z" transform="translate(-64 -66) scale(1.25)" />
      </g>}
    </svg>
  );
}

export function CatIdle({ pose }) {
  if (pose === "nap" || pose === "lie") return <CatRest asleep={pose === "nap"} />;
  return (
    <svg className="cat-idle-sprite" viewBox="0 0 512 256" shapeRendering="crispEdges">
      {IDLE_FRAMES.map((rects, frameIndex) => (
        <g key={frameIndex} transform={`translate(${256 * frameIndex + 4} 0)`}>
          <ellipse cx="122.5" cy="226.5" rx="106.5" ry="15.5" fill={SHADOW} />
          {rects.map(([x, y, w, h, fill], idx) => (
            <rect key={idx} x={x} y={y} width={w} height={h} fill={fill} />
          ))}
        </g>
      ))}
    </svg>
  );
}
