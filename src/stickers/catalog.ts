import type { StickerCategory, StickerDef } from '../types/editor';

export const STICKER_CATEGORIES: { id: StickerCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'Усі' },
  { id: 'dino', label: 'DinoPack' },
  { id: 'org', label: 'Організація' },
  { id: 'decor', label: 'Декор' },
  { id: 'labels', label: 'Ярлики' },
  { id: 'dividers', label: 'Роздільники' },
];

export const STICKER_CATALOG: StickerDef[] = [
  {
    id: 'dino-trex',
    name: 'T-Rex',
    category: 'dino',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#000" d="M26 76h10v-8h14v8h10V56l12-8V24H48v10h12v6H42v12H26z"/></svg>',
  },
];

export function getStickerById(id: string): StickerDef | undefined {
  return STICKER_CATALOG.find((s) => s.id === id);
}

export function stickerToDataUrl(sticker: StickerDef, invert = false): string {
  const svg = invert
    ? sticker.svg.replace(/#000000|#000/gi, '#TEMP').replace(/#FFFFFF|#FFF/gi, '#000').replace(/#TEMP/g, '#FFF')
    : sticker.svg;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
