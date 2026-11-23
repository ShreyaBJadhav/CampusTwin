import type { CampusBuilding } from '../types/campus'

export const CAMPUS_BUILDINGS: CampusBuilding[] = [
  { id: 'administration', name: 'Administration Block', source_building_ids: ['administration'], position: [0, 0, 17], size: [4.6, 3.6, 3.6], tone: '#5e6977', floors: 4 },
  { id: 'library-building', name: 'Library', source_building_ids: ['library-building'], position: [0, 0, 1.5], size: [4.8, 2.7, 3.8], tone: '#476c79', floors: 3 },
  { id: 'academic-east', name: 'Academic Block', source_building_ids: ['academic-east'], position: [-12, 0, -7], size: [4.6, 2.7, 3.5], tone: '#43677b', floors: 3 },
  { id: 'academic-west', name: 'Academic West', source_building_ids: ['academic-west'], position: [-12, 0, 8], size: [4.6, 2.7, 3.5], tone: '#43677b', floors: 3 },
  { id: 'science-west', name: 'Science West', source_building_ids: ['science-west'], position: [12, 0, -7], size: [4.6, 2.7, 3.6], tone: '#516d7e', floors: 3 },
  { id: 'laboratory-block', name: 'Laboratory Block', source_building_ids: ['laboratory-block'], position: [12, 0, 8], size: [4.6, 1.8, 3.6], tone: '#516d7e', floors: 2 },
]

export const KNOWN_BUILDING_IDS = new Set(CAMPUS_BUILDINGS.map((building) => building.id))
