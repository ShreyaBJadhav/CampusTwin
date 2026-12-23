import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { getBuildings, getFloorLayouts, getRooms, getSchedule, getUtilization, runWhatIf } from '../api/campusApi'
import { CAMPUS_BUILDINGS } from '../constants/campus'
import { STATUS_COLORS } from '../constants/status'
import { CampusScene } from './CampusScene'
import { RoutePageFrame } from './RoutePageFrame'
import { WhatIfPanel } from './WhatIfPanel'
import { useWorkspaceState } from '../context/WorkspaceStateContext'
import type { CampusBuilding, FloorLayout, Room, RoomStatus, RoomUtilization, ScheduleEntry, SimulationRun, SimulationSelection } from '../types/campus'

interface SimulationData {
  rooms: Room[]
  buildings: CampusBuilding[]
  floorLayouts: FloorLayout[]
  schedule: ScheduleEntry[]
  statuses: Record<string, RoomStatus>
}

function getPreviewRoomIds(selection: SimulationSelection, rooms: Room[], buildings: CampusBuilding[], schedule: ScheduleEntry[]): string[] {
  if (selection.mode === 'building') {
    const building = buildings.find((item) => item.id === selection.targetId)
    return building
      ? rooms.filter((room) => building.source_building_ids.includes(room.building_id))
        .filter((room) => schedule.some((entry) => entry.room_id === room.id))
        .map((room) => room.id)
      : []
  }
  const room = rooms.find((item) => item.id === selection.targetId)
  return room && (selection.mode !== 'lab' || room.type === 'lab')
    && schedule.some((entry) => entry.room_id === room.id)
    ? [room.id]
    : []
}

function getDefaultSelection(rooms: Room[], schedule: ScheduleEntry[]): SimulationSelection {
  const roomIds = new Set(schedule.map((entry) => entry.room_id))
  const firstClassroom = rooms.find((room) => roomIds.has(room.id) && room.type === 'classroom')
  const firstScheduledRoom = rooms.find((room) => roomIds.has(room.id))
  const room = firstClassroom ?? firstScheduledRoom
  return { mode: 'room', targetId: room?.id ?? '' }
}

async function loadSimulationData(): Promise<SimulationData> {
  const [rooms, schedule] = await Promise.all([getRooms(), getSchedule()])
  const buildings = await getBuildings(rooms)
  const floorLayouts = await getFloorLayouts(rooms, buildings)
  const utilizationEntries = await Promise.all(
    rooms.map(async (room) => [room.id, await getUtilization(room.id)] as const),
  )
  const utilizations = Object.fromEntries(utilizationEntries) as Record<
    string,
    Pick<RoomUtilization, 'percentage' | 'status' | 'warning'>
  >
  const statuses = Object.fromEntries(
    Object.entries(utilizations).map(([id, utilization]) => [id, utilization.status]),
  ) as Record<string, RoomStatus>
  return { rooms, buildings, floorLayouts, schedule, statuses }
}

export function SimulationPage() {
  const {
    selection,
    setSelection,
    selectionInitialized,
    result,
    setResult,
    history,
    setHistory,
    selectedBuildingId,
    setSelectedBuildingId,
    resetGeneration,
    resetWorkspace,
  } = useWorkspaceState()
  const [data, setData] = useState<SimulationData>({
    rooms: [],
    buildings: CAMPUS_BUILDINGS,
    floorLayouts: [],
    schedule: [],
    statuses: {},
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [simulationError, setSimulationError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [cameraResetToken, setCameraResetToken] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const loaded = await loadSimulationData()
        if (!active) return
        setData(loaded)
        if (!selectionInitialized) setSelection(getDefaultSelection(loaded.rooms, loaded.schedule))
      } catch (cause) {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load simulation data.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [])

  const unavailableRoomIds = result?.result.unavailable_room_ids ?? []
  const reallocatedRoomIds = result?.result.reallocated.map((allocation) => allocation.new_room_id) ?? []
  const routes = result?.result.reallocated.flatMap((allocation) => {
    const entry = data.schedule.find((item) => item.class_id === allocation.class_id)
    return entry ? [{ classId: allocation.class_id, fromRoomId: entry.room_id, toRoomId: allocation.new_room_id }] : []
  }) ?? []

  const runSimulation = async (target: SimulationSelection) => {
    const validRoom = target.mode !== 'building'
      && data.rooms.some((room) => room.id === target.targetId && (target.mode !== 'lab' || room.type === 'lab'))
      && data.schedule.some((entry) => entry.room_id === target.targetId)
    const validBuilding = target.mode === 'building'
      && data.buildings.some((building) => building.id === target.targetId
        && data.schedule.some((entry) => data.rooms.some((room) =>
          room.id === entry.room_id && building.source_building_ids.includes(room.building_id),
        )))
    if (!validRoom && !validBuilding) {
      setSelection(getDefaultSelection(data.rooms, data.schedule))
      setSimulationError('The selected target is no longer available. Choose another target to try again.')
      return
    }

    setRunning(true)
    setSimulationError(null)
    setResult(null)
    const requestGeneration = resetGeneration.current
    try {
      const request = target.mode === 'building'
        ? { unavailableBuildingId: target.targetId }
        : { unavailableRoomId: target.targetId }
      const simulationResult = await runWhatIf(request)
      if (requestGeneration !== resetGeneration.current) return
      const targetName = target.mode === 'building'
        ? data.buildings.find((building) => building.id === target.targetId)?.name ?? target.targetId
        : data.rooms.find((room) => room.id === target.targetId)?.name
          ?? data.rooms.find((room) => room.id === target.targetId)?.id
          ?? 'Selected room'
      const modeLabel = target.mode === 'building' ? 'Building outage' : target.mode === 'lab' ? 'Lab outage' : 'Room outage'
      const nextRunId = Math.max(0, ...history.map((item) => item.id)) + 1
      const run: SimulationRun = {
        ...target,
        id: nextRunId,
        label: `${modeLabel} · ${targetName}`,
        result: simulationResult,
      }
      setResult(run)
      setHistory((previous) => [run, ...previous].slice(0, 3))
      setSelection(target)
      setCameraResetToken((token) => token + 1)
    } catch (cause) {
      if (requestGeneration !== resetGeneration.current) return
      setSimulationError(cause instanceof Error ? cause.message : 'The target could not be simulated right now.')
    } finally {
      setRunning(false)
    }
  }

  const selectHistoryRun = (run: SimulationRun) => {
    const targetStillExists = run.mode === 'building'
      ? data.buildings.some((building) => building.id === run.targetId
        && data.schedule.some((entry) => data.rooms.some((room) =>
          room.id === entry.room_id && building.source_building_ids.includes(room.building_id),
        )))
      : data.rooms.some((room) => room.id === run.targetId
        && (run.mode !== 'lab' || room.type === 'lab')
        && data.schedule.some((entry) => entry.room_id === room.id))
    if (!targetStillExists) {
      setResult(null)
      setSelection(getDefaultSelection(data.rooms, data.schedule))
      setSimulationError('The selected run target is no longer available.')
      return
    }
    setResult(run)
    setSelection({ mode: run.mode, targetId: run.targetId })
    setSimulationError(null)
    setCameraResetToken((token) => token + 1)
  }

  const resetSimulation = () => {
    resetWorkspace()
    setSimulationError(null)
    setCameraResetToken((token) => token + 1)
  }

  const previewRoomIds = getPreviewRoomIds(selection, data.rooms, data.buildings, data.schedule)

  return (
    <RoutePageFrame title="Simulation" kicker="SIMULATION">
      <section className="simulation-workspace" aria-busy={loading}>
        <div className="simulation-control-panel">
          {loading ? (
            <div className="simulation-page-state"><span className="loader" />Loading simulation data</div>
          ) : loadError ? (
            <div className="simulation-page-state simulation-page-state--error" role="alert">{loadError}</div>
          ) : data.rooms.length === 0 ? (
            <div className="simulation-page-state">No rooms are available for simulation.</div>
          ) : (
            <>
              <div className="simulation-page-toolbar">
                <span>Plan room and building outages</span>
                <button className="scene-reset-button" type="button" onClick={resetSimulation} title="Reset simulation" aria-label="Reset simulation"><RotateCcw size={14} /></button>
              </div>
              <WhatIfPanel
                rooms={data.rooms}
                buildings={data.buildings}
                schedule={data.schedule}
                selection={selection}
                onSelectionChange={setSelection}
                result={result}
                history={history}
                onSelectHistory={selectHistoryRun}
                running={running}
                error={simulationError}
                onRun={runSimulation}
              />
            </>
          )}
        </div>
        <div className="scene-frame simulation-scene-frame">
          <div className="scene-canvas">
            <CampusScene
              cameraResetToken={cameraResetToken}
              viewMode="campus"
              buildings={data.buildings}
              rooms={data.rooms}
              schedule={data.schedule}
              floorLayouts={data.floorLayouts}
              selectedFloor={null}
              statuses={data.statuses}
              selectedBuildingId={selectedBuildingId}
              selectedRoomId={null}
              unavailableRoomIds={unavailableRoomIds}
              previewRoomIds={result ? [] : previewRoomIds}
              reallocatedRoomIds={reallocatedRoomIds}
              routes={routes}
              onSelectBuilding={setSelectedBuildingId}
              onSelectFloor={() => undefined}
              onSelectRoom={() => undefined}
            />
            {loading && <div className="scene-message"><span className="loader" />Syncing campus model</div>}
            {!loading && loadError && <div className="scene-message scene-message--error">{loadError}</div>}
            {!loading && !loadError && data.rooms.length === 0 && <div className="scene-message">No rooms are available for this campus.</div>}
            <div className="scene-overlay scene-overlay--left">
              <div className="scene-legend">
                {(Object.entries(STATUS_COLORS) as Array<[RoomStatus, string]>).map(([status, color]) => <span key={status}><i style={{ backgroundColor: color }} />{status}</span>)}
              </div>
            </div>
            <div className="scene-overlay scene-overlay--right"><span className="north-indicator">N <b>↑</b></span></div>
            {result && (
              <div className="outage-toast"><span className="outage-pulse" />OUTAGE LAYER <strong>{result.result.unavailable_room_ids.length} {result.result.unavailable_room_ids.length === 1 ? 'room' : 'rooms'}</strong></div>
            )}
          </div>
          <div className="scene-footer">
            <div className="scene-selection"><span className="selection-square" />{result?.label ?? 'Simulation preview'}<span className="scene-footer-separator">/</span>NORTH DISTRICT</div>
            <div className="scene-footer-right"><span>{data.rooms.length} ROOMS</span><span>{data.buildings.length} BUILDINGS</span></div>
          </div>
        </div>
      </section>
    </RoutePageFrame>
  )
}
