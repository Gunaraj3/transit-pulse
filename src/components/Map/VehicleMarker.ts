import type { Vehicle } from '../../types/transit';

export interface VehicleMarkerView {
  element: HTMLDivElement;
  update: (vehicle: Vehicle, selected: boolean) => void;
}

const BUS_GLYPH = (color: string): string => `
  <rect x="12.5" y="12.5" width="11" height="9" rx="2" fill="white"/>
  <rect x="14" y="14" width="8" height="3" rx="0.5" fill="${color}"/>
  <circle cx="15" cy="23.2" r="1.1" fill="white"/>
  <circle cx="21" cy="23.2" r="1.1" fill="white"/>`;

const TRAIN_GLYPH = (color: string): string => `
  <rect x="13" y="11.5" width="10" height="11" rx="3" fill="white"/>
  <rect x="14.5" y="13.5" width="7" height="3.5" rx="1" fill="${color}"/>
  <circle cx="15.5" cy="20" r="1" fill="${color}"/>
  <circle cx="20.5" cy="20" r="1" fill="${color}"/>`;

/**
 * Builds the DOM for one vehicle marker: a route-coloured disc with a bus/train glyph, a heading
 * wedge that rotates with the vehicle, and a status ring (pulsing red when delayed).
 */
export function createVehicleMarkerView(
  vehicle: Vehicle,
  color: string,
  onSelect: (id: string) => void,
): VehicleMarkerView {
  const element = document.createElement('div');
  element.className = 'vehicle-marker';
  element.setAttribute('role', 'button');
  element.setAttribute('aria-label', vehicle.label);
  element.title = vehicle.label;

  const glyph = vehicle.type === 'train' ? TRAIN_GLYPH(color) : BUS_GLYPH(color);
  element.innerHTML = `
    <div class="vm-body">
      <svg viewBox="0 0 36 36" width="36" height="36" xmlns="http://www.w3.org/2000/svg">
        <g class="vm-heading"><path d="M18 1 L24.5 9.5 H11.5 Z" fill="${color}" stroke="white" stroke-width="1.2" stroke-linejoin="round"/></g>
        <circle class="vm-ring" cx="18" cy="18" r="13.5"/>
        <circle cx="18" cy="18" r="11" fill="${color}" stroke="white" stroke-width="2.5"/>
        ${glyph}
      </svg>
    </div>`;

  const heading = element.querySelector('.vm-heading');

  element.addEventListener('click', (event) => {
    event.stopPropagation();
    onSelect(vehicle.id);
  });

  const update = (v: Vehicle, selected: boolean): void => {
    heading?.setAttribute('transform', `rotate(${v.headingDeg.toFixed(1)} 18 18)`);
    element.classList.toggle('is-selected', selected);
    element.classList.toggle('is-delayed', v.status === 'delayed');
    element.classList.toggle('is-depot', v.status === 'depot');
    element.style.zIndex = selected ? '10' : v.status === 'depot' ? '0' : '1';
  };

  update(vehicle, false);
  return { element, update };
}
