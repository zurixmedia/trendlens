"use client";

/**
 * GlobalMap.tsx
 * Interactive Leaflet world map with OpenStreetMap tiles.
 * Shows Lagos, Kano reference markers and the selected location.
 * Allows clicking anywhere to pick coordinates for NASA POWER analysis.
 */

import { useEffect, useMemo } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMapEvents,
  useMap,
} from "react-leaflet";
import L from "leaflet";

export interface MapLocation {
  name: string;
  latitude: number;
  longitude: number;
}

interface GlobalMapProps {
  selectedLocation: MapLocation | null;
  onSelectCoordinates: (lat: number, lng: number) => void;
}

const LAGOS_COORDS: [number, number] = [6.5244, 3.3792];
const KANO_COORDS: [number, number] = [12.0022, 8.592];

function createPinIcon(color: string, label: string, isSelected = false) {
  const size = isSelected ? 18 : 14;
  const pulse = isSelected
    ? `<div style="position: absolute; width: ${size * 2}px; height: ${size * 2}px; border-radius: 50%; background-color: ${color}; opacity: 0.3; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite; top: -${size / 2}px; left: -${size / 2}px;"></div>`
    : "";

  return L.divIcon({
    className: "custom-map-pin",
    html: `
      <div style="position: relative; display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%); cursor: pointer;">
        <div style="position: relative;">
          ${pulse}
          <div style="width: ${size}px; height: ${size}px; border-radius: 50%; background-color: ${color}; border: 2px solid #ffffff; box-shadow: 0 0 10px ${color};"></div>
        </div>
        <div style="width: 2px; height: 10px; background-color: ${color};"></div>
        <span style="background: rgba(10, 15, 29, 0.9); color: #f1f5f9; font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.25); white-space: nowrap; margin-top: 2px; box-shadow: 0 2px 6px rgba(0,0,0,0.5);">
          ${label}
        </span>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function MapClickHandler({ onSelect }: { onSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      const lat = parseFloat(e.latlng.lat.toFixed(4));
      // Normalize longitude between -180 and 180
      let lng = e.latlng.lng;
      lng = ((((lng + 180) % 360) + 360) % 360) - 180;
      lng = parseFloat(lng.toFixed(4));
      onSelect(lat, lng);
    },
  });
  return null;
}

function MapController({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.setView(target, Math.max(map.getZoom(), 4), { animate: true });
    }
  }, [target, map]);
  return null;
}

export default function GlobalMap({
  selectedLocation,
  onSelectCoordinates,
}: GlobalMapProps) {
  const lagosIcon = useMemo(() => createPinIcon("#38bdf8", "Lagos (Ref)"), []);
  const kanoIcon = useMemo(() => createPinIcon("#34d399", "Kano (Ref)"), []);
  const selectedIcon = useMemo(
    () =>
      createPinIcon(
        "#f59e0b",
        selectedLocation?.name || "Selected Target",
        true,
      ),
    [selectedLocation?.name],
  );

  const targetCoords: [number, number] | null = selectedLocation
    ? [selectedLocation.latitude, selectedLocation.longitude]
    : null;

  return (
    <div className="relative w-full h-[380px] sm:h-[440px] rounded-lg overflow-hidden border border-slate-700 bg-slate-950">
      <MapContainer
        center={[15, 10]}
        zoom={3}
        minZoom={2}
        maxZoom={12}
        scrollWheelZoom={true}
        style={{ height: "100%", width: "100%", background: "#0a1322" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapClickHandler onSelect={onSelectCoordinates} />
        <MapController target={targetCoords} />

        {/* Reference markers */}
        <Marker position={LAGOS_COORDS} icon={lagosIcon}>
          <Popup className="scientific-popup">
            <div className="text-xs font-mono text-slate-800 p-1">
              <strong>Lagos, Nigeria</strong> (Reference Region)
              <br />
              Lat: 6.5244°N, Lng: 3.3792°E
            </div>
          </Popup>
        </Marker>

        <Marker position={KANO_COORDS} icon={kanoIcon}>
          <Popup className="scientific-popup">
            <div className="text-xs font-mono text-slate-800 p-1">
              <strong>Kano, Nigeria</strong> (Reference Region)
              <br />
              Lat: 12.0022°N, Lng: 8.5920°E
            </div>
          </Popup>
        </Marker>

        {/* Selected Location marker */}
        {selectedLocation && (
          <Marker
            position={[selectedLocation.latitude, selectedLocation.longitude]}
            icon={selectedIcon}
          >
            <Popup className="scientific-popup">
              <div className="text-xs font-mono text-slate-800 p-1">
                <strong>{selectedLocation.name}</strong>
                <br />
                Lat: {selectedLocation.latitude.toFixed(4)}°, Lng:{" "}
                {selectedLocation.longitude.toFixed(4)}°
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Map overlay hint */}
      <div className="absolute bottom-2 left-2 z-[400] bg-slate-900/90 backdrop-blur border border-slate-700 text-[11px] text-slate-300 px-3 py-1.5 rounded shadow">
        💡 Click anywhere on the map to set investigation coordinates
      </div>
    </div>
  );
}

