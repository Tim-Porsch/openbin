import { useMemo } from 'react';
import { useLocationList } from '@/features/locations/useLocations';
import { useAuth } from '@/lib/auth';

export interface Terminology {
  bin: string;
  bins: string;
  Bin: string;
  Bins: string;
  location: string;
  locations: string;
  Location: string;
  Locations: string;
  area: string;
  areas: string;
  Area: string;
  Areas: string;
}

export const DEFAULT_TERMINOLOGY: Terminology = {
  bin: 'Kiste',
  bins: 'Kisten',
  Bin: 'Kiste',
  Bins: 'Kisten',
  location: 'Standort',
  locations: 'Standorte',
  Location: 'Standort',
  Locations: 'Standorte',
  area: 'Bereich',
  areas: 'Bereiche',
  Area: 'Bereich',
  Areas: 'Bereiche',
};

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Parse pipe-delimited "singular|plural" term, falling back to defaults */
function parseTerm(raw: string, defaultSingular: string, defaultPlural: string): { singular: string; plural: string } {
  if (!raw) return { singular: defaultSingular, plural: defaultPlural };
  const parts = raw.split('|');
  const singular = parts[0]?.trim() || defaultSingular;
  const plural = parts[1]?.trim() || defaultPlural;
  return { singular, plural };
}

export function useTerminology(): Terminology {
  const { activeLocationId } = useAuth();
  const { locations } = useLocationList();

  return useMemo(() => {
    const loc = locations.find((l) => l.id === activeLocationId);
    if (!loc) return DEFAULT_TERMINOLOGY;

    const defaults = DEFAULT_TERMINOLOGY;
    const bin = parseTerm(loc.term_bin, defaults.bin, defaults.bins);
    const location = parseTerm(loc.term_location, defaults.location, defaults.locations);
    const area = parseTerm(loc.term_area, defaults.area, defaults.areas);

    return {
      bin: bin.singular,
      bins: bin.plural,
      Bin: capitalize(bin.singular),
      Bins: capitalize(bin.plural),
      location: location.singular,
      locations: location.plural,
      Location: capitalize(location.singular),
      Locations: capitalize(location.plural),
      area: area.singular,
      areas: area.plural,
      Area: capitalize(area.singular),
      Areas: capitalize(area.plural),
    };
  }, [activeLocationId, locations]);
}
