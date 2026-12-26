export interface OnboardingActions {
  step: number;
  totalSteps: number;
  locationId?: string;
  advanceWithLocation: (id: string) => void;
  advanceStep: () => void;
  complete: () => void;
  demoMode?: boolean;
  activeLocationId?: string;
}

const LS_KEY_TOUR_DONE = 'openbin-demo-tour-done';
export const DEMO_TOUR_DONE_EVENT = 'demo-tour-done';

export function markDemoTourDone() {
  if (!localStorage.getItem(LS_KEY_TOUR_DONE)) {
    localStorage.setItem(LS_KEY_TOUR_DONE, String(Date.now()));
    window.dispatchEvent(new Event(DEMO_TOUR_DONE_EVENT));
  }
}

export function getDemoTourDoneAt(): number | null {
  const v = localStorage.getItem(LS_KEY_TOUR_DONE);
  return v ? Number(v) : null;
}

/** Hardcoded Tech Accessories bin data shared by demo steps 1 (AI) and 2 (browse). */
export const DEMO_BIN = {
  name: 'Technikzubehör',
  shortCode: 'TCHACC',
  icon: 'Laptop',
  color: '220:3',
  items: [
    'Sonoff Zigbee 3.0 USB Dongle Plus',
    'Raspberry Pi 4 Model B',
    'Logitech C920 Webcam',
    'Weiße Außen-Überwachungskamera',
    'Nooelec NESDR Nano 3',
    '5-Port-Ethernet-Switch',
    '...und mehr'
  ],
  tags: ['elektronik', 'netzwerk', 'iot'],
  areaName: 'Büro',
} as const;
