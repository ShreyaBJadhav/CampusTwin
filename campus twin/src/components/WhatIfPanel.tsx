import { CircleHelp, Play, Radio } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CampusBuilding, Room, ScheduleEntry, SimulationMode, SimulationRun, SimulationSelection } from '../types/campus'
import { ResultsView } from './ResultsView'

interface WhatIfPanelProps {
  rooms: Room[]
  buildings: CampusBuilding[]
  schedule: ScheduleEntry[]
  selection: SimulationSelection
  onSelectionChange: (selection: SimulationSelection) => void
  result: SimulationRun | null
  history: SimulationRun[]
  onSelectHistory: (run: SimulationRun) => void
  running: boolean
  error: string | null
  onRun: (selection: SimulationSelection) => Promise<void>
}

function getRunRate(run: SimulationRun, schedule: ScheduleEntry[]): number {
  if (run.result.impact) return run.result.impact.reallocation_rate
  const entries = new Map(schedule.map((entry) => [entry.class_id, entry]))
  const studentsAffected = [...run.result.reallocated, ...run.result.failed]
    .reduce((total, item) => total + (entries.get(item.class_id)?.student_count ?? 0), 0)
  const studentsReallocated = run.result.reallocated
    .reduce((total, item) => total + (entries.get(item.class_id)?.student_count ?? 0), 0)
  return studentsAffected === 0 ? 1 : studentsReallocated / studentsAffected
}

function formatClassCount(classCount: number): string {
  return `${classCount} ${classCount === 1 ? 'class' : 'classes'}`
}

export function WhatIfPanel({
  rooms,
  buildings,
  schedule,
  selection,
  onSelectionChange,
  result,
  history,
  onSelectHistory,
  running,
  error,
  onRun,
}: WhatIfPanelProps) {
  const [scenarioCollapsed, setScenarioCollapsed] = useState(false)
  const scheduledRoomTotals = rooms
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

  const availableTargets = selection.mode === 'building'
    ? buildings
      .map((building) => {
        const classes = schedule.filter((entry) => rooms.some((room) =>
          room.id === entry.room_id && building.source_building_ids.includes(room.building_id),
        ))
        return {
          id: building.id,
          label: building.name,
          classCount: classes.length,
          studentCount: classes.reduce((total, entry) => total + entry.student_count, 0),
        }
      })
      .filter((target) => target.classCount > 0)
      .sort((left, right) => right.studentCount - left.studentCount || left.label.localeCompare(right.label))
    : scheduledRoomTotals
      .filter((item) => selection.mode !== 'lab' || item.room.type === 'lab')
      .map((item) => {
        const building = buildings.find((candidate) =>
          candidate.source_building_ids.includes(item.room.building_id),
        )
        return {
          id: item.room.id,
          label: item.room.name?.trim() || item.room.id,
          classCount: item.classCount,
          studentCount: item.studentCount,
          buildingName: building?.name ?? item.room.building_id,
        }
      })

  const roomGroups = new Map<string, Array<{
    id: string
    label: string
    classCount: number
    studentCount: number
    buildingName?: string
  }>>()
  if (selection.mode !== 'building') {
    for (const target of availableTargets) {
      const group = 'buildingName' in target && typeof target.buildingName === 'string'
        ? target.buildingName
        : 'Other'
      const targets = roomGroups.get(group) ?? []
      targets.push(target)
      roomGroups.set(group, targets)
    }
  }

  const highestClassroom = scheduledRoomTotals.find((item) => item.room.type === 'classroom')?.room
  const highestLab = scheduledRoomTotals.find((item) => item.room.type === 'lab')?.room
  const buildingQuickPick = buildings
    .map((building) => {
      const classes = schedule.filter((entry) => rooms.some((room) =>
        room.id === entry.room_id && building.source_building_ids.includes(room.building_id),
      ))
      return {
        building,
        studentCount: classes.reduce((total, entry) => total + entry.student_count, 0),
        classCount: classes.length,
      }
    })
    .filter((item) => item.classCount > 0)
    .sort((left, right) => right.studentCount - left.studentCount || left.building.name.localeCompare(right.building.name))[0]?.building

  const targetName = selection.mode === 'building'
    ? buildings.find((building) => building.id === selection.targetId)?.name
      ?? 'Selected building'
    : rooms.find((room) => room.id === selection.targetId)?.name
      || rooms.find((room) => room.id === selection.targetId)?.id
      || 'Selected room'
  const targetBuilding = buildings.find((building) => building.id === selection.targetId)
  const targetRoomIds = selection.mode === 'building'
    ? rooms.filter((room) => targetBuilding?.source_building_ids.includes(room.building_id)).map((room) => room.id)
    : rooms.some((room) => room.id === selection.targetId && (selection.mode !== 'lab' || room.type === 'lab'))
      ? [selection.targetId]
      : []
  const affectedClasses = schedule.filter((entry) => targetRoomIds.includes(entry.room_id))
  const affectedStudents = affectedClasses.reduce((total, entry) => total + entry.student_count, 0)

  useEffect(() => {
    if (result) setScenarioCollapsed(true)
  }, [result?.id])

  useEffect(() => {
    if (running || availableTargets.length === 0 || !selection.targetId) return
    if (!availableTargets.some((target) => target.id === selection.targetId)) {
      onSelectionChange({ mode: selection.mode, targetId: availableTargets[0].id })
    }
  }, [running, selection.mode, selection.targetId, availableTargets, onSelectionChange])

  const updateMode = (mode: SimulationMode) => {
    const targets = mode === 'building'
      ? buildings
        .map((building) => {
          const classes = schedule.filter((entry) => rooms.some((room) =>
            room.id === entry.room_id && building.source_building_ids.includes(room.building_id),
          ))
          return {
            id: building.id,
            studentCount: classes.reduce((total, entry) => total + entry.student_count, 0),
          }
        })
        .filter((target) => target.studentCount > 0)
        .sort((left, right) => right.studentCount - left.studentCount || left.id.localeCompare(right.id))
      : scheduledRoomTotals
        .filter((item) => mode !== 'lab' || item.room.type === 'lab')
        .map((item) => ({ id: item.room.id, studentCount: item.studentCount }))
    onSelectionChange({ mode, targetId: targets[0]?.id ?? '' })
  }

  const selectQuickPick = (mode: SimulationMode, targetId: string) => {
    onSelectionChange({ mode, targetId })
    setScenarioCollapsed(false)
  }

  const selectHistoryRun = (run: SimulationRun) => {
    onSelectHistory(run)
    setScenarioCollapsed(true)
  }

  return (
    <div className="whatif-panel">
      <div className="simulation-heading">
        <h2>Simulation</h2>
        <span className="simulation-mark"><Radio size={15} />Live planning</span>
      </div>

      <div className="simulation-quick-picks" aria-label="Quick picks">
        <button type="button" className={selection.mode === 'room' && selection.targetId === highestClassroom?.id ? 'is-selected' : ''} onClick={() => highestClassroom && selectQuickPick('room', highestClassroom.id)} disabled={running || !highestClassroom}>{highestClassroom?.name?.trim() || highestClassroom?.id || 'No classroom'}</button>
        <button type="button" className={selection.mode === 'building' && selection.targetId === buildingQuickPick?.id ? 'is-selected' : ''} onClick={() => buildingQuickPick && selectQuickPick('building', buildingQuickPick.id)} disabled={running || !buildingQuickPick}>{buildingQuickPick?.name || 'No building'}</button>
        <button type="button" className={selection.mode === 'lab' && selection.targetId === highestLab?.id ? 'is-selected' : ''} onClick={() => highestLab && selectQuickPick('lab', highestLab.id)} disabled={running || !highestLab}>{highestLab?.name?.trim() || highestLab?.id || 'No lab'}</button>
      </div>

      <section className={`simulation-scenario-card${result && scenarioCollapsed ? ' is-collapsed' : ''}`} aria-label="Simulation scenario">
        {result && scenarioCollapsed ? (
          <div className="simulation-collapsed-scenario">
            <span>{result.label}</span>
            <button type="button" onClick={() => setScenarioCollapsed(false)}>Edit</button>
          </div>
        ) : (
          <>
            <div className="simulation-segmented" role="group" aria-label="Outage type">
              {(['room', 'building', 'lab'] as const).map((mode) => (
                <button key={mode} type="button" aria-pressed={selection.mode === mode} className={selection.mode === mode ? 'is-active' : ''} onClick={() => updateMode(mode)} disabled={running}>
                  {mode === 'room' ? 'Room' : mode === 'building' ? 'Building' : 'Lab'}
                </button>
              ))}
            </div>
            <label className="simulation-label" htmlFor="simulation-target">Target</label>
            <select
              id="simulation-target"
              className="simulation-target"
              value={selection.targetId}
              onChange={(event) => onSelectionChange({ ...selection, targetId: event.target.value })}
              disabled={running || availableTargets.length === 0}
            >
              <option value="" disabled>{availableTargets.length === 0 ? 'No targets available' : 'Choose a target'}</option>
              {selection.mode === 'building'
                ? availableTargets.map((target) => (
                  <option key={target.id} value={target.id}>{target.label} ({formatClassCount(target.classCount)})</option>
                ))
                : [...roomGroups.entries()]
                  .sort((left, right) => left[0].localeCompare(right[0]))
                  .map(([buildingName, targets]) => (
                    <optgroup key={buildingName} label={buildingName}>
                      {[...targets]
                        .sort((left, right) => right.studentCount - left.studentCount || left.label.localeCompare(right.label))
                        .map((target) => (
                          <option key={target.id} value={target.id}>{target.label} ({formatClassCount(target.classCount)})</option>
                        ))}
                    </optgroup>
                  ))}
            </select>
            <div className="simulation-preview" aria-live="polite">
              <strong>{targetName}</strong>
              <span>{affectedClasses.length} {affectedClasses.length === 1 ? 'class' : 'classes'}, {affectedStudents} {affectedStudents === 1 ? 'student' : 'students'} affected</span>
            </div>
            <button className="run-button simulation-run-button" type="button" onClick={() => void onRun(selection)} disabled={running || !selection.targetId}>
              {running ? <span className="button-spinner" /> : <Play size={15} fill="currentColor" />}
              {running ? 'Running simulation' : 'Run simulation'}
            </button>
          </>
        )}
      </section>

      {error && <div className="simulation-error" role="alert">{error}</div>}

      <div className="simulation-results-scroll" aria-label="Simulation results">
        {running ? (
          <div className="simulation-loading" role="status"><span className="loader" />Calculating room allocations</div>
        ) : (
          <ResultsView run={result} schedule={schedule} />
        )}
      </div>

      <section className={`simulation-history${history.length === 0 ? ' is-empty' : ''}`} aria-label="Run history">
        <h3>Run history</h3>
        {history.length === 0 ? (
          <p>No runs yet</p>
        ) : (
          <div className="simulation-history-list">
            {history.map((run) => (
              <button key={run.id} type="button" className={run.id === result?.id ? 'is-active' : ''} onClick={() => selectHistoryRun(run)} aria-current={run.id === result?.id ? 'true' : undefined}>
                <span>{run.label}</span>
                <strong>{(getRunRate(run, schedule) * 100).toFixed(1)}%</strong>
              </button>
            ))}
          </div>
        )}
      </section>

      <details className="limitations-popover">
        <summary><CircleHelp size={16} /><span>Known limitations</span><span className="summary-chevron">+</span></summary>
        <div className="limitations-content">
          <p>Allocation uses total capacity, not free seats.</p>
          <p>No time slots are modeled, so double-booking protection only applies within one simulation run.</p>
        </div>
      </details>
    </div>
  )
}
