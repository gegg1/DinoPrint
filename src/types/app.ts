export type AppTab = 'studio' | 'photo' | 'todo' | 'stickers' | 'batch';
export type ThemeMode = 'light' | 'dark';

export interface PreviewRequest {
  title: string;
  dataUrl: string;
  kind: 'photo' | 'studio' | 'todo' | 'sticker';
  suggestedMode?: 'fast' | 'hd';
}
