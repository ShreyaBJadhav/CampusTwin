import { useEffect, useState } from 'react'
import { Building2, Compass, RotateCcw } from 'lucide-react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { getBuildings, getDashboardSummary, getFloorLayouts, getRooms, getSchedule, getUtilization, updateRoomOccupancy, USE_MOCK_DATA } from './api/campusApi'
import { CAMPUS_BUILDINGS } from './constants/campus'
import { STATUS_COLORS, STATUS_LABELS } from './constants/status'
import { CampusScene } from './components/CampusScene'
import { DashboardPanel } from './components/DashboardPanel'
import { BuildingInfoPanel } from './components/BuildingInfoPanel'
import { FloorNavigationPanel } from './components/FloorNavigationPanel'
import { CampusNavigation } from './components/CampusNavigation'
import { RoomDetail } from './components/RoomDetail'
import { RoomsPage } from './components/RoomsPage'
import { AboutPage } from './components/AboutPage'
import { SimulationPage } from './components/SimulationPage'
import { NavigationPage } from './components/NavigationPage'
import { useWorkspaceState, WorkspaceStateProvider } from './context/WorkspaceStateContext'
import type { CampusBuilding, DashboardSummary, FloorLayout, Room, RoomStatus, RoomUtilization, ScheduleEntry } from './types/campus'
import './App.css'

const STATUS_PRIORITY: Record<RoomStatus, number> = { low: 0, normal: 1, high: 2, overloaded: 3 }

function getInitialNavCollapsed(): boolean {
  try {
    return window.localStorage.getItem('campusTwin.navCollapsed') === 'true'
  } catch {
    return false
  }
}

function getBuildingWorstStatus(building: CampusBuilding, rooms: Room[], statuses: Record<string, RoomStatus>): RoomStatus {
  return rooms
    .filter((room) => building.source_building_ids.includes(room.building_id))
    .reduce<RoomStatus>((worst, room) => {
      const status = statuses[room.id] ?? 'low'
      return STATUS_PRIORITY[status] > STATUS_PRIORITY[worst] ? status : worst
    }, 'low')
}

function OverviewPage() {
  const { selectedBuildingId, setSelectedBuildingId } = useWorkspaceState()
  const [rooms, setRooms] = useState<Room[]>([])
  const [utilizations, setUtilizations] = useState<Record<string, Pick<RoomUtilization, 'percentage' | 'status' | 'warning'>>>({})
  const [buildings, setBuildings] = useState<CampusBuilding[]>(CAMPUS_BUILDINGS)
  const [floorLayouts, setFloorLayouts] = useState<FloorLayout[]>([])
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([])
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [overloadedFocusToken, setOverloadedFocusToken] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'campus' | 'building' | 'floors' | 'floor'>(() => selectedBuildingId ? 'building' : 'campus')
  const [selectedFloor, setSelectedFloor] = useState<number | null>(null)
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null)
  const [cameraResetToken, setCameraResetToken] = useState(0)

  useEffect(() => {
    let active = true
    async function loadCampus() {
      setLoading(true)
      setLoadError(null)
      try {
        const [loadedRooms, loadedSchedule] = await Promise.all([getRooms(), getSchedule()])
        const loadedBuildings = await getBuildings(loadedRooms)
        const loadedFloorLayouts = await getFloorLayouts(loadedRooms, loadedBuildings)
        const [loadedSummary, loadedUtilizations] = await Promise.all([
          getDashboardSummary(loadedRooms),
          Promise.all(loadedRooms.map(async (room) => [room.id, await getUtilization(room.id)] as const)),
        ])
        if (!active) return
        setBuildings(loadedBuildings)
        setFloorLayouts(loadedFloorLayouts)
        setRooms(loadedRooms)
        setSchedule(loadedSchedule)
        setUtilizations(Object.fromEntries(loadedUtilizations))
        setSummary(loadedSummary)
      } catch (cause) {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load campus data.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadCampus()
    return () => { active = false }
  }, [])

  const utilizationById = Object.fromEntries(rooms.flatMap((room) => {
    const utilization = utilizations[room.id]
    return utilization ? [[room.id, { ...room, ...utilization }]] : []
  })) as Record<string, RoomUtilization>
  const statuses = Object.fromEntries(Object.entries(utilizationById).map(([id, room]) => [id, room.status])) as Record<string, RoomStatus>
  const selectedRoom = selectedRoomId ? utilizationById[selectedRoomId] ?? null : null
  const selectedBuilding = buildings.find((building) => building.id === selectedBuildingId) ?? null
  const averageUtilization = rooms.length > 0 && rooms.every((room) => utilizations[room.id])
    ? rooms.reduce((total, room) => total + utilizations[room.id].percentage, 0) / rooms.length
    : null

  const selectBuilding = (buildingId: string) => {
    setSelectedBuildingId(buildingId)
    setSelectedFloor(null)
    setSelectedRoomId(null)
    setViewMode('building')
  }

  const selectRoom = (roomId: string) => {
    const room = rooms.find((item) => item.id === roomId)
    if (room) {
      const roomBuilding = buildings.find((building) => building.source_building_ids.includes(room.building_id))
      setSelectedBuildingId(roomBuilding?.id ?? null)
      const layout = floorLayouts.find((floor) => floor.room_ids.includes(roomId))
      setSelectedFloor(layout?.floor_number ?? null)
      setViewMode(layout ? 'floor' : 'building')
    }
    setSelectedRoomId(roomId)
  }

  const focusRoom = (roomId: string) => selectRoom(roomId)

  const changeRoomOccupancy = async (roomId: string, occupancy: number) => {
    await updateRoomOccupancy(roomId, occupancy)
    const refreshedRooms = await getRooms()
    const [refreshedSummary, refreshedUtilizations] = await Promise.all([
      getDashboardSummary(refreshedRooms),
      Promise.all(refreshedRooms.map(async (room) => [room.id, await getUtilization(room.id)] as const)),
    ])
    setRooms(refreshedRooms)
    setUtilizations(Object.fromEntries(refreshedUtilizations))
    setSummary(refreshedSummary)
  }

  const resetView = () => {
    setSelectedBuildingId(null)
    setSelectedFloor(null)
    setSelectedRoomId(null)
    setViewMode('campus')
    setCameraResetToken((value) => value + 1)
  }

  const openOverloadedRooms = () => {
    setSelectedBuildingId(null)
    setSelectedFloor(null)
    setSelectedRoomId(null)
    setViewMode('campus')
    setOverloadedFocusToken((token) => token + 1)
  }

  const resetCamera = resetView

  const exploreFloors = () => {
    setSelectedFloor(null)
    setSelectedRoomId(null)
    setViewMode('floors')
  }

  const selectFloor = (floorNumber: number) => {
    setSelectedFloor(floorNumber)
    setViewMode('floor')
  }

  const backToBuilding = () => {
    setSelectedFloor(null)
    setSelectedRoomId(null)
    setViewMode('building')
  }

  const returnToCampus = () => {
    resetView()
  }
  const buildingSelected = selectedBuilding !== null && viewMode !== 'campus'

  return (
    <div className="overview-page">
      <div className="workspace-heading">
        <div className="workspace-title">
          <div className="title-kicker"><Compass size={14} />DIGITAL CAMPUS TWIN <span>/</span> NORTH DISTRICT</div>
          <h1>Campus operations</h1>
        </div>
      </div>

      <div className="overview-kpi-strip" aria-label="Campus key metrics" aria-busy={loading}>
        <article className="overview-kpi">
          <span>Total rooms</span>
          <strong>{loading ? '—' : summary?.total_rooms ?? '—'}</strong>
        </article>
        <article className="overview-kpi">
          <span>Buildings</span>
          <strong>{loading ? '—' : summary?.total_buildings ?? '—'}</strong>
        </article>
        <article className="overview-kpi">
          <span>Average utilization</span>
          <strong>{loading || averageUtilization === null ? '—' : `${averageUtilization.toFixed(1)}%`}</strong>
        </article>
        <button className="overview-kpi overview-kpi--overloaded" type="button" onClick={openOverloadedRooms} disabled={loading || !summary} aria-label={`Overloaded, ${summary?.overloaded_rooms.length ?? 0}. View overloaded rooms`}>
          <span>Overloaded</span>
          <strong>{loading ? '—' : summary?.overloaded_rooms.length ?? '—'}</strong>
        </button>
      </div>

      <section className="main-grid" id="campus">
        <div className="scene-column">
          <div className="scene-frame">
            <div className="scene-canvas">
              <CampusScene
                cameraResetToken={cameraResetToken}
                viewMode={viewMode}
                buildings={buildings}
                rooms={rooms}
                schedule={schedule}
                floorLayouts={floorLayouts}
                selectedFloor={selectedFloor}
                statuses={statuses}
                selectedBuildingId={selectedBuildingId}
                selectedRoomId={selectedRoomId}
                unavailableRoomIds={[]}
                previewRoomIds={[]}
                reallocatedRoomIds={[]}
                routes={[]}
                onSelectBuilding={selectBuilding}
                onSelectFloor={selectFloor}
                onSelectRoom={selectRoom}
              />
              {loading && <div className="scene-message"><span className="loader" />Syncing campus model</div>}
              {!loading && loadError && <div className="scene-message scene-message--error">{loadError}</div>}
              {!loading && !loadError && rooms.length === 0 && <div className="scene-message">No rooms are available for this campus.</div>}
              <div className="scene-overlay scene-overlay--left">
                <div className="scene-legend">
                  {(Object.entries(STATUS_COLORS) as Array<[RoomStatus, string]>).map(([status, color]) => <span key={status}><i style={{ backgroundColor: color }} />{status}</span>)}
                </div>
              </div>
              <div className="scene-overlay scene-overlay--right">
                <span className="north-indicator">N <b>↑</b></span>
              </div>
            </div>
            <div className="scene-footer">
              <div className="scene-selection"><span className="selection-square" />{selectedRoom?.id ?? selectedBuilding?.name ?? 'Entire campus'}<span className="scene-footer-separator">/</span>{selectedRoom ? selectedRoom.building_id : 'NORTH DISTRICT'}</div>
              <div className="scene-footer-right"><span>{rooms.length} ROOMS</span><span>{buildings.length} BUILDINGS</span><button className="scene-reset-button" type="button" onClick={resetCamera} title="Reset camera" aria-label="Reset camera"><RotateCcw size={14} /></button></div>
            </div>
          </div>
          <div className="building-chip-row" role="group" aria-label="Campus buildings">
            {buildings.map((building) => {
              const worstStatus = getBuildingWorstStatus(building, rooms, statuses)
              return (
                <button
                  key={building.id}
                  className={`building-chip${selectedBuildingId === building.id ? ' is-selected' : ''}`}
                  type="button"
                  aria-pressed={selectedBuildingId === building.id}
                  aria-label={`${building.name}, ${STATUS_LABELS[worstStatus]} status`}
                  onClick={() => selectBuilding(building.id)}
                >
                  <i style={{ backgroundColor: STATUS_COLORS[worstStatus] }} />
                  <span>{building.name}</span>
                </button>
              )
            })}
          </div>
        </div>

        <aside className="side-panel">
          {buildingSelected && selectedBuilding ? (
            <div className="panel-content building-view-content">
              {viewMode === 'building' ? (
                <>
                  <BuildingInfoPanel
                    building={selectedBuilding}
                    rooms={rooms}
                    statuses={statuses}
                    floorLayouts={floorLayouts}
                    onExploreFloors={exploreFloors}
                    onReturnToCampus={returnToCampus}
                  />
                  <RoomDetail
                    building={selectedBuilding}
                    rooms={rooms}
                    statuses={statuses}
                    selectedRoom={selectedRoom}
                    buildingName={selectedBuilding.name}
                    onSelectRoom={selectRoom}
                    onUpdateOccupancy={changeRoomOccupancy}
                    loading={loading}
                    error={loadError}
                  />
                </>
              ) : (
                <FloorNavigationPanel
                  building={selectedBuilding}
                  floors={floorLayouts.filter((floor) => floor.building_id === selectedBuilding.id)}
                  rooms={rooms}
                  statuses={statuses}
                  selectedFloor={selectedFloor}
                  selectedRoom={selectedRoom}
                  viewMode={viewMode}
                  loading={loading}
                  error={loadError}
                  onSelectFloor={selectFloor}
                  onSelectRoom={selectRoom}
                  onUpdateOccupancy={changeRoomOccupancy}
                  onBackToBuilding={backToBuilding}
                  onReturnToCampus={returnToCampus}
                />
              )}
            </div>
          ) : (
            <div className="panel-content">
              <DashboardPanel summary={summary} rooms={rooms} utilizations={utilizations} statuses={statuses} loading={loading} error={loadError} onFocusRoom={focusRoom} focusOverloadedToken={overloadedFocusToken} />
            </div>
          )}
        </aside>
      </section>
    </div>
  )
}

function App() {
  const [navCollapsed, setNavCollapsed] = useState(getInitialNavCollapsed)

  useEffect(() => {
    try {
      window.localStorage.setItem('campusTwin.navCollapsed', String(navCollapsed))
    } catch {
      // Storage can be unavailable in private or restricted browsing contexts.
    }
  }, [navCollapsed])

  return (
    <WorkspaceStateProvider>
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/campus" aria-label="CampusTwin home">
          <span className="brand-mark"><Building2 size={18} strokeWidth={1.8} /></span>
          <span className="brand-name">CampusTwin</span>
          <span className="brand-divider" />
          <span className="brand-project">Campus Resource Management</span>
        </Link>
        <div className="topbar-right">
          <span className="model-state"><i />{USE_MOCK_DATA ? 'Mock API' : 'Live API'}</span>
        </div>
      </header>
      <div className={`app-layout${navCollapsed ? ' app-layout--nav-collapsed' : ''}`}>
        <CampusNavigation collapsed={navCollapsed} onToggle={() => setNavCollapsed((collapsed) => !collapsed)} />
        <main className="app-route-content">
          <Routes>
            <Route path="/" element={<Navigate to="/campus" replace />} />
            <Route path="/overview" element={<Navigate to="/campus" replace />} />
            <Route path="/campus" element={<OverviewPage />} />
            <Route path="/simulation" element={<SimulationPage />} />
            <Route path="/navigate" element={<NavigationPage />} />
            <Route path="/rooms" element={<RoomsPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="*" element={<Navigate to="/campus" replace />} />
          </Routes>
        </main>
      </div>
    </div>
    </WorkspaceStateProvider>
  )
}

export default App
