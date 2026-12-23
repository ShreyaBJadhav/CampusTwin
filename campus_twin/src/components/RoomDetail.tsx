import { Flag, MapPin, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { calculate_utilization } from '../api/campusApi'
import { STATUS_COLORS } from '../constants/status'
import type { CampusBuilding, Room, RoomStatus, RoomUtilization } from '../types/campus'
import { StatusBadge } from './StatusBadge'

interface RoomDetailProps {
  building: CampusBuilding | null
  rooms: Room[]
  statuses: Record<string, RoomStatus>
  selectedRoom: RoomUtilization | null
  buildingName?: string
  floorNumber?: number | null
  onSelectRoom: (roomId: string) => void
  onUpdateOccupancy: (roomId: string, occupancy: number) => Promise<void>
  loading: boolean
  error: string | null
}

export function RoomDetail({ building, rooms, statuses, selectedRoom, buildingName, floorNumber, onSelectRoom, onUpdateOccupancy, loading, error }: RoomDetailProps) {
  const [occupancyInput, setOccupancyInput] = useState('')
  const [occupancyError, setOccupancyError] = useState<string | null>(null)
  const [occupancySuccess, setOccupancySuccess] = useState<string | null>(null)
  const [updatingOccupancy, setUpdatingOccupancy] = useState(false)

  useEffect(() => {
    setOccupancyInput(selectedRoom ? String(selectedRoom.occupancy) : '')
    setOccupancyError(null)
  }, [selectedRoom?.id, selectedRoom?.occupancy])

  useEffect(() => {
    setOccupancySuccess(null)
  }, [selectedRoom?.id])

  if (loading) return <div className="panel-state"><span className="loader" />Loading room data</div>
  if (error) return <div className="panel-state panel-state--error">{error}</div>

  const buildingRooms = building ? rooms.filter((room) => building.source_building_ids.includes(room.building_id)) : []
  const roomsByFloor = new Map<number | null, Room[]>()
  for (const room of buildingRooms) {
    const floorRooms = roomsByFloor.get(room.floor ?? null) ?? []
    floorRooms.push(room)
    roomsByFloor.set(room.floor ?? null, floorRooms)
  }
  const roomGroups = [...roomsByFloor].sort(([left], [right]) => {
    if (left == null) return 1
    if (right == null) return -1
    return left - right
  })
  const numericOccupancy = Number(occupancyInput)
  const exceedsCapacity = occupancyInput.trim() !== '' && Number.isFinite(numericOccupancy) && numericOccupancy > (selectedRoom?.capacity ?? 0)
  const negativeOccupancy = occupancyInput.trim() !== '' && Number.isFinite(numericOccupancy) && numericOccupancy < 0

  const saveOccupancy = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedRoom || occupancyInput.trim() === '') {
      setOccupancyError('Enter an occupancy value.')
      return
    }

    const occupancy = Number(occupancyInput)
    if (!Number.isInteger(occupancy)) {
      setOccupancyError('Occupancy must be a whole number.')
      return
    }

    setUpdatingOccupancy(true)
    setOccupancyError(null)
    setOccupancySuccess(null)
    try {
      await onUpdateOccupancy(selectedRoom.id, occupancy)
      setOccupancySuccess('Occupancy updated.')
    } catch (cause) {
      setOccupancyError(cause instanceof Error ? cause.message : 'Unable to update room occupancy.')
    } finally {
      setUpdatingOccupancy(false)
    }
  }

  return (
    <div className="room-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Selected building</p>
          <h2>{building?.name ?? 'Choose a building'}</h2>
        </div>
        {building && <span className="building-code">{building.id}</span>}
      </div>

      {buildingRooms.length === 0 ? (
        <div className="empty-state"><MapPin size={20} /><span>Select a campus building to inspect its rooms.</span></div>
      ) : (
        <>
          <div className="room-list" aria-label={`Rooms in ${building?.name}`}>
            {roomGroups.map(([floor, floorRooms]) => (
              <section className="room-floor-group" key={floor ?? 'unspecified'}>
                {floorNumber == null && <h3 className="room-floor-group__heading">{floor == null ? 'Floor not specified' : `Floor ${floor}`}</h3>}
                {floorRooms.map((room) => {
                  const active = selectedRoom?.id === room.id
                  const status = active ? selectedRoom.status : statuses[room.id]
                  const utilization = active ? selectedRoom.percentage : calculate_utilization(room).percentage
                  return (
                    <button key={room.id} type="button" className={`room-list-row${active ? ' is-active' : ''}`} onClick={() => onSelectRoom(room.id)}>
                      <span className="room-list-row__marker" style={{ backgroundColor: status ? STATUS_COLORS[status] : '#687975' }} />
                      <span className="room-list-row__name"><strong>{room.name ?? room.id}</strong><small>{room.type}</small></span>
                      <span className="room-list-row__occupancy">{utilization.toFixed(1)}%</span>
                    </button>
                  )
                })}
              </section>
            ))}
          </div>

          {selectedRoom ? (
            <section className="room-inspector" aria-label="Room details">
              <div className="room-inspector__top">
                <div><p className="eyebrow">Room detail</p><h3>{selectedRoom.name ?? selectedRoom.id}</h3></div>
                <StatusBadge status={selectedRoom.status} />
              </div>
              <dl className="room-metrics">
                <div><dt>Type</dt><dd>{selectedRoom.type}</dd></div>
                <div><dt>Building</dt><dd>{buildingName ?? building?.name ?? selectedRoom.building_id}</dd></div>
                {floorNumber != null && <div><dt>Floor</dt><dd>{floorNumber}</dd></div>}
                <div><dt>Capacity</dt><dd>{selectedRoom.capacity} <small>seats</small></dd></div>
                <div><dt>Occupancy</dt><dd><Users size={14} />{selectedRoom.occupancy}</dd></div>
                <div><dt>Available</dt><dd>{Math.max(0, selectedRoom.capacity - selectedRoom.occupancy)}<small>seats</small></dd></div>
                <div><dt>Utilization</dt><dd>{selectedRoom.percentage.toFixed(1)}<small>%</small></dd></div>
              </dl>
              <form className="occupancy-update" onSubmit={(event) => void saveOccupancy(event)}>
                <label htmlFor="room-occupancy">Update occupancy</label>
                <div>
                  <input id="room-occupancy" type="number" step="1" value={occupancyInput} onChange={(event) => { setOccupancyInput(event.target.value); setOccupancyError(null); setOccupancySuccess(null) }} disabled={updatingOccupancy} />
                  <button type="submit" disabled={updatingOccupancy || negativeOccupancy}>{updatingOccupancy ? 'Saving…' : 'Save'}</button>
                </div>
                {occupancyError && <p role="alert">{occupancyError}</p>}
                {exceedsCapacity && <p className="occupancy-update__warning" role="status">This exceeds the room capacity of {selectedRoom?.capacity}.</p>}
                {occupancySuccess && <p className="occupancy-update__success" role="status">{occupancySuccess}</p>}
              </form>
              {selectedRoom.warning && (
                <div className="capacity-warning"><Flag size={15} fill="currentColor" /><span>{selectedRoom.warning}</span></div>
              )}
            </section>
          ) : (
            <div className="empty-state empty-state--compact">Select a room above to view its live detail.</div>
          )}
        </>
      )}
    </div>
  )
}
