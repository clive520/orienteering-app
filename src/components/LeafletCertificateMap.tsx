import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type {
  CheckedPointRecord,
  Checkpoint,
  RoutePoint,
  StartPoint,
} from '../types';

interface Props {
  startPoint: StartPoint;
  checkpoints: Checkpoint[];
  checkedPoints: CheckedPointRecord[];
  routePoints?: RoutePoint[];
}

function makeBadge(label: string, bg: string) {
  return L.divIcon({
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="
      width:28px;height:28px;border-radius:9999px;
      background:${bg};color:#fff;font-weight:700;font-size:11px;
      display:flex;align-items:center;justify-content:center;
      border:2px solid #ffffff;
      box-shadow:0 2px 5px rgba(0,0,0,0.35);
    ">${label}</div>`,
  });
}

export function LeafletCertificateMap({
  startPoint,
  checkpoints,
  checkedPoints,
  routePoints,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      scrollWheelZoom: false,
    }).setView([startPoint.lat, startPoint.lng], 16);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    const allCoords: L.LatLngExpression[] = [[startPoint.lat, startPoint.lng]];

    // 起點標記
    L.marker([startPoint.lat, startPoint.lng], {
      icon: makeBadge('S', '#0284c7'),
    }).addTo(map);

    // 依實際打卡順序繪製路線軌跡
    const cpById = new Map(checkpoints.map((c) => [c.id, c]));
    const routeCoords: L.LatLngExpression[] = [[startPoint.lat, startPoint.lng]];

    checkedPoints.forEach((rec, idx) => {
      const cp = cpById.get(rec.checkpointId);
      const lat = cp ? cp.lat : rec.lat;
      const lng = cp ? cp.lng : rec.lng;
      routeCoords.push([lat, lng]);
      allCoords.push([lat, lng]);

      L.marker([lat, lng], {
        icon: makeBadge(`${idx + 1}`, '#059669'),
      }).addTo(map);
    });

    // 若有每 60 秒記錄的精準 GPS 軌跡點，優先繪製實際移動軌跡（藍色實線＋小圓點）
    if (routePoints && routePoints.length >= 2) {
      const gpsLatLngs: L.LatLngExpression[] = routePoints.map((p) => [
        p.lat,
        p.lng,
      ]);
      gpsLatLngs.forEach((pt) => allCoords.push(pt));
      L.polyline(gpsLatLngs, {
        color: '#2563eb',
        weight: 4,
        opacity: 0.85,
      }).addTo(map);
      routePoints.forEach((p) => {
        L.circleMarker([p.lat, p.lng], {
          radius: 3.5,
          color: '#ffffff',
          fillColor: '#2563eb',
          fillOpacity: 1,
          weight: 1.5,
        }).addTo(map);
      });
      // 打卡點之間改用淡虛線輔助標示順序
      if (routeCoords.length > 1) {
        L.polyline(routeCoords, {
          color: '#059669',
          weight: 2,
          dashArray: '5 5',
          opacity: 0.65,
        }).addTo(map);
      }
    } else if (routeCoords.length > 1) {
      L.polyline(routeCoords, {
        color: '#059669',
        weight: 4,
        opacity: 0.9,
      }).addTo(map);
    }

    if (allCoords.length > 1) {
      map.fitBounds(L.latLngBounds(allCoords), { padding: [36, 36] });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [startPoint, checkpoints, checkedPoints, routePoints]);

  return (
    <div
      ref={containerRef}
      className="h-64 w-full overflow-hidden rounded-2xl border border-slate-200 sm:h-80"
    />
  );
}
