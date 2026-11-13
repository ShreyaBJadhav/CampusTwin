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
  const availableTargets = selection.mode === 'building'
    ? buildings.map((building) => ({ id: building.id, label: building.name }))
    : rooms
      .filter((room) => selection.mode !== 'lab' || room.type === 'lab')
      .map((room) => ({ id: room.id, label: room.id }))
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

  const updateMode = (mode: SimulationMode) => {
    const firstTarget = (mode === 'building'
      ? buildings
      : rooms.filter((room) => mode !== 'lab' || room.type === 'lab'))[0]
    onSelectionChange({ mode, targetId: firstTarget?.id ?? '' })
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
        <button type="button" className={selection.mode === 'room' && selection.targetId === 'classroom-101' ? 'is-selected' : ''} onClick={() => selectQuickPick('room', 'classroom-101')} disabled={running || !rooms.some((room) => room.id === 'classroom-101')}>classroom-101</button>
        <button type="button" className={selection.mode === 'building' && selection.targetId === 'academic-east' ? 'is-selected' : ''} onClick={() => selectQuickPick('building', 'academic-east')} disabled={running || !buildings.some((building) => building.id === 'academic-east')}>Academic Block</button>
        <button type="button" className={selection.mode === 'lab' && selection.targetId === 'lab-203' ? 'is-selected' : ''} onClick={() => selectQuickPick('lab', 'lab-203')} disabled={running || !rooms.some((room) => room.id === 'lab-203')}>lab-203</button>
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
              {availableTargets.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}
            </select>
            <div className="simulation-preview" aria-live="polite">
              {affectedClasses.length} {affectedClasses.length === 1 ? 'class' : 'classes'}, {affectedStudents} {affectedStudents === 1 ? 'student' : 'students'} affected
            </div>
            <button className="run-button simulation-run-button" type="button" onClick={() => void onRun(selection)} disabled={running || !selection.targetId}>
              {running ? <span className="button-spinner" /> : <Play size={15} fill="currentColor" />}
              {running ? 'Running simulation' : 'Run simulation'}
            </button>
          </>
        )}
      </section>

      {error && <div className="simulation-error" role="alert">We couldn't complete the simulation. {error}</div>}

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
