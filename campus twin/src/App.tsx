import { useEffect, useRef, useState } from 'react'
import { Activity, Building2, Compass, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { getBuildings, getDashboardSummary, getFloorLayouts, getRooms, getSchedule, getUtilization, runWhatIf, updateRoomOccupancy, USE_MOCK_DATA } from './api/campusApi'
import { CAMPUS_BUILDINGS } from './constants/campus'
import { STATUS_COLORS, STATUS_LABELS } from './constants/status'
import { CampusScene } from './components/CampusScene'
import { DashboardPanel } from './components/DashboardPanel'
import { BuildingInfoPanel } from './components/BuildingInfoPanel'
import { FloorNavigationPanel } from './components/FloorNavigationPanel'
import { CampusNavigation } from './components/CampusNavigation'
import { RoomDetail } from './components/RoomDetail'
import { WhatIfPanel } from './components/WhatIfPanel'
import { RoomsPage } from './components/RoomsPage'
import { AboutPage } from './components/AboutPage'
import type { CampusBuilding, DashboardSummary, FloorLayout, Room, RoomStatus, RoomUtilization, ScheduleEntry, SimulationRun, SimulationSelection } from './types/campus'
import './App.css'

type PanelTab = 'operations' | 'simulation'
const STATUS_PRIORITY: Record<RoomStatus, number> = { low: 0, normal: 1, high: 2, overloaded: 3 }

function getTargetRoomIds(selection: SimulationSelection, rooms: Room[], buildings: CampusBuilding[], schedule: ScheduleEntry[]): string[] {
  if (selection.mode === 'building') {
    const building = buildings.find((item) => item.id === selection.targetId)
    return building
      ? rooms
        .filter((room) => building.source_building_ids.includes(room.building_id))
        .filter((room) => schedule.some((entry) => entry.room_id === room.id))
        .map((room) => room.id)
      : []
  }
  const room = rooms.find((item) => item.id === selection.targetId)
  return room
    && (selection.mode !== 'lab' || room.type === 'lab')
    && schedule.some((entry) => entry.room_id === room.id)
    ? [room.id]
    : []
}

function getScheduledRoomTotals(rooms: Room[], schedule: ScheduleEntry[]) {
  return rooms
    .map((room) => {
      const classes = schedule.filter((entry) => entry.room_id === room.id)
      return {
        room,
        classCount: classes.length,
        studentCount: classes.reduce((total, entry) => total + entry.student_count, 0),
      }
    })
    .filter((item) => item.classCount > 0)
    .sort((left, right) => right.studentCount - left.studentCount || left.room.id.localeCompare(right.room.id))
}

function getInitialSimulationSelection(rooms: Room[], buildings: CampusBuilding[], schedule: ScheduleEntry[], current: SimulationSelection): SimulationSelection {
  const roomTotals = getScheduledRoomTotals(rooms, schedule)
  const classroom = roomTotals.find((item) => item.room.type === 'classroom')
  if (!classroom) return { mode: 'room', targetId: '' }

  if (current.mode === 'building') {
    const valid = buildings.some((building) => building.source_building_ids.some((id) =>
      schedule.some((entry) => rooms.some((room) => room.id === entry.room_id && room.building_id === id)),
    ) && building.id === current.targetId)
    if (valid) return current
  } else {
    const room = rooms.find((item) => item.id === current.targetId)
    const valid = room
      && roomTotals.some((item) => item.room.id === room.id)
      && (current.mode !== 'lab' || room.type === 'lab')
    if (valid) return current
  }
  return { mode: 'room', targetId: classroom.room.id }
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
  const [rooms, setRooms] = useState<Room[]>([])
  const [utilizations, setUtilizations] = useState<Record<string, Pick<RoomUtilization, 'percentage' | 'status' | 'warning'>>>({})
  const [buildings, setBuildings] = useState<CampusBuilding[]>(CAMPUS_BUILDINGS)
  const [floorLayouts, setFloorLayouts] = useState<FloorLayout[]>([])
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([])
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [overloadedFocusToken, setOverloadedFocusToken] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<PanelTab>('operations')
  const [viewMode, setViewMode] = useState<'campus' | 'building' | 'floors' | 'floor'>('campus')
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null)
  const [selectedFloor, setSelectedFloor] = useState<number | null>(null)
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null)
  const [scenarioSelection, setScenarioSelection] = useState<SimulationSelection>({ mode: 'room', targetId: '' })
  const [activeSimulation, setActiveSimulation] = useState<SimulationRun | null>(null)
  const [simulationHistory, setSimulationHistory] = useState<SimulationRun[]>([])
  const [simulationError, setSimulationError] = useState<string | null>(null)
  const [simulationRunning, setSimulationRunning] = useState(false)
  const [cameraResetToken, setCameraResetToken] = useState(0)
  const simulationRunId = useRef(0)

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
        setScenarioSelection((current) => getInitialSimulationSelection(loadedRooms, loadedBuildings, loadedSchedule, current))
        setActiveSimulation(null)
        setSimulationHistory([])
        setSimulationError(null)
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
  const simulation = activeSimulation?.result ?? null
  const averageUtilization = rooms.length > 0 && rooms.every((room) => utilizations[room.id])
    ? rooms.reduce((total, room) => total + utilizations[room.id].percentage, 0) / rooms.length
    : null
  const previewRoomIds = getTargetRoomIds(scenarioSelection, rooms, buildings, schedule)
  const unavailableRoomIds = simulation?.unavailable_room_ids ?? []
  const reallocatedRoomIds = simulation?.reallocated.map((allocation) => allocation.new_room_id) ?? []
  const routes = simulation?.reallocated.flatMap((allocation) => {
    const scheduleEntry = schedule.find((entry) => entry.class_id === allocation.class_id)
    return scheduleEntry ? [{ classId: allocation.class_id, fromRoomId: scheduleEntry.room_id, toRoomId: allocation.new_room_id }] : []
  }) ?? []

  const selectBuilding = (buildingId: string) => {
    setSelectedBuildingId(buildingId)
    setSelectedFloor(null)
    setSelectedRoomId(null)
    setViewMode('building')
    setActiveTab('operations')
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
    setActiveTab('operations')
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

  const runSimulation = async (selection: SimulationSelection) => {
    const validRoom = rooms.find((room) => room.id === selection.targetId)
      && schedule.some((entry) => entry.room_id === selection.targetId)
    const validBuilding = selection.mode === 'building'
      && buildings.some((building) => {
        if (building.id !== selection.targetId) return false
        return schedule.some((entry) => rooms.some((room) =>
          room.id === entry.room_id && building.source_building_ids.includes(room.building_id),
        ))
      })
    if (!validRoom && !validBuilding) {
      setScenarioSelection(getInitialSimulationSelection(rooms, buildings, schedule, { mode: 'room', targetId: '' }))
      setSimulationError('The selected target is no longer available. Choose another target to try again.')
      return
    }

    setSimulationRunning(true)
    setSimulationError(null)
    setActiveSimulation(null)
    try {
      const request = selection.mode === 'building'
        ? { unavailableBuildingId: selection.targetId }
        : { unavailableRoomId: selection.targetId }
      const result = await runWhatIf(request)
      const target = selection.mode === 'building'
        ? buildings.find((building) => building.id === selection.targetId)?.name ?? selection.targetId
        : rooms.find((room) => room.id === selection.targetId)?.name
          ?? rooms.find((room) => room.id === selection.targetId)?.id
          ?? 'Selected room'
      const modeLabel = selection.mode === 'building' ? 'Building outage' : selection.mode === 'lab' ? 'Lab outage' : 'Room outage'
      const run: SimulationRun = { ...selection, id: ++simulationRunId.current, label: `${modeLabel} · ${target}`, result }
      setActiveSimulation(run)
      setSimulationHistory((history) => [run, ...history].slice(0, 3))
      setScenarioSelection(selection)
      setSelectedBuildingId(null)
      setSelectedFloor(null)
      setSelectedRoomId(null)
      setViewMode('campus')
      setActiveTab('simulation')
      setCameraResetToken((value) => value + 1)
    } catch (cause) {
      void cause
      setSimulationError('The target could not be simulated right now. Choose another target or try again.')
    } finally {
      setSimulationRunning(false)
    }
  }

  const selectSimulationHistory = (run: SimulationRun) => {
    const targetStillExists = run.mode === 'building'
      ? buildings.some((building) => building.id === run.targetId)
      : rooms.some((room) => room.id === run.targetId)
    if (!targetStillExists) {
      setActiveSimulation(null)
      setScenarioSelection(getInitialSimulationSelection(rooms, buildings, schedule, { mode: 'room', targetId: '' }))
      setSimulationError('The selected run target is no longer available.')
      return
    }
    setActiveSimulation(run)
    setScenarioSelection({ mode: run.mode, targetId: run.targetId })
    setSimulationError(null)
    setSelectedBuildingId(null)
    setSelectedFloor(null)
    setSelectedRoomId(null)
    setViewMode('campus')
    setActiveTab('simulation')
    setCameraResetToken((value) => value + 1)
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
    setActiveTab('operations')
    setOverloadedFocusToken((token) => token + 1)
  }

  const resetCamera = () => {
    resetView()
    setActiveTab('operations')
  }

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
    setActiveTab('operations')
  }

  const tabs: Array<{ id: PanelTab; label: string; icon: typeof Activity }> = [
    { id: 'operations', label: 'Operations', icon: Activity },
    { id: 'simulation', label: 'Simulation', icon: SlidersHorizontal },
  ]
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
                unavailableRoomIds={unavailableRoomIds}
                previewRoomIds={activeTab === 'simulation' ? previewRoomIds : []}
                reallocatedRoomIds={reallocatedRoomIds}
                routes={routes}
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
              {simulation && (
                <div className="outage-toast"><span className="outage-pulse" />OUTAGE LAYER <strong>{simulation.unavailable_room_ids.length} {simulation.unavailable_room_ids.length === 1 ? 'room' : 'rooms'}</strong></div>
              )}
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

        <aside className={`side-panel${!buildingSelected && activeTab === 'simulation' ? ' side-panel--simulation' : ''}`}>
          {!buildingSelected && (
            <div className="panel-tabs" role="tablist" aria-label="Campus panels">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={activeTab === id} aria-controls="panel-content" className={`panel-tab${activeTab === id ? ' is-active' : ''}`} onClick={() => setActiveTab(id)}>
                  <Icon size={15} strokeWidth={1.8} /><span>{label}</span>{id === 'simulation' && simulation && <i className="tab-indicator" />}
                </button>
              ))}
            </div>
          )}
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
            <div className={`panel-content${activeTab === 'simulation' ? ' panel-content--simulation' : ''}`} id="panel-content" role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
              {activeTab === 'operations' ? (
                <DashboardPanel summary={summary} rooms={rooms} utilizations={utilizations} statuses={statuses} loading={loading} error={loadError} onFocusRoom={focusRoom} focusOverloadedToken={overloadedFocusToken} />
              ) : (
                <WhatIfPanel
                  rooms={rooms}
                  buildings={buildings}
                  schedule={schedule}
                  selection={scenarioSelection}
                  onSelectionChange={setScenarioSelection}
                  result={activeSimulation}
                  history={simulationHistory}
                  onSelectHistory={selectSimulationHistory}
                  running={simulationRunning}
                  error={simulationError ?? loadError}
                  onRun={runSimulation}
                />
              )}
            </div>
          )}
        </aside>
      </section>
    </div>
  )
}

function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/overview" aria-label="CampusTwin home">
          <span className="brand-mark"><Building2 size={18} strokeWidth={1.8} /></span>
          <span className="brand-name">CampusTwin</span>
          <span className="brand-divider" />
          <span className="brand-project">Campus Resource Management</span>
        </Link>
        <div className="topbar-right">
          <span className="model-state"><i />{USE_MOCK_DATA ? 'Mock API' : 'Live API'}</span>
        </div>
      </header>
      <div className="app-layout">
        <CampusNavigation />
        <main className="app-route-content">
          <Routes>
            <Route path="/" element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/rooms" element={<RoomsPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default App
