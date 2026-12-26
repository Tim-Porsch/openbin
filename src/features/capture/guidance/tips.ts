import { Eye, Images, Lightbulb, type LucideIcon, ScanSearch } from 'lucide-react';

export interface CameraTip {
	id: "visibility" | "light" | "angles" | "labels";
	icon: LucideIcon;
	headline: string;
}

export const CAMERA_TIPS: CameraTip[] = [
	{ id: "visibility", icon: Eye, headline: "Öffne die Kiste, damit der Inhalt sichtbar ist" },
	{ id: "light", icon: Lightbulb, headline: "Nutze helles, gleichmäßiges Licht" },
	{ id: "angles", icon: Images, headline: "Nimm 2–3 Winkel auf" },
	{ id: "labels", icon: ScanSearch, headline: "Geh nah an Beschriftungen heran" },
];

export const PHOTO_TIPS_SEEN_KEY = "openbin-photo-tips-seen";
