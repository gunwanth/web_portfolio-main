import React from "react";

// Each pose is drawn on a 32px grid. Paw coordinates are absolute so
// planted feet stay on the ground while the spine rises and falls.
const poses = [
  // push off
  { hip: 10, y: 20, tail: "M11 21H6V19H4V14", rear: [[7,26],[10,26]], front: [[18,25],[21,24]] },
  { hip: 9, y: 18, tail: "M10 19H6V17H3V13", rear: [[4,25],[7,26]], front: [[21,22],[25,21]] },
  // airborne, legs extended
  { hip: 8, y: 16, tail: "M9 17H5V16H2V13", rear: [[2,21],[5,23]], front: [[25,19],[29,18]] },
  { hip: 8, y: 17, tail: "M9 18H5V17H2V15", rear: [[4,20],[7,22]], front: [[27,21],[25,23]] },
  // forepaws land, hind legs swing through
  { hip: 9, y: 19, tail: "M10 20H6V17H3V13", rear: [[7,22],[11,24]], front: [[24,26],[21,26]] },
  { hip: 11, y: 21, tail: "M12 22H7V20H4V14", rear: [[12,25],[15,25]], front: [[21,26],[18,26]] },
  // collect and plant the hind paws
  { hip: 12, y: 19, tail: "M13 20H8V18H5V12H7", rear: [[17,24],[14,24]], front: [[18,23],[15,23]] },
  { hip: 11, y: 20, tail: "M12 21H7V19H4V12H6", rear: [[14,26],[11,26]], front: [[16,24],[19,24]] },
];

function Leg({ x, y, paw: [toe, ground], far }) {
  const knee = Math.round((x + toe) / 2);
  return <path stroke={far ? "#171719" : "#303033"} strokeWidth="3" fill="none"
    d={`M${x} ${y}H${knee}V${ground - 1}H${toe}v1h2`} />;
}

export default function CatRun() {
  return <svg className="cat-run" viewBox="0 0 256 32" shapeRendering="crispEdges" fill="#2c2c2e">
    {poses.map(({ hip, y, tail, rear, front }, i) => (
      <g key={i} transform={`translate(${32 * i} 0)`}>
        <path d={tail} stroke="#242426" strokeWidth="3" fill="none" />
        {[0, 1].map(side => <g key={side}>
          <Leg x={hip + 2} y={y + 1} paw={rear[side]} far={!side}/>
          <Leg x={19} y={y + 1} paw={front[side]} far={!side}/>
        </g>)}
        <g transform={`translate(0 ${y})`}>
          <rect x={hip} y="-2" width={22 - hip} height="6"/>
          <rect x={hip + 2} y="-3" width={19 - hip} height="2"/>
          <path fill="#b32a21" d="M17 -3h6v2h-6z"/>
          <path fill="#ffdc54" d="M21 -1h2v2h-2z"/>
          <path d="M16 -5v-6h1v-3h3v2h2v1h2v-1h2v-2h3v4h1v5h-2v2H18v-2z"/>
          <path fill="#ef899d" d="M18 -12h1v2h-1zM27 -12h1v2h-1zM23 -6h1v1h-1z"/>
          <path fill="#171719" d="M18 -9h12v3H18z"/>
          <path fill="#ffe65c" d="M20 -8h2v1h-2zM26 -8h2v1h-2z"/>
        </g>
      </g>
    ))}
  </svg>;
}
