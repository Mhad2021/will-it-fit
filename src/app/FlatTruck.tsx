// The load drawn flat from the passenger's side, for a browser without 3D graphics: each thing as the rectangle it
// takes along the truck's length and height, the ones nearest the viewer drawn last. An empty truck has its side closed,
// with the page's name painted on it, as the 3D one has.

import type { ItemGroup, LoadPlan } from '../engine/contract.ts';

const FILLS: Record<ItemGroup, string> = {
  appliance: '#c9ced3', furniture: '#c08a4e', mattress: '#efe8da', box: '#c99a63', odd: '#2f7f79',
};

export function FlatTruck({ plan }: { plan: LoadPlan }) {
  const { length, height } = plan.truck.inside;
  const cab = 70;
  const items = [...plan.placements].sort((one, other) => (one.at.z + one.size.z) - (other.at.z + other.size.z));
  return (
    <svg className="stage-flat" viewBox={`${-cab - 10} -14 ${length + cab + 30} ${height + 50}`} role="img"
      aria-label={`A ${plan.truck.name} from the side, ${Math.round(plan.fill * 100)}% full`}>
      <path d={`M${-cab} ${height + 8}v-46l22-34H-4v80z`} fill="#f26b1d" />
      <path d={`M${-cab + 10} ${height - 40}l14-22h20v22z`} fill="#14233c" />
      <rect x="-3" y="-6" width={length + 6} height={height + 14} fill="#f4efe4" />
      {items.length > 0 ? <rect x="0" y="0" width={length} height={height} fill="#dcd4c3" /> : (
        <g className="stage-paint" fontSize={height * 0.5} textAnchor="middle" fill="#14233c">
          <text x={length / 2} y={height * 0.46}>WILL IT</text>
          <text x={length / 2} y={height * 0.92} fill="#f26b1d">FIT?</text>
        </g>
      )}
      {items.map(({ uid, item, at, size }) => (
        <rect key={uid} x={at.x} y={height - at.y - size.y} width={size.x} height={size.y} fill={FILLS[item.group]}
          stroke="#14233c" strokeWidth="1">
          <title>{item.label}</title>
        </rect>
      ))}
      {[-cab + 24, length - 66, length - 28].map((x) => (
        <g key={x}>
          <circle cx={x} cy={height + 14} r="16" fill="#14233c" />
          <circle cx={x} cy={height + 14} r="6" fill="#f4efe4" />
        </g>
      ))}
    </svg>
  );
}
