import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Crosshair } from 'lucide-react';
import type { Checkpoint, GeoPosition, OrderMode, StartPoint } from '../types';

interface Props {
  startPoint: StartPoint;
  checkpoints: Checkpoint[];
  orderMode: OrderMode;
  completedIds: Set<string>;
  nextSequentialIndex: number;
  userPos: GeoPosition | null;
  hasStarted: boolean;
  onSelectCheckpoint?: (cp: Checkpoint) => void;
}

function makeCircleBadge(label: string, bg: string, border = '#ffffff') {
  return L.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="
      width:30px;height:30px;border-radius:9999px;
      background:${bg};color:#fff;font-weight:700;font-size:12px;
      display:flex;align-items:center;justify-content:center;
      border:2.5px solid ${border};
      box-shadow:0 2px 6px rgba(0,0,0,0.35);
    ">${label}</div>`,
  });
}

export function LeafletPlayMap({
  startPoint,
  checkpoints,
  orderMode,
  completedIds,
  nextSequentialIndex,
  userPos,
  hasStarted,
  onSelectCheckpoint,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const staticGroupRef = useRef<L.LayerGroup | null>(null);
  const playerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasCenteredRef = useRef(false);

  const onSelectRef = useRef(onSelectCheckpoint);
  onSelectRef.current = onSelectCheckpoint;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView(
      [startPoint.lat, startPoint.lng],
      18
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    staticGroupRef.current = L.layerGroup().addTo(map);
    playerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      staticGroupRef.current = null;
      playerGroupRef.current = null;
    };
  }, []);

  // 繪製起點與打卡點
  useEffect(() => {
    const group = staticGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 起點
    L.circle([startPoint.lat, startPoint.lng], {
      radius: startPoint.radiusMeters,
      color: '#0284c7',
      fillColor: '#38bdf8',
      fillOpacity: hasStarted ? 0.08 : 0.25,
      weight: 2,
    }).addTo(group);
    L.marker([startPoint.lat, startPoint.lng], {
      icon: makeCircleBadge('S', '#0284c7'),
    }).addTo(group);

    // 依序模式連線
    if (orderMode === 'sequential' && checkpoints.length > 0) {
      const latlngs: L.LatLngExpression[] = [
        [startPoint.lat, startPoint.lng],
        ...checkpoints.map((c) => [c.lat, c.lng] as L.LatLngExpression),
      ];
      L.polyline(latlngs, {
        color: '#94a3b8',
        weight: 2,
        dashArray: '5 5',
      }).addTo(group);
    }

    checkpoints.forEach((cp, idx) => {
      const isDone = completedIds.has(cp.id);
      const isLocked =
        orderMode === 'sequential' && !isDone && idx !== nextSequentialIndex;

      const color = isDone ? '#16a34a' : isLocked ? '#94a3b8' : '#ea580c';
      L.circle([cp.lat, cp.lng], {
        radius: cp.radiusMeters,
        color,
        fillColor: color,
        fillOpacity: isDone ? 0.12 : isLocked ? 0.08 : 0.25,
        weight: 2,
      }).addTo(group);

      const marker = L.marker([cp.lat, cp.lng], {
        icon: makeCircleBadge(isDone ? '✓' : `${idx + 1}`, color),
      }).addTo(group);

      marker.on('click', () => {
        onSelectRef.current?.(cp);
      });
    });
  }, [startPoint, checkpoints, orderMode, completedIds, nextSequentialIndex, hasStarted]);

  // 繪製玩家即時位置與 GPS 誤差圈
  useEffect(() => {
    const group = playerGroupRef.current;
    if (!group || !userPos) return;
    group.clearLayers();

    // GPS 誤差圈
    L.circle([userPos.lat, userPos.lng], {
      radius: Math.min(userPos.accuracy, 80),
      color: '#2563eb',
      fillColor: '#60a5fa',
      fillOpacity: 0.18,
      weight: 1.5,
      dashArray: '4 4',
    }).addTo(group);

    // 玩家藍點
    L.circleMarker([userPos.lat, userPos.lng], {
      radius: 8,
      color: '#ffffff',
      fillColor: '#2563eb',
      fillOpacity: 1,
      weight: 3,
    }).addTo(group);

    if (!hasCenteredRef.current && mapRef.current) {
      hasCenteredRef.current = true;
      mapRef.current.setView([userPos.lat, userPos.lng], 18);
    }
  }, [userPos]);

  const handleCenterPlayer = () => {
    if (userPos && mapRef.current) {
      mapRef.current.setView([userPos.lat, userPos.lng], 18);
    }
  };

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="h-[52vh] min-h-[360px] w-full overflow-hidden rounded-2xl border border-slate-300 shadow-sm sm:h-[480px]"
      />
      {userPos && (
        <button
          type="button"
          onClick={handleCenterPlayer}
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow-md backdrop-blur hover:bg-white"
        >
          <Crosshair className="h-4 w-4 text-blue-600" />
          <span>置中我的位置</span>
        </button>
      )}
    </div>
  );
}
