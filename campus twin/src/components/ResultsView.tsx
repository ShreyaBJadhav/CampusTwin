import type { ScheduleEntry, SimulationRun } from '../types/campus'

interface ResultsViewProps {
  run: SimulationRun | null
  schedule: ScheduleEntry[]
}

export function ResultsView({ run, schedule }: ResultsViewProps) {
  if (!run) {
    return <div className="simulation-empty">Choose a target to preview the impact, then run a simulation.</div>
  }

  const { result } = run
  const scheduleByClass = new Map(schedule.map((entry) => [entry.class_id, entry]))
  const failedByClass = new Map(result.failed.map((item) => [item.class_id, item]))
  const reallocatedByClass = new Map(result.reallocated.map((item) => [item.class_id, item]))
  const classIds = [...result.reallocated.map((item) => item.class_id), ...result.failed.map((item) => item.class_id)]
  const affectedEntries = classIds.flatMap((id) => {
    const entry = scheduleByClass.get(id)
    return entry ? [entry] : []
  })
  const studentsAffected = result.impact?.students_affected ?? affectedEntries.reduce((total, entry) => total + entry.student_count, 0)
  const studentsReallocated = result.impact?.students_reallocated ?? result.reallocated.reduce((total, item) => total + (scheduleByClass.get(item.class_id)?.student_count ?? 0), 0)
  const studentsUnplaced = result.impact?.students_unplaced ?? result.failed.reduce((total, item) => total + (scheduleByClass.get(item.class_id)?.student_count ?? 0), 0)
  const rate = result.impact?.reallocation_rate ?? (studentsAffected === 0 ? 1 : studentsReallocated / studentsAffected)
  const ratePercent = Math.min(100, Math.max(0, rate * 100))
  const failedStudents = studentsUnplaced

  return (
    <section className="simulation-result" aria-live="polite">
      <div className={`simulation-outcome${failedStudents > 0 ? ' is-failed' : ' is-success'}`}>
        <strong>{failedStudents > 0 ? `${failedStudents} of ${studentsAffected} students could not be placed` : `All ${studentsAffected} students placed`}</strong>
      </div>

      <div className="simulation-stat-grid" aria-label="Simulation impact">
        <div><span>Affected</span><strong>{studentsAffected}</strong></div>
        <div><span>Reallocated</span><strong>{studentsReallocated}</strong></div>
        <div><span>Unplaced</span><strong>{studentsUnplaced}</strong></div>
        <div><span>Rate</span><strong>{ratePercent.toFixed(1)}%</strong></div>
      </div>
      <div className="simulation-progress" role="progressbar" aria-label="Reallocation rate" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratePercent)}>
        <span style={{ width: `${ratePercent}%` }} />
      </div>

      {classIds.length === 0 ? (
        <div className="simulation-empty simulation-empty--compact">No scheduled classes were affected by this outage.</div>
      ) : (
        <div className="simulation-table-wrap">
          <table className="simulation-table">
            <thead>
              <tr><th>Class</th><th>Students</th><th>From</th><th>To</th></tr>
            </thead>
            <tbody>
              {classIds.map((classId) => {
                const entry = scheduleByClass.get(classId)
                const failed = failedByClass.get(classId)
                const allocation = reallocatedByClass.get(classId)
                const detail = failed?.detail?.toLowerCase() === 'all fitting rooms taken'
                  ? 'All rooms with enough capacity were already allocated.'
                  : failed?.detail
                const reason = failed
                  ? `No suitable room was available${detail ? ` — ${detail}` : '.'}`
                  : null
                return (
                  <tr key={classId} className={failed ? 'is-failed' : ''}>
                    <td>{classId}{reason && <small>{reason}</small>}</td>
                    <td>{entry?.student_count ?? 0}</td>
                    <td>{entry?.room_id ?? '—'}</td>
                    <td>{allocation?.new_room_id ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
