export type RoomType = 'classroom' | 'lab' | 'seminar_hall' | 'library' | 'admin'
export type RoomStatus = 'low' | 'normal' | 'high' | 'overloaded'

export interface Room {
  id: string
  building_id: string
  type: RoomType
  floor?: number
  name?: string
  capacity: number
  occupancy: number
}

export interface ScheduleEntry {
  class_id: string
  room_id: string
  student_count: number
  type: RoomType
}

export interface RoomUtilization extends Room {
  percentage: number
  status: RoomStatus
  warning?: 'occupancy exceeds capacity'
}

export interface SkippedRoom {
  id: string | null
  reason: string
}

export interface DashboardSummary {
  total_rooms: number
  total_buildings: number
  status_counts: Record<RoomStatus, number>
  overloaded_rooms: RoomUtilization[]
  skipped_rooms: SkippedRoom[]
}

export interface WhatIfResult {
  affected_count: number
  unavailable_room_ids: string[]
  reallocated: Array<{ class_id: string; new_room_id: string }>
  failed: Array<{ class_id: string; reason: 'no suitable room'; detail?: string }>
  impact?: {
    students_affected: number
    students_reallocated: number
    students_unplaced: number
    reallocation_rate: number
  }
}

export type SimulationMode = 'room' | 'building' | 'lab'

export interface SimulationSelection {
  mode: SimulationMode
  targetId: string
}

export interface SimulationRun extends SimulationSelection {
  id: number
  label: string
  result: WhatIfResult
}

export interface CampusBuilding {
  id: string
  name: string
  source_building_ids: string[]
  position: [number, number, number]
  size: [number, number, number]
  tone: string
  floors: number
}

export interface FloorLayout {
  building_id: string
  floor_number: number
  room_ids: string[]
}

export interface NavigationNode {
  id: string
  type: 'gate' | 'junction' | 'entrance' | 'stairs' | 'lift' | 'room'
  building_id: string | null
  floor: number | null
  name: string
}

export interface NavigationGraph {
  nodes: NavigationNode[]
  edges: Array<{
    from: string
    to: string
    distance_m: number
    kind: 'path' | 'stairs' | 'lift'
  }>
}

export interface NavigationRoute {
  path_nodes: string[]
  distance_m: number | null
  duration_min: number | null
  steps: string[]
  message?: string | null
}
