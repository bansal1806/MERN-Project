import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Circle, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { rupees } from '../utils/format';

export default function ResultsMap({ center, radiusKm, items }) {
  const pins = items.filter((i) => i.location?.coordinates?.length === 2);
  return (
    <div className="results-map">
      <MapContainer center={[center.lat, center.lng]} zoom={11} scrollWheelZoom={false} style={{ height: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Circle
          center={[center.lat, center.lng]}
          radius={radiusKm * 1000}
          pathOptions={{ color: 'var(--color-marigold-600)', weight: 1, fillOpacity: 0.05 }}
        />
        <CircleMarker
          center={[center.lat, center.lng]}
          radius={7}
          pathOptions={{ color: 'var(--color-maroon-900)', fillColor: 'var(--color-maroon-900)', fillOpacity: 1 }}
        >
          <Popup>Your event location</Popup>
        </CircleMarker>
        {pins.map((item) => (
          <CircleMarker
            key={item.id}
            center={[item.location.coordinates[1], item.location.coordinates[0]]}
            radius={9}
            pathOptions={{
              color: 'var(--color-marigold-700)',
              fillColor: 'var(--color-marigold-500)',
              fillOpacity: 0.9,
            }}
          >
            <Popup>
              <strong>{item.title}</strong>
              <br />
              {item.type === 'service' ? `From ${rupees(item.priceFrom)}` : `${rupees(item.pricePerDay)} / day`}
              {item.distanceKm != null && ` • ${item.distanceKm} km`}
              <br />
              <Link to={`/listings/${item.id}`}>View listing</Link>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      {pins.length < items.length && (
        <small className="muted">{items.length - pins.length} results have no map location.</small>
      )}
    </div>
  );
}
