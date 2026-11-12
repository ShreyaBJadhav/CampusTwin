import { STATUS_COLORS, UTILIZATION_THRESHOLDS } from '../constants/status'
import type { RoomStatus } from '../types/campus'
import { RoutePageFrame } from './RoutePageFrame'
import { StatusBadge } from './StatusBadge'

const utilizationBands: Array<{ status: RoomStatus; range: string; detail: string }> = [
  { status: 'low', range: `Below ${UTILIZATION_THRESHOLDS.low}%`, detail: 'Less than 40% of capacity' },
  { status: 'normal', range: `${UTILIZATION_THRESHOLDS.low}% to ${UTILIZATION_THRESHOLDS.normal}%`, detail: '40% through 75%, inclusive' },
  { status: 'high', range: `Above ${UTILIZATION_THRESHOLDS.normal}% to ${UTILIZATION_THRESHOLDS.high}%`, detail: 'Over 75% through 90%, inclusive' },
  { status: 'overloaded', range: `Above ${UTILIZATION_THRESHOLDS.high}%`, detail: 'More than 90% of capacity' },
]

export function AboutPage() {
  return (
    <RoutePageFrame title="About Campus Twin" kicker="ABOUT">
      <main className="route-page-content about-page">
        <section className="about-section">
          <p className="eyebrow">How it works</p>
          <h2>Room utilization and allocation</h2>
          <p className="about-page__copy">
            Utilization is calculated as occupancy divided by capacity, multiplied by 100. The live view uses the backend's room utilization result; room status colors and badges reflect that status. When occupancy exceeds capacity, the room is marked overloaded and the backend warning is shown.
          </p>
          <p className="about-page__copy">
            In a what-if simulation, classes in an unavailable room can be moved to another room of the same type with enough capacity. The smallest sufficient room is preferred.
          </p>
        </section>

        <section className="about-section" aria-labelledby="utilization-thresholds">
          <p className="eyebrow">Utilization thresholds</p>
          <h2 id="utilization-thresholds">Four room status levels</h2>
          <div className="about-thresholds">
            {utilizationBands.map(({ status, range, detail }) => (
              <article className="about-threshold" key={status}>
                <StatusBadge status={status} />
                <strong>{range}</strong>
                <span>{detail}</span>
                <i style={{ backgroundColor: STATUS_COLORS[status] }} />
              </article>
            ))}
          </div>
        </section>

        <section className="about-section about-limitations" aria-labelledby="known-limitations">
          <p className="eyebrow">What to keep in mind</p>
          <h2 id="known-limitations">Known limitations</h2>
          <ul>
            <li>Allocation uses total capacity, not free seats.</li>
            <li>No time slots are modeled, so double-booking protection only applies within one simulation run.</li>
          </ul>
        </section>
      </main>
    </RoutePageFrame>
  )
}
