export type Point = { lat: number; lon: number };
export type MapView = Point & { zoom: number };
const places: Record<string, [number, number]> = {
  bengaluru: [12.9716, 77.5946],
  bangalore: [12.9716, 77.5946],
  mumbai: [19.076, 72.8777],
  pune: [18.5204, 73.8567],
  delhi: [28.6139, 77.209],
  "new delhi": [28.6139, 77.209],
  hyderabad: [17.385, 78.4867],
  chennai: [13.0827, 80.2707],
  kolkata: [22.5726, 88.3639],
  kochi: [9.9312, 76.2673],
  mysuru: [12.2958, 76.6394],
  mangalore: [12.9141, 74.856],
  mangaluru: [12.9141, 74.856],
  ahmedabad: [23.0225, 72.5714],
  gurugram: [28.4595, 77.0266],
  noida: [28.5355, 77.391],
  jaipur: [26.9124, 75.7873],
};
export function startMap(pin: string, city: string): MapView {
  const [lat, lon] = pin.split(",").map(Number);
  if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon, zoom: 17 };
  const center = places[city.trim().toLowerCase()];
  return Array.isArray(center)
    ? { lat: center[0], lon: center[1], zoom: 12 }
    : { lat: 21, lon: 78, zoom: 4 };
}
export function pinText(p: Point) {
  return p.lat.toFixed(6) + "," + p.lon.toFixed(6);
}
export function zoomMap(p: MapView, delta: number) {
  return { ...p, zoom: Math.min(19, Math.max(2, p.zoom + delta)) };
}
const rad = Math.PI / 180;
function world(p: MapView) {
  const size = 256 * 2 ** p.zoom;
  return {
    size,
    x: ((p.lon + 180) * size) / 360,
    y: ((1 - Math.asinh(Math.tan(p.lat * rad)) / Math.PI) * size) / 2,
  };
}
export function moveMap(p: MapView, dx: number, dy: number): MapView {
  const { x, y, size } = world(p);
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + dy)) / size))) / rad;
  return {
    lat: Math.max(-85, Math.min(85, lat)),
    lon: (((((x + dx) / size) % 1) + 1) % 1) * 360 - 180,
    zoom: p.zoom,
  };
}
export function visibleTiles(p: MapView, width: number, height: number) {
  const { x, y } = world(p),
    left = x - width / 2,
    top = y - height / 2,
    tiles = [];
  const n = 2 ** p.zoom;
  for (let col = Math.floor(left / 256); col * 256 < left + width; col++) {
    for (let row = Math.max(0, Math.floor(top / 256)); row < n && row * 256 < top + height; row++) {
      const src =
        "https://tile.openstreetmap.org/" +
        p.zoom +
        "/" +
        (((col % n) + n) % n) +
        "/" +
        row +
        ".png";
      tiles.push({
        src,
        left: Math.round(col * 256 - left),
        top: Math.round(row * 256 - top),
        key: src + ":" + col,
      });
    }
  }
  return tiles;
}
