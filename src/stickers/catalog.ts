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
  // ===================== DINO (8) =====================
  {
    id: 'dino-trex',
    name: 'T-Rex',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M52 14h26c6 0 10 4 10 10v10c0 4-3 7-7 7h-8l-3 5h5v5h-8l-5 10v24c0 3-2 5-5 5H47v-6h6v-9H42v15H32V74H20c-6 0-11-4-12-10 7 2 13 0 18-5l12-12V32c0-10 6-18 14-18z" fill="#000"/>
      <circle cx="67" cy="24" r="3.5" fill="#FFF"/>
      <path d="M71 35l4-3 4 3 4-3 3 2v4H71z" fill="#FFF"/>
      <path d="M54 49h10v6H54z" fill="#FFF"/>
      <path d="M38 45c2-4 7-4 9 0M36 53c3-3 7-3 10 0" stroke="#FFF" stroke-width="3" stroke-linecap="round" fill="none"/>
      <path d="M21 68c4 0 8-2 11-6" stroke="#FFF" stroke-width="3" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'dino-triceratops',
    name: 'Трицератопс',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M12 68V52c0-11 9-20 20-20h15l5-16c4 0 9 3 12 8l16-6c2 4 0 10-5 13l12 4c0 5-4 9-10 9l8 12c0 6-5 10-12 10h-2v18h-10v-12h-18v12h-10v-14h-12c-5 0-9-3-9-8z" fill="#000"/>
      <circle cx="63" cy="40" r="3.5" fill="#FFF"/>
      <path d="M52 24c4 4 6 10 6 16M61 28l-2 5" stroke="#FFF" stroke-width="3" stroke-linecap="round" fill="none"/>
      <path d="M72 47h10" stroke="#FFF" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M20 53c4-5 11-5 15 0" stroke="#FFF" stroke-width="3" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'dino-egg',
    name: 'Яйце дино',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 10C30 10 18 35 18 59c0 18 14 31 32 31s32-13 32-31C82 35 70 10 50 10z" fill="#FFF" stroke="#000" stroke-width="6"/>
      <path d="M20 54l12-8 10 10 11-11 11 10 15-9" fill="none" stroke="#000" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="38" cy="34" r="5" fill="#000"/>
      <circle cx="61" cy="28" r="3.5" fill="#000"/>
      <circle cx="65" cy="70" r="6" fill="#000"/>
      <circle cx="36" cy="73" r="4" fill="#000"/>
      <circle cx="51" cy="65" r="3" fill="#000"/>
    </svg>`,
  },
  {
    id: 'dino-footprint',
    name: 'Слід лапи',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 47c-16 0-27 10-27 23 0 11 10 20 27 20s27-9 27-20c0-13-11-23-27-23z" fill="#000"/>
      <ellipse cx="26" cy="34" rx="8" ry="15" transform="rotate(-24 26 34)" fill="#000"/>
      <ellipse cx="50" cy="24" rx="9" ry="17" fill="#000"/>
      <ellipse cx="74" cy="34" rx="8" ry="15" transform="rotate(24 74 34)" fill="#000"/>
      <path d="M36 66c6 4 22 4 28 0" stroke="#FFF" stroke-width="4" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'dino-roar',
    name: '«РОАР!»',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 8l9 14 16-7-2 17 18 4-12 13 11 14-17 4 3 17-16-6-10 14-9-14-16 6 2-17-18-5 12-13-11-13 17-4-2-17 16 7z" fill="#000"/>
      <path d="M50 17l7 10 11-5-1 12 12 3-8 9 7 10-12 3 2 11-11-4-7 10-7-10-11 4 2-11-12-3 7-10-8-9 12-3-1-12 11 5z" fill="#FFF"/>
      <text x="50" y="57" text-anchor="middle" font-family="Arial Black, Impact, sans-serif" font-weight="900" font-size="21" fill="#000" letter-spacing="-0.5">РОАР!</text>
    </svg>`,
  },
  {
    id: 'dino-sleepy',
    name: 'Сонний дино',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M12 69c0-15 11-26 26-26h20c4-11 13-17 22-14 6 2 10 7 10 14v12c0 12-9 22-21 22H26c-8 0-14-3-14-8z" fill="#000"/>
      <path d="M26 42l5-8 5 8M38 42l5-8 5 8M50 42l5-8 5 8" fill="#000"/>
      <path d="M68 42c3 3 8 3 11 0" stroke="#FFF" stroke-width="3.5" stroke-linecap="round" fill="none"/>
      <circle cx="80" cy="51" r="2.5" fill="#FFF"/>
      <path d="M26 68c8 4 24 4 36 0" stroke="#FFF" stroke-width="3" stroke-linecap="round" fill="none"/>
      <text x="20" y="29" font-family="Arial Black, sans-serif" font-weight="900" font-size="14" fill="#000">Z</text>
      <text x="32" y="21" font-family="Arial Black, sans-serif" font-weight="900" font-size="17" fill="#000">z</text>
      <text x="45" y="15" font-family="Arial Black, sans-serif" font-weight="900" font-size="11" fill="#000">z</text>
    </svg>`,
  },
  {
    id: 'dino-coffee',
    name: 'Дино з кавою',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M22 86V42c0-16 11-26 25-26 11 0 20 7 22 18h-22v10h19v12c0 15-8 26-20 30H22z" fill="#000"/>
      <circle cx="49" cy="26" r="3.5" fill="#FFF"/>
      <path d="M14 40l8-5v10M14 54l8-5v10M14 68l8-5v10" fill="#000"/>
      <rect x="64" y="47" width="21" height="24" rx="4" fill="#FFF" stroke="#000" stroke-width="4.5"/>
      <path d="M85 52h4c4 0 6 3 6 7s-2 7-6 7h-4" fill="none" stroke="#000" stroke-width="4"/>
      <path d="M56 59h9" stroke="#000" stroke-width="6" stroke-linecap="round"/>
      <path d="M71 40c-2-4 2-6 0-10M79 40c-2-4 2-6 0-10" stroke="#000" stroke-width="3" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'dino-star',
    name: 'Зоряний дино',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 8l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z" fill="#000"/>
      <path d="M20 88V58c0-12 10-22 22-22h18c9 0 16 6 16 14 0 7-5 12-12 13v25H53V76H41v12H20z" fill="#000"/>
      <circle cx="62" cy="48" r="3.5" fill="#FFF"/>
      <circle cx="34" cy="56" r="4" fill="#FFF"/>
      <circle cx="46" cy="63" r="3" fill="#FFF"/>
      <path d="M18 32l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#000"/>
      <path d="M84 22l2.5 5 5 2.5-5 2.5-2.5 5-2.5-5-5-2.5 5-2.5z" fill="#000"/>
    </svg>`,
  },

  // ===================== ORG (8) =====================
  {
    id: 'org-checkbox',
    name: 'Чекбокс',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect x="14" y="16" width="70" height="70" rx="14" fill="#FFF" stroke="#000" stroke-width="7"/>
      <path d="M28 52l16 16 36-38" fill="none" stroke="#000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'org-urgent',
    name: 'Терміново!',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 10L90 82H10z" fill="#000" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
      <path d="M45 34h10l-2 27h-6z" fill="#FFF"/>
      <circle cx="50" cy="71" r="5.5" fill="#FFF"/>
    </svg>`,
  },
  {
    id: 'org-pin',
    name: 'Кнопка-пін',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <g transform="rotate(32 50 50)">
        <rect x="31" y="14" width="38" height="14" rx="7" fill="#000"/>
        <path d="M37 28h26l-3 22 14 14H26l14-14z" fill="#000"/>
        <path d="M46 64h8v24l-4 7-4-7z" fill="#000"/>
        <path d="M41 36h18" stroke="#FFF" stroke-width="3" stroke-linecap="round"/>
      </g>
    </svg>`,
  },
  {
    id: 'org-calendar',
    name: 'Календар',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect x="14" y="22" width="72" height="64" rx="10" fill="#FFF" stroke="#000" stroke-width="6"/>
      <path d="M14 40h72V32c0-6-4-10-10-10H24c-6 0-10 4-10 10z" fill="#000"/>
      <rect x="28" y="11" width="9" height="19" rx="4.5" fill="#000" stroke="#FFF" stroke-width="2.5"/>
      <rect x="63" y="11" width="9" height="19" rx="4.5" fill="#000" stroke="#FFF" stroke-width="2.5"/>
      <rect x="27" y="51" width="12" height="11" rx="2" fill="#000"/>
      <rect x="44" y="51" width="12" height="11" rx="2" fill="#000"/>
      <rect x="61" y="51" width="12" height="11" rx="2" fill="#000"/>
      <rect x="27" y="67" width="12" height="11" rx="2" fill="#000"/>
      <rect x="44" y="67" width="12" height="11" rx="2" fill="#000"/>
    </svg>`,
  },
  {
    id: 'org-clock',
    name: 'Годинник',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="38" fill="#FFF" stroke="#000" stroke-width="7"/>
      <path d="M50 20v6M50 74v6M20 50h6M74 50h6" stroke="#000" stroke-width="5" stroke-linecap="round"/>
      <path d="M50 50V30M50 50l16 10" stroke="#000" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="50" cy="50" r="5" fill="#000"/>
    </svg>`,
  },
  {
    id: 'org-scissors',
    name: 'Ножиці',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="24" cy="30" r="13" fill="#FFF" stroke="#000" stroke-width="6"/>
      <circle cx="24" cy="70" r="13" fill="#FFF" stroke="#000" stroke-width="6"/>
      <path d="M35 36L88 68" stroke="#000" stroke-width="7" stroke-linecap="round"/>
      <path d="M35 64L88 32" stroke="#000" stroke-width="7" stroke-linecap="round"/>
      <circle cx="50" cy="50" r="4" fill="#FFF" stroke="#000" stroke-width="3"/>
      <path d="M6 50h10M84 50h10" stroke="#000" stroke-width="4" stroke-dasharray="4 4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'org-arrow',
    name: 'Стрілка',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M12 40h44V22l34 28-34 28V60H12z" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'org-bulb',
    name: 'Лампочка',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 16c-15 0-26 11-26 25 0 9 5 17 12 22 2 2 4 6 4 10h20c0-4 2-8 4-10 7-5 12-13 12-22 0-14-11-25-26-25z" fill="#FFF" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
      <rect x="38" y="75" width="24" height="7" rx="3.5" fill="#000"/>
      <rect x="42" y="84" width="16" height="6" rx="3" fill="#000"/>
      <path d="M44 48c0-6 12-6 12 0l-6 14z" fill="none" stroke="#000" stroke-width="4" stroke-linejoin="round"/>
      <path d="M50 4v7M16 18l5 5M84 18l-5 5M6 44h8M86 44h8" stroke="#000" stroke-width="5" stroke-linecap="round"/>
    </svg>`,
  },

  // ===================== DECOR (10) =====================
  {
    id: 'decor-sparkles',
    name: 'Іскри',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M44 10c2 22 8 28 30 30-22 2-28 8-30 30-2-22-8-28-30-30 22-2 28-8 30-30z" fill="#000"/>
      <path d="M76 58c1 10 4 13 14 14-10 1-13 4-14 14-1-10-4-13-14-14 10-1 13-4 14-14z" fill="#000"/>
      <path d="M22 66c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10 7-1 9-3 10-10z" fill="#000"/>
    </svg>`,
  },
  {
    id: 'decor-heart',
    name: 'Серце',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 86S14 62 14 34c0-13 10-22 22-22 7 0 12 4 14 9 2-5 7-9 14-9 12 0 22 9 22 22 0 28-36 52-36 52z" fill="#000"/>
      <path d="M27 33c0-7 5-11 10-11" stroke="#FFF" stroke-width="5" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'decor-paw',
    name: 'Котяча лапка',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 48c-12 0-24 12-24 24 0 10 8 15 16 15 3 0 6-2 8-2s5 2 8 2c8 0 16-5 16-15 0-12-12-24-24-24z" fill="#000"/>
      <ellipse cx="21" cy="41" rx="9" ry="12" transform="rotate(-28 21 41)" fill="#000"/>
      <ellipse cx="38" cy="24" rx="9" ry="12" transform="rotate(-10 38 24)" fill="#000"/>
      <ellipse cx="62" cy="24" rx="9" ry="12" transform="rotate(10 62 24)" fill="#000"/>
      <ellipse cx="79" cy="41" rx="9" ry="12" transform="rotate(28 79 41)" fill="#000"/>
    </svg>`,
  },
  {
    id: 'decor-coffee',
    name: 'Горнятко кави',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M20 40h48v24c0 13-10 22-24 22S20 77 20 64z" fill="#000"/>
      <path d="M68 46h8c8 0 12 5 12 11s-4 11-12 11h-8" fill="none" stroke="#000" stroke-width="6.5"/>
      <path d="M12 86h64" stroke="#000" stroke-width="7" stroke-linecap="round"/>
      <path d="M32 30c-3-6 4-9 1-15M46 30c-3-6 4-9 1-15M60 30c-3-6 4-9 1-15" stroke="#000" stroke-width="5" stroke-linecap="round" fill="none"/>
      <path d="M30 56c6-5 12 5 18 0" stroke="#FFF" stroke-width="3.5" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'decor-bolt',
    name: 'Блискавка',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M58 8L20 55h28L40 92l40-48H52z" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'decor-crown',
    name: 'Корона',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M12 72L18 28l20 18L50 18l12 28 20-18 6 44z" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/>
      <rect x="14" y="75" width="72" height="10" rx="4" fill="#000"/>
      <circle cx="50" cy="56" r="5" fill="#FFF"/>
      <circle cx="31" cy="60" r="3.5" fill="#FFF"/>
      <circle cx="69" cy="60" r="3.5" fill="#FFF"/>
    </svg>`,
  },
  {
    id: 'decor-fire',
    name: 'Вогник',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M52 8c3 16 24 26 24 49 0 18-12 33-28 33S20 75 20 57c0-13 8-22 14-27-1 8 3 12 7 12C40 28 45 18 52 8z" fill="#000"/>
      <path d="M49 52c4 7 11 11 11 21 0 7-5 12-12 12s-12-5-12-12c0-7 6-12 13-21z" fill="#FFF"/>
    </svg>`,
  },
  {
    id: 'decor-smile',
    name: 'Смайл',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="39" fill="#FFF" stroke="#000" stroke-width="7"/>
      <circle cx="36" cy="40" r="5.5" fill="#000"/>
      <circle cx="64" cy="40" r="5.5" fill="#000"/>
      <path d="M29 58c5 14 37 14 42 0" fill="none" stroke="#000" stroke-width="7" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'decor-bubble',
    name: 'Хмарка діалогу',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M22 16h56c7 0 13 6 13 13v32c0 7-6 13-13 13H44L24 89V74h-2c-7 0-13-6-13-13V29c0-7 6-13 13-13z" fill="#FFF" stroke="#000" stroke-width="6.5" stroke-linejoin="round"/>
      <circle cx="34" cy="45" r="5.5" fill="#000"/>
      <circle cx="50" cy="45" r="5.5" fill="#000"/>
      <circle cx="66" cy="45" r="5.5" fill="#000"/>
    </svg>`,
  },
  {
    id: 'decor-trophy',
    name: 'Кубок',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M26 16h48v24c0 16-10 26-24 26S26 56 26 40z" fill="#000"/>
      <path d="M26 24H12c0 16 6 24 16 24M74 24h14c0 16-6 24-16 24" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round"/>
      <rect x="44" y="62" width="12" height="16" fill="#000"/>
      <rect x="30" y="76" width="40" height="10" rx="4" fill="#000"/>
      <path d="M50 28l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#FFF"/>
    </svg>`,
  },

  // ===================== LABELS (6) =====================
  {
    id: 'label-oval',
    name: 'Овальна рамка',
    category: 'labels',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <ellipse cx="50" cy="50" rx="44" ry="30" fill="#FFF" stroke="#000" stroke-width="5"/>
      <ellipse cx="50" cy="50" rx="37" ry="23" fill="none" stroke="#000" stroke-width="2.5" stroke-dasharray="5 3"/>
      <path d="M24 50h52" stroke="#000" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="14" cy="50" r="3" fill="#000"/>
      <circle cx="86" cy="50" r="3" fill="#000"/>
    </svg>`,
  },
  {
    id: 'label-ribbon',
    name: 'Стрічка-банер',
    category: 'labels',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M6 42h18v26H6l10-13zM94 42H76v26h18L84 55z" fill="#000"/>
      <rect x="18" y="32" width="64" height="30" rx="3" fill="#FFF" stroke="#000" stroke-width="5.5"/>
      <path d="M26 47h48" stroke="#000" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'label-jar',
    name: 'Ярлик банки',
    category: 'labels',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M18 18h64l8 12v40l-8 12H18l-8-12V30z" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M22 25h56l5 8v34l-5 8H22l-5-8V33z" fill="none" stroke="#000" stroke-width="2.5"/>
      <path d="M26 46h48M26 58h36" stroke="#000" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="72" cy="58" r="3" fill="#000"/>
    </svg>`,
  },
  {
    id: 'label-cable',
    name: 'Мітка кабелю',
    category: 'labels',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M8 46h22v8H8z" fill="#000"/>
      <rect x="28" y="24" width="62" height="52" rx="8" fill="#FFF" stroke="#000" stroke-width="5.5"/>
      <circle cx="40" cy="50" r="5" fill="#000"/>
      <path d="M51 42h28M51 54h28M51 64h18" stroke="#000" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'label-fragile',
    name: 'Крихке',
    category: 'labels',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect x="10" y="10" width="80" height="80" rx="8" fill="#FFF" stroke="#000" stroke-width="5.5"/>
      <path d="M32 22h36v18c0 12-8 20-18 20s-18-8-18-20z" fill="#000"/>
      <path d="M52 22l-6 14 7 4-6 12" fill="none" stroke="#FFF" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M50 58v20M36 78h28" stroke="#000" stroke-width="5.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'label-gift',
    name: 'Подарунковий тег',
    category: 'labels',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M16 50L44 20h40v60H44z" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linejoin="round"/>
      <circle cx="38" cy="50" r="6" fill="#000"/>
      <path d="M12 50c-4-12 6-26 22-18" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/>
      <path d="M51 42h24M51 54h20M51 66h14" stroke="#000" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
  },

  // ===================== DIVIDERS (6) =====================
  {
    id: 'div-stars',
    name: 'Зірковий роздільник',
    category: 'dividers',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M4 50h22M74 50h22" stroke="#000" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M50 31l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z" fill="#000"/>
      <circle cx="29" cy="50" r="3.5" fill="#000"/>
      <circle cx="71" cy="50" r="3.5" fill="#000"/>
    </svg>`,
  },
  {
    id: 'div-zigzag',
    name: 'Зигзаг',
    category: 'dividers',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M4 56l11-16 12 16 11-16 12 16 11-16 12 16 11-16 12 16" fill="none" stroke="#000" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'div-dots',
    name: 'Крапки',
    category: 'dividers',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="10" cy="50" r="4.5" fill="#000"/>
      <circle cx="24" cy="50" r="6" fill="#000"/>
      <circle cx="50" cy="50" r="8.5" fill="#000"/>
      <circle cx="76" cy="50" r="6" fill="#000"/>
      <circle cx="90" cy="50" r="4.5" fill="#000"/>
      <rect x="35" y="47" width="4" height="6" rx="2" fill="#000"/>
      <rect x="61" y="47" width="4" height="6" rx="2" fill="#000"/>
    </svg>`,
  },
  {
    id: 'div-leaves',
    name: 'Листочки',
    category: 'dividers',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M6 50h88" stroke="#000" stroke-width="4" stroke-linecap="round"/>
      <path d="M24 50c-6-12 6-20 14-12 0 10-8 14-14 12zM44 50c6 12 18 14 18 2-6-6-14-6-18-2zM64 50c-4-12 8-19 16-10-1 9-8 13-16 10z" fill="#000"/>
      <path d="M18 50c4 10 14 13 18 4-5-6-12-7-18-4z" fill="#000"/>
    </svg>`,
  },
  {
    id: 'div-ticket',
    name: 'Перфорація квитка',
    category: 'dividers',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M20 50h60" stroke="#000" stroke-width="4.5" stroke-dasharray="6 6" stroke-linecap="round"/>
      <circle cx="8" cy="50" r="8" fill="#000"/>
      <circle cx="92" cy="50" r="8" fill="#000"/>
      <path d="M6 34h88M6 66h88" stroke="#000" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'div-wave',
    name: 'Хвиля',
    category: 'dividers',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M4 50c8-16 16-16 23 0s15 16 23 0 15-16 23 0 15 16 23 0" fill="none" stroke="#000" stroke-width="6.5" stroke-linecap="round"/>
    </svg>`,
  },
];

export function getStickerById(id: string): StickerDef | undefined {
  return STICKER_CATALOG.find((s) => s.id === id);
}

export function stickerToDataUrl(sticker: StickerDef, invert = false): string {
  const svg = invert
    ? sticker.svg
        .replace(/#000000|#000/gi, '#__TMP__')
        .replace(/#FFFFFF|#FFF/gi, '#000')
        .replace(/#__TMP__/g, '#FFF')
    : sticker.svg;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
