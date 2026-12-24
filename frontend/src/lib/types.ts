export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  role: WorkspaceRole;
  memberCount: number;
}

export interface Member {
  id: string;
  role: WorkspaceRole;
  joinedAt: string;
  user: Pick<User, 'id' | 'name' | 'email' | 'avatarUrl'>;
}

export interface Invite {
  id: string;
  role: WorkspaceRole;
  expiresAt: string;
  useCount: number;
  createdAt: string;
  invitedBy: { id: string; name: string } | null;
}

export interface CreatedInvite extends Invite {
  token: string;
}

export interface InvitePreview {
  workspace: { id: string; name: string; memberCount: number };
  invitedBy: string | null;
  expiresAt: string;
  alreadyMember: boolean;
}

export interface Folder {
  id: string;
  name: string;
  documentCount: number;
  canManage: boolean;
}

export type DocumentStatus = 'UPLOADING' | 'READING' | 'READY' | 'FAILED';

/** Dinamai Doc agar tidak tertukar dengan Document milik browser. */
export interface Doc {
  id: string;
  name: string;
  tags: string[];
  status: DocumentStatus;
  /** Alasan jika FAILED. */
  error: string | null;
  sizeBytes: number;
  pageCount: number | null;
  createdAt: string;
  folder: { id: string; name: string } | null;
  uploadedBy: { id: string; name: string } | null;
  canManage: boolean;
  /** Gagalnya karena layanan pembaca, bukan karena PDF-nya. */
  canRetry: boolean;
}

/** Potongan teks dari satu halaman. */
export interface Chunk {
  id: string;
  page: number;
  text: string;
  /** Kotak tiap baris: kiri, atas, lebar, tinggi, sebagai pecahan ukuran halaman. */
  rects: [number, number, number, number][];
}

export interface DocSummary {
  lang: 'en' | 'id';
  text: string;
  facts: { label: string; value: string; chunkId: string; page: number }[];
  questions: string[];
}

export interface Source {
  number: number;
  chunkId: string;
  page: number;
  text: string;
  document: { id: string; name: string };
}

export interface Question {
  id: string;
  text: string;
  /** [1], [2], ... menunjuk ke sources. */
  answer: string;
  createdAt: string;
  sources: Source[];
}

/** Hanya jumlah: pertanyaan orang lain tidak pernah dikirim. */
export interface Insights {
  days: { date: string; questions: number; sourced: number }[];
  cited: { id: string; name: string; answers: number }[];
}

export interface DocWithText extends Doc {
  summary: DocSummary | null;
  chunks: Chunk[];
}

export interface AiStatus {
  /** null = workspace ini belum menghubungkan Gemini. */
  connection: {
    hint: string;
    error: string | null;
    createdAt: string;
    connectedBy: { id: string; name: string } | null;
  } | null;
  passages: { total: number; ready: number };
}

export interface SearchResult {
  id: string;
  page: number;
  text: string;
  match: 'words' | 'meaning' | 'both';
  document: { id: string; name: string };
}

export interface SearchResults {
  /** Kata yang benar-benar dicari, untuk ditandai di hasil. */
  words: string[];
  results: SearchResult[];
  /** Alasan jika pencarian makna sedang tidak bisa dipakai. */
  notice: string | null;
}

export interface AppNotification {
  id: string;
  readAt: string | null;
  createdAt: string;
  document: Pick<Doc, 'id' | 'name' | 'status' | 'error' | 'pageCount'>;
}
