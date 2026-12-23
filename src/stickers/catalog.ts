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
  // ===================== DINO (8) — kawaii thick-outline style =====================
  {
    id: 'dino-trex',
    name: 'T-Rex',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <!-- Back spines -->
      <path d="M31 35l-6-4 5-6M30 49l-7-3 5-6" fill="#000"/>
      <!-- Body & cute T-Rex silhouette -->
      <path d="M48 16c14 0 28 4 31 15 2 6 0 13-7 15h-9c-2 0-3 2-2 4 3 6 4 12 3 19l-1 13c0 3-2 5-5 5h-7c-3 0-5-2-5-5v-7h-6v7c0 3-2 5-5 5h-7c-3 0-5-2-5-5v-8c-8 1-16-2-20-9 5 1 10-1 13-6 4-6 6-14 6-24 0-12 8-22 20-22z" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>
      <!-- Cute big eye -->
      <circle cx="57" cy="29" r="5" fill="#000"/>
      <circle cx="58.5" cy="27.5" r="1.8" fill="#FFF"/>
      <!-- Nostril -->
      <circle cx="71" cy="31" r="1.8" fill="#000"/>
      <!-- Happy smile & tiny teeth -->
      <path d="M56 39c6 4 14 3 19-1" fill="none" stroke="#000" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M62 40.5l2 3.5 2-3M69 40l1.8 3.2 2-3.2" fill="#000"/>
      <!-- Tiny arm -->
      <path d="M58 55h7c2 0 3 2 2 4l-3 2" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Cute belly stripe -->
      <path d="M41 58c4 4 8 10 9 16" fill="none" stroke="#000" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'dino-triceratops',
    name: 'Трицератопс',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <!-- Body + head + connected frill -->
      <path d="M12 63c0-14 11-23 26-23h11c2-11 9-19 16-18 6 1 10 7 9 16 7 3 13 10 12 19-1 6-7 9-14 9h-2v14c0 3-2 5-5 5h-6c-3 0-5-2-5-5v-7H38v7c0 3-2 5-5 5h-6c-3 0-5-2-5-5V71c-6-1-10-4-10-8z" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>
      <!-- Inner frill ridge line -->
      <path d="M51 39c6-2 13-1 18 2" fill="none" stroke="#000" stroke-width="3.5" stroke-linecap="round"/>
      <!-- Frill dots -->
      <circle cx="59" cy="30" r="2.2" fill="#000"/>
      <circle cx="67" cy="31" r="2.2" fill="#000"/>
      <!-- Cute horns -->
      <path d="M72 39l12-10-3 15" fill="#FFF" stroke="#000" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M84 50l7-6-2 11" fill="#FFF" stroke="#000" stroke-width="4.5" stroke-linejoin="round"/>
      <!-- Cute eye & smile -->
      <circle cx="66" cy="51" r="4.5" fill="#000"/>
      <circle cx="67.5" cy="49.5" r="1.5" fill="#FFF"/>
      <path d="M72 60c4 2 8 1 10-1" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>
      <!-- Cute spots -->
      <circle cx="31" cy="52" r="3.5" fill="#000"/>
      <circle cx="42" cy="49" r="2.5" fill="#000"/>
      <circle cx="25" cy="60" r="2.2" fill="#000"/>
    </svg>`,
  },
  {
    id: 'dino-egg',
    name: 'Яйце дино',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <!-- Cute hatching dino head peeking out -->
      <path d="M31 46c0-14 9-26 19-26s19 12 19 26" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M46 21l4-9 5 9" fill="#000"/>
      <circle cx="42" cy="36" r="4" fill="#000"/>
      <circle cx="43.3" cy="34.7" r="1.4" fill="#FFF"/>
      <circle cx="58" cy="36" r="4" fill="#000"/>
      <circle cx="59.3" cy="34.7" r="1.4" fill="#FFF"/>
      <path d="M47 43c2 2 4 2 6 0" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>
      <!-- Egg shell bottom -->
      <path d="M18 52l12 9 10-9 10 9 10-9 10 9 12-9c1 22-12 37-32 37S17 74 18 52z" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linejoin="round"/>
      <!-- Egg spots -->
      <circle cx="34" cy="70" r="4.5" fill="#000"/>
      <circle cx="63" cy="68" r="5.5" fill="#000"/>
      <circle cx="50" cy="79" r="3" fill="#000"/>
    </svg>`,
  },
  {
    id: 'dino-footprint',
    name: 'Слід лапи',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <!-- Three bold rounded dino toes -->
      <path d="M26 15c-6 1-10 8-8 17l3 11c1 4 6 6 10 4 4-2 6-6 5-11l-3-11c-1-6-4-11-7-10z" fill="#000"/>
      <path d="M50 8c-6 0-10 6-10 15v13c0 5 4 9 10 9s10-4 10-9V23c0-9-4-15-10-15z" fill="#000"/>
      <path d="M74 15c-3-1-6 4-7 10l-3 11c-1 5 1 9 5 11 4 2 9 0 10-4l3-11c2-9-2-16-8-17z" fill="#000"/>
      <!-- Main pad -->
      <path d="M50 48c-16 0-27 11-26 24 1 11 11 19 26 19s25-8 26-19c1-13-10-24-26-24z" fill="#000"/>
      <!-- Crisp inner highlight -->
      <path d="M35 67c5 5 25 5 30 0" fill="none" stroke="#FFF" stroke-width="4" stroke-linecap="round"/>
      <circle cx="38" cy="58" r="2.8" fill="#FFF"/>
    </svg>`,
  },
  {
    id: 'dino-roar',
    name: '«РОАР!»',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <!-- Bold comic speech bubble burst with wide clear center -->
      <path d="M50 10l9 12 15-8 2 15 16 4-8 14 10 12-13 9 2 15-16-2-9 11-11-9-13 9-7-12-16 1 3-15-12-9 9-13-7-13 15-3 3-15 14 7z" fill="#000" stroke="#000" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="50" cy="50" rx="34" ry="26" fill="#FFF"/>
      <text x="50" y="56" text-anchor="middle" font-family="Arial Black, Impact, sans-serif" font-weight="900" font-size="18" fill="#000">РОАР!</text>
    </svg>`,
  },
  {
    id: 'dino-sleepy',
    name: 'Сонний дино',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <!-- Cozy curled-up sleepy dino -->
      <path d="M22 49l5-8 5 8M35 47l5-8 5 8M48 47l5-8 5 8" fill="#000"/>
      <path d="M12 72c0-15 12-25 28-25h17c3-13 13-22 23-19 7 2 11 9 10 17-1 8-6 14-13 16v9c0 8-7 14-16 14H28c-9 0-16-5-16-12z" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linejoin="round"/>
      <!-- Closed sleepy eye -->
      <path d="M68 41c3 4 9 4 12 0" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/>
      <!-- Soft smile -->
      <path d="M72 52c3 2 6 2 8 0" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>
      <!-- Curled tail line -->
      <path d="M20 71c10 5 26 5 38 0" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/>
      <!-- Spots -->
      <circle cx="33" cy="59" r="3" fill="#000"/>
      <circle cx="44" cy="57" r="2.2" fill="#000"/>
      <!-- Zzz -->
      <text x="16" y="32" font-family="Arial Black, sans-serif" font-weight="900" font-size="14" fill="#000">Z</text>
      <text x="29" y="23" font-family="Arial Black, sans-serif" font-weight="900" font-size="18" fill="#000">z</text>
      <text x="44" y="16" font-family="Arial Black, sans-serif" font-weight="900" font-size="12" fill="#000">z</text>
    </svg>`,
  },
  {
    id: 'dino-coffee',
    name: 'Дино з кавою',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <!-- Cute dino head & torso on left -->
      <path d="M18 42l-7-4 6-6M16 56l-7-3 6-6" fill="#000"/>
      <path d="M20 88V44c0-17 12-28 28-28 13 0 23 8 23 19 0 7-5 11-12 11H44v10h11c5 10 5 22 0 32H20z" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="45" cy="29" r="4.5" fill="#000"/>
      <circle cx="46.4" cy="27.6" r="1.5" fill="#FFF"/>
      <path d="M46 39c5 2 10 2 14 0" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>
      <!-- Steaming mug -->
      <path d="M56 58h9" stroke="#000" stroke-width="6" stroke-linecap="round"/>
      <rect x="64" y="48" width="21" height="26" rx="4" fill="#FFF" stroke="#000" stroke-width="5"/>
      <path d="M85 54h4c4 0 6 3 6 7s-2 7-6 7h-4" fill="none" stroke="#000" stroke-width="4.5"/>
      <path d="M68 61c3-3 7 3 13 0" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>
      <!-- Steam -->
      <path d="M70 40c-2-5 3-7 0-12M79 40c-2-5 3-7 0-12" fill="none" stroke="#000" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'dino-star',
    name: 'Зоряний дино',
    category: 'dino',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <!-- Big sparkling star above dino -->
      <path d="M77 6l3.5 8 9 1-6.5 6 1.5 9-7.5-4.5-7.5 4.5 1.5-9-6.5-6 9-1z" fill="#000"/>
      <path d="M22 18l2.5 5.5 5.5 2.5-5.5 2.5-2.5 5.5-2.5-5.5-5.5-2.5 5.5-2.5z" fill="#000"/>
      <!-- Cute happy dino looking up at star -->
      <path d="M16 74c0-15 11-26 26-26h14c4-9 11-14 19-12 6 2 10 8 8 15-1 6-6 10-12 11v20c0 3-2 5-5 5h-6c-3 0-5-2-5-5v-7H40v7c0 3-2 5-5 5h-6c-3 0-5-2-5-5v-4c-5-1-8-3-8-4z" fill="#FFF" stroke="#000" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="67" cy="46" r="4.5" fill="#000"/>
      <circle cx="68.3" cy="44.5" r="1.5" fill="#FFF"/>
      <path d="M68 55c4 2 8 1 11-1" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>
      <circle cx="34" cy="60" r="3.5" fill="#000"/>
      <circle cx="45" cy="66" r="2.5" fill="#000"/>
    </svg>`,
  },

  // ===================== ORG (8) =====================
  {
    id: 'org-checkbox',
    name: 'Чекбокс',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect x="14" y="16" width="70" height="70" rx="16" fill="#FFF" stroke="#000" stroke-width="7"/>
      <path d="M29 52l15 15 36-38" fill="none" stroke="#000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'org-urgent',
    name: 'Терміново!',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 11L91 84H9z" fill="#FFF" stroke="#000" stroke-width="7" stroke-linejoin="round"/>
      <path d="M50 34v25" stroke="#000" stroke-width="9" stroke-linecap="round"/>
      <circle cx="50" cy="72" r="5.5" fill="#000"/>
    </svg>`,
  },
  {
    id: 'org-pin',
    name: 'Кнопка-пін',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <g transform="rotate(32 50 50)">
        <rect x="30" y="13" width="40" height="14" rx="7" fill="#FFF" stroke="#000" stroke-width="5.5"/>
        <path d="M36 27h28l-4 22 14 14H26l14-14z" fill="#000"/>
        <path d="M47 63h6v24l-3 7-3-7z" fill="#000"/>
        <path d="M41 35h18" stroke="#FFF" stroke-width="3" stroke-linecap="round"/>
      </g>
    </svg>`,
  },
  {
    id: 'org-calendar',
    name: 'Календар',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect x="14" y="22" width="72" height="64" rx="12" fill="#FFF" stroke="#000" stroke-width="6"/>
      <path d="M14 42h72V34c0-7-5-12-12-12H26c-7 0-12 5-12 12z" fill="#000"/>
      <rect x="28" y="11" width="9" height="18" rx="4.5" fill="#000" stroke="#FFF" stroke-width="2.5"/>
      <rect x="63" y="11" width="9" height="18" rx="4.5" fill="#000" stroke="#FFF" stroke-width="2.5"/>
      <rect x="27" y="52" width="12" height="11" rx="3" fill="#000"/>
      <rect x="44" y="52" width="12" height="11" rx="3" fill="#000"/>
      <rect x="61" y="52" width="12" height="11" rx="3" fill="#000"/>
      <rect x="27" y="68" width="12" height="11" rx="3" fill="#000"/>
      <rect x="44" y="68" width="12" height="11" rx="3" fill="#000"/>
    </svg>`,
  },
  {
    id: 'org-clock',
    name: 'Годинник',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="38" fill="#FFF" stroke="#000" stroke-width="6.5"/>
      <path d="M50 20v6M50 74v6M20 50h6M74 50h6" stroke="#000" stroke-width="5" stroke-linecap="round"/>
      <path d="M50 50V30M50 50l16 10" stroke="#000" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="50" cy="50" r="5" fill="#000"/>
    </svg>`,
  },
  {
    id: 'org-scissors',
    name: 'Ножиці',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="24" cy="30" r="12" fill="#FFF" stroke="#000" stroke-width="6"/>
      <circle cx="24" cy="70" r="12" fill="#FFF" stroke="#000" stroke-width="6"/>
      <path d="M34 36L86 67M34 64L86 33" stroke="#000" stroke-width="6.5" stroke-linecap="round"/>
      <circle cx="49" cy="50" r="4" fill="#FFF" stroke="#000" stroke-width="3"/>
      <path d="M6 50h10M82 50h12" stroke="#000" stroke-width="4" stroke-dasharray="4 4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'org-arrow',
    name: 'Стрілка',
    category: 'org',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M12 40h43V22l34 28-34 28V60H12z" fill="#FFF" stroke="#000" stroke-width="6.5" stroke-linejoin="round"/>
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
      <path d="M50 86S14 62 14 34c0-13 10-22 22-22 7 0 12 4 14 9 2-5 7-9 14-9 12 0 22 9 22 22 0 28-36 52-36 52z" fill="#FFF" stroke="#000" stroke-width="6.5" stroke-linejoin="round"/>
      <path d="M28 34c0-7 5-11 10-11" stroke="#000" stroke-width="5" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'decor-paw',
    name: 'Котяча лапка',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M50 48c-12 0-24 12-24 24 0 10 8 15 16 15 3 0 6-2 8-2s5 2 8 2c8 0 16-5 16-15 0-12-12-24-24-24z" fill="#FFF" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
      <ellipse cx="21" cy="41" rx="9" ry="12" transform="rotate(-28 21 41)" fill="#FFF" stroke="#000" stroke-width="5.5"/>
      <ellipse cx="38" cy="24" rx="9" ry="12" transform="rotate(-10 38 24)" fill="#FFF" stroke="#000" stroke-width="5.5"/>
      <ellipse cx="62" cy="24" rx="9" ry="12" transform="rotate(10 62 24)" fill="#FFF" stroke="#000" stroke-width="5.5"/>
      <ellipse cx="79" cy="41" rx="9" ry="12" transform="rotate(28 79 41)" fill="#FFF" stroke="#000" stroke-width="5.5"/>
    </svg>`,
  },
  {
    id: 'decor-coffee',
    name: 'Горнятко кави',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M20 40h48v24c0 13-10 22-24 22S20 77 20 64z" fill="#FFF" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
      <path d="M68 46h8c8 0 12 5 12 11s-4 11-12 11h-8" fill="none" stroke="#000" stroke-width="6"/>
      <path d="M12 87h64" stroke="#000" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M32 30c-3-6 4-9 1-15M46 30c-3-6 4-9 1-15M60 30c-3-6 4-9 1-15" stroke="#000" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <path d="M32 58c6-5 12 5 18 0" stroke="#000" stroke-width="4" stroke-linecap="round" fill="none"/>
    </svg>`,
  },
  {
    id: 'decor-bolt',
    name: 'Блискавка',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M58 8L20 55h28L40 92l40-48H52z" fill="#FFF" stroke="#000" stroke-width="6.5" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'decor-crown',
    name: 'Корона',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M14 70L19 28l20 18L50 18l11 28 20-18 5 42z" fill="#FFF" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
      <rect x="14" y="75" width="72" height="10" rx="5" fill="#000"/>
      <circle cx="50" cy="56" r="4.5" fill="#000"/>
      <circle cx="32" cy="59" r="3" fill="#000"/>
      <circle cx="68" cy="59" r="3" fill="#000"/>
    </svg>`,
  },
  {
    id: 'decor-fire',
    name: 'Вогник',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <path d="M52 10c3 15 24 25 24 48 0 18-12 32-28 32S20 76 20 58c0-13 8-22 14-27-1 8 3 12 7 12C40 29 45 20 52 10z" fill="#FFF" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
      <path d="M49 53c4 7 11 11 11 20 0 7-5 11-12 11s-12-4-12-11c0-7 6-12 13-20z" fill="#000"/>
    </svg>`,
  },
  {
    id: 'decor-smile',
    name: 'Смайл',
    category: 'decor',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="39" fill="#FFF" stroke="#000" stroke-width="6.5"/>
      <circle cx="36" cy="40" r="5.5" fill="#000"/>
      <circle cx="64" cy="40" r="5.5" fill="#000"/>
      <path d="M29 58c5 14 37 14 42 0" fill="none" stroke="#000" stroke-width="6.5" stroke-linecap="round"/>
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
      <path d="M26 16h48v24c0 16-10 26-24 26S26 56 26 40z" fill="#FFF" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
      <path d="M26 24H12c0 16 6 24 14 24M74 24h14c0 16-6 24-14 24" fill="none" stroke="#000" stroke-width="5.5" stroke-linecap="round"/>
      <rect x="44" y="65" width="12" height="12" fill="#000"/>
      <rect x="30" y="77" width="40" height="10" rx="5" fill="#000"/>
      <path d="M50 28l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#000"/>
    </svg>`,
  },

  // ===================== LABELS (6) =====================
  {
    id: 'label-oval',
    name: 'Овальна рамка',
    category: 'labels',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <ellipse cx="50" cy="50" rx="44" ry="30" fill="#FFF" stroke="#000" stroke-width="5.5"/>
      <ellipse cx="50" cy="50" rx="36" ry="22" fill="none" stroke="#000" stroke-width="2.5" stroke-dasharray="5 3"/>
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
      <rect x="18" y="32" width="64" height="30" rx="4" fill="#FFF" stroke="#000" stroke-width="5.5"/>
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
      <rect x="10" y="10" width="80" height="80" rx="10" fill="#FFF" stroke="#000" stroke-width="5.5"/>
      <path d="M32 22h36v18c0 12-8 20-18 20s-18-8-18-20z" fill="#FFF" stroke="#000" stroke-width="5" stroke-linejoin="round"/>
      <path d="M52 22l-6 14 7 4-6 12" fill="none" stroke="#000" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M50 60v18M36 78h28" stroke="#000" stroke-width="5.5" stroke-linecap="round"/>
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
