import { CITIES } from '@vtp/shared';

interface Point {
  lat: number;
  lng: number;
}

export interface MapRoute {
  id: string;
  origin: Point | null;
  destination: Point | null;
  position?: Point | null;
  label?: string;
  active?: boolean;
}

// Equirectangular projection of southern Canada (schematic — not a basemap).
const BOUNDS = { minLng: -126, maxLng: -60, minLat: 41.5, maxLat: 55.5 };
const W = 720;
const H = 260;

function project(p: Point): [number, number] {
  const x = ((p.lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * W;
  const y = H - ((p.lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * H;
  return [x, y];
}

const LABELLED = new Set(['Vancouver', 'Calgary', 'Edmonton', 'Regina', 'Winnipeg', 'Thunder Bay', 'Toronto', 'Ottawa', 'Montréal', 'Québec City', 'Halifax']);

/** Schematic network map with simulated in-transit positions (no real GPS). */
export function RouteMap({ routes, height = 260 }: { routes: MapRoute[]; height?: number }) {
  return (
    <div className="relative overflow-hidden rounded-lg bg-[linear-gradient(180deg,#f8fafc,#eef2f7)] ring-1 ring-slate-200">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" style={{ height }} role="img" aria-label="Schematic map of active routes across Canada">
        <defs>
          <pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M36 0H0V36" fill="none" stroke="#e2e8f0" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#grid)" />
        {CITIES.map((c) => {
          const [x, y] = project(c);
          return (
            <g key={c.name}>
              <circle cx={x} cy={y} r={2.5} fill="#94a3b8" />
              {LABELLED.has(c.name) && (
                <text x={x + 5} y={y - 5} fontSize="10" fill="#64748b" fontFamily="inherit">
                  {c.name}
                </text>
              )}
            </g>
          );
        })}
        {routes.map((r) => {
          if (!r.origin || !r.destination) return null;
          const [x1, y1] = project(r.origin);
          const [x2, y2] = project(r.destination);
          const pos = r.position ? project(r.position) : null;
          const color = r.active === false ? '#94a3b8' : '#257de0';
          return (
            <g key={r.id}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="2" strokeDasharray="4 4" strokeOpacity="0.55" />
              {pos && <line x1={x1} y1={y1} x2={pos[0]} y2={pos[1]} stroke={color} strokeWidth="2.5" strokeLinecap="round" />}
              <circle cx={x1} cy={y1} r="4.5" fill="#fff" stroke={color} strokeWidth="2" />
              <circle cx={x2} cy={y2} r="4.5" fill={color} stroke="#fff" strokeWidth="2" />
              {pos && (
                <g>
                  <circle cx={pos[0]} cy={pos[1]} r="10" fill={color} fillOpacity="0.18">
                    <animate attributeName="r" values="7;12;7" dur="2.4s" repeatCount="indefinite" />
                  </circle>
                  <circle cx={pos[0]} cy={pos[1]} r="5" fill="#f47230" stroke="#fff" strokeWidth="2" />
                  {r.label && (
                    <text x={pos[0]} y={pos[1] + 20} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#0f172a" fontFamily="inherit">
                      {r.label}
                    </text>
                  )}
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <div className="absolute right-3 bottom-2 flex items-center gap-3 rounded-md bg-white/80 px-2 py-1 text-[10.5px] text-slate-500 backdrop-blur">
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full border-2 border-[#257de0] bg-white" /> Origin
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full bg-[#257de0]" /> Destination
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full bg-[#f47230]" /> Truck (simulated)
        </span>
      </div>
    </div>
  );
}
