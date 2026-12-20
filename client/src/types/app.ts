export type AppView = 'landing' | 'login' | 'signup' | 'forgotPassword' | 'services' | 'purchase' | 'onboarding' | 'changePassword' | 'pickFamily' | 'invite' | 'payForMe' | 'rsvp' | 'home' | 'calendar' | 'preparation' | 'family' | 'memories' | 'accounts' | 'billing' | 'checkout'
export type AppSection = Extract<AppView, 'home' | 'calendar' | 'preparation' | 'family' | 'memories' | 'accounts' | 'billing' | 'checkout'>

export type HouseholdResponse = '' | 'Chưa trả lời' | 'Có về' | 'Không về'

export interface PreparationAssignee {
  user_id: string
  full_name: string
  role: 'Admin' | 'Member'
}

export interface MemorialTask {
  id: string | number
  occasion_key?: string
  title: string
  due: string
  done: boolean
  assigned_to?: string | null
  assigned_to_name?: string | null
  created_by?: string | null
  created_at?: string
  updated_at?: string
}

export interface Household {
  id: string | number
  occasion_key?: string
  name: string
  invited: boolean
  response: HouseholdResponse | string
  people: number | ''
  created_by?: string | null
  created_at?: string
  updated_at?: string
}

export interface MemorialEvent {
  id?: string
  kind?: string
  note?: string
  time?: string
  eve_date?: string
  eve_lunar?: string
  eve_time?: string
  date: string
  title: string
  lunar: string
  place: string
  tasks: MemorialTask[]
  households: Household[]
}

export type MemoryMediaKind = 'image' | 'video'

export interface MemoryMediaItem {
  id: string
  kind: MemoryMediaKind
  name: string
  path?: string
  url: string
  mime_type?: string
  size?: number
}

export interface MemoryEntry {
  id: string
  occasionKey: string
  occasionTitle: string
  author: string
  authorId: string
  createdAt: string
  created_at?: string
  updated_at?: string
  title: string
  content: string
  media: MemoryMediaItem[]
  likes: number
  liked: boolean
}

export interface FamilyMemberData {
  id: string
  role: string
  name: string
  years: string
  parents?: string
  partner?: string
  current?: boolean
}

export interface FamilyGeneration {
  label: string
  members: FamilyMemberData[]
}

export type Navigate = (view: AppView) => void
export type UpdateOccasion = (date: string, updater: (occasion: MemorialEvent) => MemorialEvent) => void
