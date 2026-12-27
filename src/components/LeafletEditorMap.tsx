import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Search } from 'lucide-react';
import type { Checkpoint, OrderMode, StartPoint } from '../types';

interface Props {
  startPoint: StartPoint;
  hasStartPoint: boolean;
  checkpoints: Checkpoint[];
  orderMode: OrderMode;
  placementMode: 'start' | 'checkpoint';
  selectedCheckpointId: string | null;
  onMoveStartPoint: (lat: number, lng: number) => void;
  onAddCheckpoint: (lat: number, lng: number) => void;
  onMoveCheckpoint: (id: string, lat: number, lng: number) => void;
  onSelectCheckpoint: (id: string) => void;
}

function makeBadgeIcon(label: string, bg: string, selected = false) {
  return L.divIcon({
    className: '',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="
      width:32px;height:32px;border-radius:9999px;
      background:${bg};color:#fff;font-weight:700;font-size:12px;
      display:flex;align-items:center;justify-content:center;
      border:${selected ? '3px solid #facc15' : '2px solid #fff'};
      box-shadow:0 2px 6px rgba(0,0,0,0.35);
    ">${label}</div>`,
  });
}

export function LeafletEditorMap({
  startPoint,
  hasStartPoint,
  checkpoints,
  orderMode,
  placementMode,
  selectedCheckpointId,
  onMoveStartPoint,
  onAddCheckpoint,
  onMoveCheckpoint,
  onSelectCheckpoint,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);

  // 最新 callbacks 存在 ref 中避免重複初始化地圖
  const callbacksRef = useRef({
    placementMode,
    onMoveStartPoint,
    onAddCheckpoint,
    onMoveCheckpoint,
    onSelectCheckpoint,
  });
  callbacksRef.current = {
    placementMode,
    onMoveStartPoint,
    onAddCheckpoint,
    onMoveCheckpoint,
    onSelectCheckpoint,
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(
      [startPoint.lat, startPoint.lng],
      16
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      if (callbacksRef.current.placementMode === 'start') {
        callbacksRef.current.onMoveStartPoint(lat, lng);
      } else {
        callbacksRef.current.onAddCheckpoint(lat, lng);
      }
    });

    if (!hasStartPoint && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          mapRef.current?.setView(
            [pos.coords.latitude, pos.coords.longitude],
            17
          );
        },
        () => {}
      );
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // 每次點位或設定更新時重繪圖層
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 起點圈 + 可拖曳標記（已設定起點後才顯示）
    if (hasStartPoint) {
      L.circle([startPoint.lat, startPoint.lng], {
        radius: startPoint.radiusMeters,
        color: '#0284c7',
        fillColor: '#38bdf8',
        fillOpacity: 0.2,
        weight: 2,
      }).addTo(group);

      const startMarker = L.marker([startPoint.lat, startPoint.lng], {
        draggable: true,
        icon: makeBadgeIcon('S', '#0284c7'),
      }).addTo(group);
      startMarker.on('dragend', () => {
        const pos = startMarker.getLatLng();
        callbacksRef.current.onMoveStartPoint(pos.lat, pos.lng);
      });
    }

    // 依序順點模式繪製連線
    if (orderMode === 'sequential' && checkpoints.length > 0) {
      const latlngs: L.LatLngExpression[] = [
        ...(hasStartPoint
          ? ([[startPoint.lat, startPoint.lng]] as L.LatLngExpression[])
          : []),
        ...checkpoints.map((cp) => [cp.lat, cp.lng] as L.LatLngExpression),
      ];
      L.polyline(latlngs, {
        color: '#059669',
        weight: 2.5,
        dashArray: '6 6',
      }).addTo(group);
    }

    // 打卡點圈 + 可拖曳標記
    checkpoints.forEach((cp, idx) => {
      const isSelected = cp.id === selectedCheckpointId;
      L.circle([cp.lat, cp.lng], {
        radius: cp.radiusMeters,
        color: isSelected ? '#ea580c' : '#059669',
        fillColor: isSelected ? '#fb923c' : '#34d399',
        fillOpacity: 0.22,
        weight: 2,
      }).addTo(group);

      const marker = L.marker([cp.lat, cp.lng], {
        draggable: true,
        icon: makeBadgeIcon(`${idx + 1}`, isSelected ? '#ea580c' : '#059669', isSelected),
      }).addTo(group);

      marker.on('click', () => {
        callbacksRef.current.onSelectCheckpoint(cp.id);
      });
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        callbacksRef.current.onMoveCheckpoint(cp.id, pos.lat, pos.lng);
      });
    });
  }, [startPoint, hasStartPoint, checkpoints, orderMode, selectedCheckpointId]);

  const handleSearchPlace = async () => {
    if (!searchQuery.trim() || !mapRef.current) return;
    setSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        searchQuery.trim()
      )}&limit=1`;
      const res = await fetch(url);
      const data = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        mapRef.current.setView([lat, lng], 16);
      } else {
        alert('找不到該地點，請嘗試更明確的關鍵字');
      }
    } catch {
      alert('地點搜尋失敗');
    } finally {
      setSearching(false);
    }
  };

  const handleCenterMyGps = () => {
    if (!navigator.geolocation || !mapRef.current) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapRef.current?.setView([pos.coords.latitude, pos.coords.longitude], 17);
      },
      () => alert('無法取得目前 GPS 位置')
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <div className="flex flex-1 gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSearchPlace();
                }
              }}
              placeholder="搜尋公園、學校或地標（移動地圖視野）..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={searching}
            onClick={handleSearchPlace}
            className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {searching ? '搜尋中' : '前往'}
          </button>
        </div>

        <button
          type="button"
          onClick={handleCenterMyGps}
          className="flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Crosshair className="h-4 w-4 text-emerald-600" />
          <span>移至我的位置</span>
        </button>
      </div>

      <div
        ref={containerRef}
        className="h-80 w-full overflow-hidden rounded-2xl border border-slate-300 shadow-inner sm:h-96"
      />
    </div>
  );
}
