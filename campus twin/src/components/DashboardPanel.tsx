import { ArrowUpRight, DoorOpen, TriangleAlert } from 'lucide-react'
import { STATUS_COLORS, STATUS_LABELS } from '../constants/status'
import type { DashboardSummary, Room, RoomStatus, RoomUtilization } from '../types/campus'

interface DashboardPanelProps {
  summary: DashboardSummary | null
  rooms: Room[]
  utilizations: Record<string, Pick<RoomUtilization, 'percentage' | 'status' | 'warning'>>
  statuses: Record<string, RoomStatus>
  loading: boolean
  error: string | null
  onFocusRoom: (roomId: string) => void
}

const statusOrder: RoomStatus[] = ['low', 'normal', 'high', 'overloaded']

export function DashboardPanel({ summary, rooms, utilizations, statuses, loading, error, onFocusRoom }: DashboardPanelProps) {
  if (loading) return <div className="panel-state"><span className="loader" />Building campus overview</div>
  if (error) return <div className="panel-state panel-state--error">{error}</div>
  if (!summary || rooms.length === 0) return <div className="empty-state"><DoorOpen size={20} /><span>No room data is available yet.</span></div>
  if (rooms.some((room) => !utilizations[room.id] || !Number.isFinite(utilizations[room.id].percentage))) {
    return <div className="panel-state panel-state--error">Room utilization data is unavailable.</div>
  }

  const activeRoomCount = Object.values(summary.status_counts).reduce((total, count) => total + count, 0)
  const averageUtilization = rooms.length
    ? rooms.reduce((total, room) => total + utilizations[room.id].percentage, 0) / rooms.length
    : 0
  let cursor = 0
  const stops = statusOrder.map((status) => {
    const start = cursor
    cursor += activeRoomCount ? (summary.status_counts[status] / activeRoomCount) * 100 : 0
    return `${STATUS_COLORS[status]} ${start}% ${cursor}%`
  }).join(', ')
  const overloadedRooms = [...summary.overloaded_rooms].sort((left, right) => right.percentage - left.percentage)

  return (
    <div className="dashboard-panel">
      <div className="stat-grid stat-grid--compact" aria-label="Campus utilization summary">
        <article className="stat-card stat-card--compact stat-card--rooms">
          <span className="stat-card__label">Rooms</span>
          <strong>{summary.total_rooms}</strong>
        </article>
        <article className="stat-card stat-card--compact stat-card--buildings">
          <span className="stat-card__label">Buildings</span>
          <strong>{summary.total_buildings}</strong>
        </article>
        <article className="stat-card stat-card--compact stat-card--average">
          <span className="stat-card__label">Avg. util.</span>
          <strong>{averageUtilization.toFixed(1)}<small>%</small></strong>
        </article>
        <article className="stat-card stat-card--compact stat-card--overloaded">
          <span className="stat-card__label">Overloaded</span>
          <strong>{summary.overloaded_rooms.length}</strong>
        </article>
      </div>

      <section className="panel-section utilization-section">
        <div className="section-title"><div><p className="eyebrow">Room status</p><h3>Utilization spread</h3></div><span className="section-count">{activeRoomCount} rooms</span></div>
        <div className="chart-row">
          <div className="donut-chart" style={{ background: `conic-gradient(${activeRoomCount ? stops : '#34413e 0% 100%'})` }} role="img" aria-label="Distribution of room utilization statuses">
            <div className="donut-chart__hole"><strong>{activeRoomCount}</strong><span>rooms</span></div>
          </div>
          <div className="status-legend">
            {statusOrder.map((status) => (
              <div className="status-legend__row" key={status}>
                <span className="status-legend__swatch" style={{ background: STATUS_COLORS[status] }} />
                <span>{STATUS_LABELS[status]}</span>
                <strong>{summary.status_counts[status]}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="panel-section overloaded-section">
        <div className="section-title"><div><p className="eyebrow">Attention required</p><h3>Overloaded rooms</h3></div><span className="section-count section-count--alert">{summary.overloaded_rooms.length}</span></div>
        {overloadedRooms.length === 0 ? (
          <div className="inline-empty">All rooms are within the monitored range.</div>
        ) : (
          <div className="overloaded-list">
            {overloadedRooms.map((room) => (
              <button className="overloaded-row" key={room.id} type="button" onClick={() => onFocusRoom(room.id)}>
                <span className="overloaded-row__alert" style={{ color: STATUS_COLORS[statuses[room.id] ?? room.status] }}><TriangleAlert size={16} /></span>
                <span className="overloaded-row__details"><strong>{room.id}</strong><small>{room.building_id}</small></span>
                <span className="overloaded-row__value">{room.percentage.toFixed(1)}%<ArrowUpRight size={14} /></span>
              </button>
            ))}
          </div>
        )}
      </section>

    </div>
  )
}
