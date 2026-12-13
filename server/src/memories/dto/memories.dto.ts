export type MemoryMediaKind = 'image' | 'video';

export interface StoredMemoryMediaItem {
  id: string;
  kind: MemoryMediaKind;
  path: string;
  name: string;
  mime_type?: string;
  size?: number;
}

export interface MemoryMediaItem {
  id: string;
  kind: MemoryMediaKind;
  name: string;
  path: string;
  url: string;
  mime_type?: string;
  size?: number;
}

export interface FamilyMemoryRow {
  id: string;
  family_owner_id: string;
  author_id: string;
  author_name: string;
  occasion_key: string;
  occasion_title: string;
  title: string;
  content: string;
  media: StoredMemoryMediaItem[];
  created_at: string;
  updated_at: string;
}

export interface MemoryEntryItem {
  id: string;
  occasionKey: string;
  occasionTitle: string;
  author: string;
  authorId: string;
  createdAt: string;
  created_at: string;
  updated_at: string;
  title: string;
  content: string;
  media: MemoryMediaItem[];
  likes: number;
  liked: boolean;
}

export interface MemoryMediaInputDto {
  id?: string;
  kind: MemoryMediaKind;
  name: string;
  path?: string;
  url?: string;
  mime_type?: string;
  size?: number;
}

export interface CreateMemoryDto {
  occasionKey: string;
  occasionTitle?: string;
  title: string;
  content: string;
  media?: MemoryMediaInputDto[];
}

export interface UpdateMemoryDto {
  occasionKey?: string;
  occasionTitle?: string;
  title?: string;
  content?: string;
  media?: MemoryMediaInputDto[];
}

export interface UploadedMemoryFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}
