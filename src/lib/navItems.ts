import { LayoutDashboard, MapPin, Package, PackageSearch, Printer, ScanLine, Sparkles } from 'lucide-react';
import type { Terminology } from '@/lib/terminology';

export type TermKey = keyof Terminology;

export interface NavItem {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  termKey?: TermKey;
  proOnly?: boolean;
}

export const navItems: NavItem[] = [
  { path: '/', label: 'Start', icon: LayoutDashboard },
  { path: '/bins', label: 'Kisten', icon: Package, termKey: 'Bins' },
  { path: '/locations', label: 'Standorte', icon: MapPin, termKey: 'Locations' },
  { path: '/checkouts', label: 'Ausgeliehen', icon: PackageSearch },
  { path: '/print', label: 'Drucken', icon: Printer },
  { path: '/reorganize', label: 'Neu ordnen', icon: Sparkles, proOnly: true },
  { path: '/scan', label: 'Scannen', icon: ScanLine },
];
