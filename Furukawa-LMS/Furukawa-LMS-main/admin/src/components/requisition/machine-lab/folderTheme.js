import { Cpu, Folder, Gauge, Thermometer } from 'lucide-react';

const THEMES = {
    'folder-chamber': {
        Icon: Thermometer,
        badge: 'bg-amber-50 text-amber-600 border-amber-200/80',
        example: 'e.g. Salt Spray Chamber',
    },
    'folder-machines': {
        Icon: Cpu,
        badge: 'bg-blue-50 text-blue-600 border-blue-200/80',
        example: 'e.g. Tensile Tester 1',
    },
    'folder-measuring-instrument': {
        Icon: Gauge,
        badge: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
        example: 'e.g. Digital Micrometer 01',
    },
};

const CUSTOM_FOLDER_THEME = {
    Icon: Folder,
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    example: 'e.g. Machine name',
};

export function getFolderTheme(folderId) {
    return THEMES[folderId] || CUSTOM_FOLDER_THEME;
}
