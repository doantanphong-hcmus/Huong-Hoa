export type AppView = 'landing' | 'login' | 'services' | 'purchase' | 'changePassword' | 'pickFamily' | 'home' | 'calendar' | 'preparation' | 'family' | 'memories' | 'accounts'
export type AppSection = Extract<AppView, 'home' | 'calendar' | 'preparation' | 'family' | 'memories' | 'accounts'>

export interface MemorialTask {
  id: string | number
  title: string
  due: string
  done: boolean
}

export interface Household {
  id: string | number
  name: string
  invited: boolean
  response: string
  people: number | ''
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
