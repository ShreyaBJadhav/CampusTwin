import { useEffect, useMemo, useState } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import { getBuildings, getRooms, getUtilization, updateRoomOccupancy } from '../api/campusApi'
import { STATUS_LABELS } from '../constants/status'
import type { CampusBuilding, Room, RoomStatus, RoomUtilization } from '../types/campus'
import { RoutePageFrame } from './RoutePageFrame'
import { StatusBadge } from './StatusBadge'

type RoomTypeFilter = 'all' | Room['type']
type RoomStatusFilter = 'all' | RoomStatus

async function loadRoomDirectory() {
  const [rooms, buildings] = await Promise.all([getRooms(), getBuildings()])
  const utilizationEntries = await Promise.all(
    rooms.map(async (room) => [room.id, await getUtilization(room.id)] as const),
  )
  return {
    rooms,
    buildings,
    utilizations: Object.fromEntries(utilizationEntries) as Record<
      string,
      Pick<RoomUtilization, 'percentage' | 'status' | 'warning'>
    >,
  }
}

export function RoomsPage() {
  const [rooms, setRooms] = useState<Room[]>([])
  const [buildings, setBuildings] = useState<CampusBuilding[]>([])
  const [utilizations, setUtilizations] = useState<
    Record<string, Pick<RoomUtilization, 'percentage' | 'status' | 'warning'>>
  >({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<RoomTypeFilter>('all')
  const [statusFilter, setStatusFilter] = useState<RoomStatusFilter>('all')
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null)
  const [occupancyInput, setOccupancyInput] = useState('')
  const [savingRoomId, setSavingRoomId] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)

  const refresh = async () => {
    const data = await loadRoomDirectory()
    setRooms(data.rooms)
    setBuildings(data.buildings)
    setUtilizations(data.utilizations)
  }

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const data = await loadRoomDirectory()
        if (!active) return
        setRooms(data.rooms)
        setBuildings(data.buildings)
        setUtilizations(data.utilizations)
      } catch (cause) {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load rooms.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [])

  const buildingNameById = useMemo(() => {
    const names = new Map<string, string>()
    for (const building of buildings) {
      for (const sourceId of building.source_building_ids) names.set(sourceId, building.name)
    }
    return names
  }, [buildings])

  const filteredRooms = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rooms.filter((room) => {
      const buildingName = buildingNameById.get(room.building_id) ?? room.building_id
      const matchesSearch = !query
        || room.id.toLowerCase().includes(query)
        || buildingName.toLowerCase().includes(query)
        || room.building_id.toLowerCase().includes(query)
      const matchesType = typeFilter === 'all' || room.type === typeFilter
      const matchesStatus = statusFilter === 'all' || utilizations[room.id]?.status === statusFilter
      return matchesSearch && matchesType && matchesStatus
    })
  }, [buildingNameById, rooms, search, statusFilter, typeFilter, utilizations])

  const numericOccupancy = Number(occupancyInput)
  const validOccupancy = occupancyInput.trim() !== '' && Number.isInteger(numericOccupancy) && numericOccupancy >= 0

  const beginEdit = (room: Room) => {
    setEditingRoomId(room.id)
    setOccupancyInput(String(room.occupancy))
    setSaveError(null)
    setSaveSuccess(null)
  }

  const saveOccupancy = async (room: Room) => {
    if (!validOccupancy) return
    setSavingRoomId(room.id)
    setSaveError(null)
    setSaveSuccess(null)
    try {
      await updateRoomOccupancy(room.id, numericOccupancy)
      await refresh()
      setEditingRoomId(null)
      setSaveSuccess(`Occupancy updated for ${room.id}.`)
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Unable to update room occupancy.')
    } finally {
      setSavingRoomId(null)
    }
  }

  return (
    <RoutePageFrame title="Room directory" kicker="ROOMS">
      <main className="route-page-content rooms-page">
        <div className="rooms-page__heading">
          <div>
            <p className="eyebrow">Campus inventory</p>
            <h2>All rooms</h2>
          </div>
          <span className="rooms-page__count">{filteredRooms.length} rooms</span>
        </div>

        <div className="rooms-page__filters">
          <label>
            <span>Search rooms</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Room or building"
            />
          </label>
          <label>
            <span>Type</span>
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as RoomTypeFilter)}>
              <option value="all">All types</option>
              <option value="classroom">Classroom</option>
              <option value="lab">Lab</option>
              <option value="library">Library</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <label>
            <span>Status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as RoomStatusFilter)}>
              <option value="all">All statuses</option>
              {(Object.keys(STATUS_LABELS) as RoomStatus[]).map((status) => (
                <option key={status} value={status}>{STATUS_LABELS[status]}</option>
              ))}
            </select>
          </label>
        </div>

        {loadError && <p className="rooms-page__message rooms-page__message--error" role="alert">{loadError}</p>}
        {saveError && <p className="rooms-page__message rooms-page__message--error" role="alert">{saveError}</p>}
        {saveSuccess && <p className="rooms-page__message rooms-page__message--success" role="status">{saveSuccess}</p>}

        {loading ? (
          <div className="rooms-page__state"><span className="loader" />Loading rooms…</div>
        ) : loadError ? null : filteredRooms.length === 0 ? (
          <div className="rooms-page__state">No rooms match the selected filters.</div>
        ) : (
          <div className="rooms-table-wrap">
            <table className="rooms-table">
              <thead>
                <tr>
                  <th scope="col">Room</th>
                  <th scope="col">Building</th>
                  <th scope="col">Type</th>
                  <th scope="col">Capacity</th>
                  <th scope="col">Occupancy</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRooms.map((room) => {
                  const status = utilizations[room.id]?.status
                  const isEditing = editingRoomId === room.id
                  const isSaving = savingRoomId === room.id
                  return (
                    <tr key={room.id}>
                      <th scope="row">{room.id}</th>
                      <td>{buildingNameById.get(room.building_id) ?? room.building_id}</td>
                      <td className="rooms-table__type">{room.type}</td>
                      <td>{room.capacity}</td>
                      <td>
                        {isEditing ? (
                          <form
                            className="rooms-table__edit"
                            onSubmit={(event) => {
                              event.preventDefault()
                              void saveOccupancy(room)
                            }}
                          >
                            <input
                              aria-label={`Occupancy for ${room.id}`}
                              type="number"
                              min="0"
                              step="1"
                              value={occupancyInput}
                              onChange={(event) => {
                                setOccupancyInput(event.target.value)
                                setSaveError(null)
                              }}
                            />
                            <button type="submit" aria-label={`Save occupancy for ${room.id}`} disabled={!validOccupancy || isSaving}>
                              <Check size={15} />
                            </button>
                            <button type="button" aria-label={`Cancel editing ${room.id}`} disabled={isSaving} onClick={() => setEditingRoomId(null)}>
                              <X size={15} />
                            </button>
                          </form>
                        ) : (
                          <span className="rooms-table__occupancy">
                            {room.occupancy}
                            <button type="button" aria-label={`Edit occupancy for ${room.id}`} onClick={() => beginEdit(room)}>
                              <Pencil size={14} />
                            </button>
                          </span>
                        )}
                      </td>
                      <td>{status ? <StatusBadge status={status} /> : <span className="rooms-table__status-loading">Loading status</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </RoutePageFrame>
  )
}
