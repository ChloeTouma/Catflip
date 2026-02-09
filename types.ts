
export type HotspotArea = 'full' | 'left' | 'right' | 'top' | 'bottom';

export interface Hotspot {
  url: string;
  area: HotspotArea;
}

export interface FlipbookPage {
  imageUrl: string;
  pageNumber: number;
  hotspots?: Hotspot[];
}

export interface PageDimensions {
  width: number;
  height: number;
  aspectRatio: number;
}

export interface FlipbookMetadata {
  title: string;
  summary: string;
  keywords: string[];
  editorNote: string;
}

export interface AppState {
  status: 'idle' | 'loading' | 'analyzing' | 'ready' | 'error';
  pages: FlipbookPage[];
  dimensions: PageDimensions | null;
  metadata: FlipbookMetadata | null;
  error: string | null;
  isEditMode: boolean;
}
