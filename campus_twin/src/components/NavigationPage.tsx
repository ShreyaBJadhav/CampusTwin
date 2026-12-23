import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownUp, ChevronDown, ChevronUp, MapPin, Pause, Play, RotateCcw, Search } from 'lucide-react'
import { getBuildings, getFloorLayouts, getNavigationGraph, getNavigationRoute, getRooms, getSchedule, getUtilization } from '../api/campusApi'
import type { CampusBuilding, FloorLayout, NavigationGraph, NavigationNode, NavigationRoute, Room, RoomStatus, ScheduleEntry } from '../types/campus'
import { NavigationScene } from './NavigationScene'
import { RoutePageFrame } from './RoutePageFrame'
import { StatusBadge } from './StatusBadge'

interface LocationChoice {
  id: string
  label: string
  searchText: string
  buildingName?: string
  studentCount?: number
  classCount?: number
}

interface CameraInsets {
  left: number
  right: number
  top: number
  bottom: number
}

const EMPTY_CAMERA_INSETS: CameraInsets = { left: 0, right: 0, top: 0, bottom: 0 }

function LocationAutocomplete({ label, placeholder, choices, selectedId, onSelect, groupByBuilding = false }: {
  label: string
  placeholder: string
  choices: LocationChoice[]
  selectedId: string
  onSelect: (id: string) => void
  groupByBuilding?: boolean
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const selectedChoice = choices.find((choice) => choice.id === selectedId)

  useEffect(() => {
    setQuery(selectedChoice?.label ?? '')
  }, [selectedChoice?.label])

  const matches = choices.filter((choice) =>
    `${choice.label} ${choice.searchText}`.toLowerCase().includes(query.trim().toLowerCase()),
  ).slice(0, 8)
  const groupedMatches = useMemo(() => {
    const groups = new Map<string, LocationChoice[]>()
    for (const choice of matches) {
      const group = choice.buildingName ?? 'Other'
      groups.set(group, [...(groups.get(group) ?? []), choice])
    }
    return [...groups].map(([name, groupChoices]) => ({ name, choices: groupChoices }))
  }, [matches])

  const renderChoice = (choice: LocationChoice) => (
    <button
      key={choice.id}
      type="button"
      role="option"
      aria-selected={choice.id === selectedId}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        onSelect(choice.id)
        setQuery(choice.label)
        setOpen(false)
      }}
    >
      <span>{choice.classCount != null ? `${choice.label} (${choice.classCount} classes)` : choice.label}</span>
      <small>{choice.studentCount != null ? `${choice.studentCount.toLocaleString()} students` : choice.id}</small>
    </button>
  )

  return (
    <label className="navigation-field">
      <span>{label}</span>
      <div className="navigation-autocomplete">
        <Search size={15} aria-hidden="true" />
        <input
          type="text"
          value={query}
          placeholder={placeholder}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && matches.length > 0}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value)
            onSelect('')
            setOpen(true)
          }}
          onBlur={() => setOpen(false)}
        />
        {open && matches.length > 0 && (
          <div className="navigation-suggestions" role="listbox" aria-label={`${label} suggestions`}>
            {groupByBuilding
              ? groupedMatches.map((group) => (
                <div key={group.name} role="group" aria-label={group.name} className="navigation-suggestion-group">
                  <strong>{group.name}</strong>
                  {group.choices.map(renderChoice)}
                </div>
              ))
              : matches.map(renderChoice)}
          </div>
        )}
      </div>
    </label>
  )
}

function createChoices(nodes: NavigationNode[], buildings: CampusBuilding[], includeAllNodes: boolean): LocationChoice[] {
  return nodes.flatMap((node) => {
    if (!includeAllNodes && node.type !== 'room' && node.type !== 'entrance') return []
    const building = node.building_id
      ? buildings.find((item) => item.source_building_ids.includes(node.building_id!))
      : undefined
    const label = node.type === 'entrance'
      ? `${building?.name ?? node.name.replace(/ Entrance$/, '')} · Building entrance`
      : node.type === 'room'
        ? node.name
        : node.name
    return [{
      id: node.id,
      label,
      searchText: `${node.name} ${node.id} ${building?.name ?? ''}`,
    }]
  })
}

function makeChoices(nodes: NavigationNode[], buildings: CampusBuilding[], includeAllNodes: boolean): LocationChoice[] {
  return createChoices(nodes, buildings, includeAllNodes)
}

function getScheduledTargets(
  nodes: NavigationNode[],
  rooms: Room[],
  buildings: CampusBuilding[],
  schedule: ScheduleEntry[],
): { choices: LocationChoice[]; quickPicks: Array<{ id: string; label: string; kind: 'classroom' | 'building' | 'lab' }> } {
  const roomsById = new Map(rooms.map((room) => [room.id, room]))
  const roomNodes = new Map(nodes.filter((node) => node.type === 'room').map((node) => [node.id, node]))
  const entranceNodes = nodes.filter((node) => node.type === 'entrance')
  const totalsByRoom = new Map<string, { studentCount: number; classCount: number }>()

  for (const entry of schedule) {
    const total = totalsByRoom.get(entry.room_id) ?? { studentCount: 0, classCount: 0 }
    total.studentCount += entry.student_count
    total.classCount += 1
    totalsByRoom.set(entry.room_id, total)
  }

  const scheduledRooms = [...totalsByRoom].flatMap(([roomId, totals]) => {
    const room = roomsById.get(roomId)
    if (!room) return []
    const building = buildings.find((item) => item.source_building_ids.includes(room.building_id))
    return [{
      room,
      buildingName: building?.name ?? room.building_id,
      studentCount: totals.studentCount,
      classCount: totals.classCount,
      roomType: room.type,
      buildingId: room.building_id,
    }]
  })
  const roomChoices = scheduledRooms.flatMap((scheduledRoom) => {
    const roomNode = roomNodes.get(scheduledRoom.room.id)
    if (!roomNode) return []
    return [{
      id: roomNode.id,
      label: scheduledRoom.room.name?.trim() || roomNode.name,
      searchText: `${roomNode.name} ${scheduledRoom.room.id} ${scheduledRoom.buildingName}`,
      buildingName: scheduledRoom.buildingName,
      studentCount: scheduledRoom.studentCount,
      classCount: scheduledRoom.classCount,
      roomType: scheduledRoom.roomType,
      buildingId: scheduledRoom.buildingId,
    }]
  })

  const buildingChoices = buildings.flatMap((building) => {
    const buildingRooms = scheduledRooms.filter((choice) => building.source_building_ids.includes(choice.buildingId))
    if (buildingRooms.length === 0) return []
    const entrance = entranceNodes.find((node) =>
      node.building_id != null && building.source_building_ids.includes(node.building_id),
    )
    if (!entrance) return []
    return [{
      id: entrance.id,
      label: building.name,
      searchText: `${building.name} ${entrance.name} ${entrance.id}`,
      buildingName: building.name,
      studentCount: buildingRooms.reduce((total, choice) => total + choice.studentCount, 0),
      classCount: buildingRooms.reduce((total, choice) => total + choice.classCount, 0),
      roomType: null,
      buildingId: building.source_building_ids[0] ?? '',
    }]
  })

  const groupTotals = new Map<string, number>()
  for (const choice of [...roomChoices, ...buildingChoices]) {
    const buildingTotal = scheduledRooms
      .filter((room) => room.buildingName === choice.buildingName)
      .reduce((total, room) => total + room.studentCount, 0)
    groupTotals.set(choice.buildingName, buildingTotal)
  }
  const choices = [...roomChoices, ...buildingChoices]
    .sort((left, right) =>
      (groupTotals.get(right.buildingName) ?? 0) - (groupTotals.get(left.buildingName) ?? 0)
      || right.studentCount - left.studentCount
      || left.label.localeCompare(right.label),
    )
    .map(({ id, label, searchText, buildingName, studentCount, classCount }) => ({
      id,
      label,
      searchText,
      buildingName,
      studentCount,
      classCount,
    }))

  const classroom = roomChoices
    .filter((choice) => choice.roomType === 'classroom')
    .sort((left, right) => right.studentCount - left.studentCount || left.label.localeCompare(right.label))[0]
  const buildingPick = buildingChoices
    .sort((left, right) => right.studentCount - left.studentCount || left.label.localeCompare(right.label))[0]
  const lab = roomChoices
    .filter((choice) => choice.roomType === 'lab')
    .sort((left, right) => right.studentCount - left.studentCount || left.label.localeCompare(right.label))[0]
  const quickPicks = [
    classroom ? { id: classroom.id, label: classroom.label, kind: 'classroom' as const } : null,
    buildingPick ? { id: buildingPick.id, label: buildingPick.label, kind: 'building' as const } : null,
    lab ? { id: lab.id, label: lab.label, kind: 'lab' as const } : null,
  ].filter((pick): pick is { id: string; label: string; kind: 'classroom' | 'building' | 'lab' } => pick !== null)

  return { choices, quickPicks }
}

export function NavigationPage() {
  const workspaceRef = useRef<HTMLElement>(null)
  const searchCardRef = useRef<HTMLElement>(null)
  const routeSummaryRef = useRef<HTMLElement>(null)
  const stepsDrawerRef = useRef<HTMLElement>(null)
  const [graph, setGraph] = useState<NavigationGraph | null>(null)
  const [buildings, setBuildings] = useState<CampusBuilding[]>([])
  const [rooms, setRooms] = useState<Room[]>([])
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([])
  const [roomStatuses, setRoomStatuses] = useState<Record<string, RoomStatus>>({})
  const [floorLayouts, setFloorLayouts] = useState<FloorLayout[]>([])
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [avoidStairs, setAvoidStairs] = useState(false)
  const [route, setRoute] = useState<NavigationRoute | null>(null)
  const [searchCollapsed, setSearchCollapsed] = useState(false)
  const [stepsOpen, setStepsOpen] = useState(true)
  const [isPlaying, setIsPlaying] = useState(false)
  const [playbackComplete, setPlaybackComplete] = useState(false)
  const [playbackSpeed, setPlaybackSpeed] = useState(1)
  const [restartToken, setRestartToken] = useState(0)
  const [cameraResetToken, setCameraResetToken] = useState(0)
  const [cameraInsets, setCameraInsets] = useState<CameraInsets>(EMPTY_CAMERA_INSETS)
  const [activeStep, setActiveStep] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [requestingRoute, setRequestingRoute] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [routeError, setRouteError] = useState<string | null>(null)
  const currentPositionNodeRef = useRef<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setLoadError(null)
      try {
        const [loadedGraph, loadedRooms, loadedSchedule] = await Promise.all([
          getNavigationGraph(),
          getRooms(),
          getSchedule(),
        ])
        const [loadedBuildings, loadedUtilizations] = await Promise.all([
          getBuildings(loadedRooms),
          Promise.all(loadedRooms.map(async (room) => [room.id, await getUtilization(room.id)] as const)),
        ])
        const loadedFloorLayouts = await getFloorLayouts(loadedRooms, loadedBuildings)
        if (!active) return
        setGraph(loadedGraph)
        setRooms(loadedRooms)
        setSchedule(loadedSchedule)
        setRoomStatuses(Object.fromEntries(loadedUtilizations.map(([id, utilization]) => [id, utilization.status])))
        setBuildings(loadedBuildings)
        setFloorLayouts(loadedFloorLayouts)
        setFromId(loadedGraph.nodes.find((node) => node.type === 'gate')?.id ?? '')
        setToId('')
        setRoute(null)
      } catch (cause) {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load campus navigation.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [loadAttempt])

  useLayoutEffect(() => {
    const workspace = workspaceRef.current
    if (!workspace) return

    const measureInsets = () => {
      if (!route?.path_nodes.length) {
        setCameraInsets((current) => current.left || current.right || current.top || current.bottom ? EMPTY_CAMERA_INSETS : current)
        return
      }

      const workspaceRect = workspace.getBoundingClientRect()
      const searchRect = searchCardRef.current?.getBoundingClientRect()
      const summaryRect = routeSummaryRef.current?.getBoundingClientRect()
      const stepsRect = stepsDrawerRef.current?.getBoundingClientRect()
      const nextInsets: CameraInsets = {
        left: Math.max(0, Math.max(searchRect?.right ?? workspaceRect.left, summaryRect?.right ?? workspaceRect.left) - workspaceRect.left + 16),
        right: Math.max(0, workspaceRect.right - (stepsRect?.left ?? workspaceRect.right) + (stepsRect ? 16 : 0)),
        top: Math.max(0, (searchRect?.bottom ?? workspaceRect.top) - workspaceRect.top + (searchRect ? 16 : 0)),
        bottom: Math.max(0, workspaceRect.bottom - (summaryRect?.top ?? workspaceRect.bottom) + (summaryRect ? 16 : 0)),
      }
      setCameraInsets((current) => (
        Math.abs(current.left - nextInsets.left) < 1
        && Math.abs(current.right - nextInsets.right) < 1
        && Math.abs(current.top - nextInsets.top) < 1
        && Math.abs(current.bottom - nextInsets.bottom) < 1
          ? current
          : nextInsets
      ))
    }

    measureInsets()
    window.addEventListener('resize', measureInsets)
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measureInsets)
    ;[workspace, searchCardRef.current, routeSummaryRef.current, stepsDrawerRef.current].forEach((element) => {
      if (element) resizeObserver?.observe(element)
    })

    return () => {
      window.removeEventListener('resize', measureInsets)
      resizeObserver?.disconnect()
    }
  }, [route?.path_nodes.length, searchCollapsed, stepsOpen])

  const originChoices = useMemo(
    () => makeChoices(graph?.nodes ?? [], buildings, true),
    [buildings, graph],
  )
  const scheduledTargets = useMemo(
    () => graph
      ? getScheduledTargets(graph.nodes, rooms, buildings, schedule)
      : { choices: [], quickPicks: [] },
    [buildings, graph, rooms, schedule],
  )
  const destinationChoices = scheduledTargets.choices
  const quickPicks = scheduledTargets.quickPicks

  const clearWalkedRoute = () => {
    setRoute(null)
    setIsPlaying(false)
    setPlaybackComplete(false)
    setActiveStep(0)
    setSearchCollapsed(false)
    setRouteError(null)
    currentPositionNodeRef.current = null
  }

  const retryLoad = () => {
    setLoadError(null)
    setLoading(true)
    setToId('')
    clearWalkedRoute()
    setLoadAttempt((attempt) => attempt + 1)
  }

  const selectOrigin = (nodeId: string) => {
    setFromId(nodeId)
    setRouteError(null)
  }

  const selectDestination = (nodeId: string) => {
    setToId(nodeId)
    setRouteError(null)
  }

  const handleSelectBuilding = (buildingId: string) => {
    const building = buildings.find((item) => item.id === buildingId)
    if (!building || !graph) return
    const buildingNodes = graph.nodes.filter((node) =>
      node.building_id != null && building.source_building_ids.includes(node.building_id),
    )
    const destinationNode = buildingNodes.find((node) => node.type === 'entrance')
      ?? buildingNodes.find((node) => node.type === 'room')
      ?? buildingNodes[0]
    if (destinationNode) selectDestination(destinationNode.id)
  }

  const handleCurrentPositionChange = useCallback((nodeId: string) => {
    currentPositionNodeRef.current = nodeId
  }, [])

  const useCurrentPosition = () => {
    const nodeId = currentPositionNodeRef.current
    if (!nodeId) return
    clearWalkedRoute()
    setFromId(nodeId)
  }

  const calculateRoute = async () => {
    if (!fromId || !toId) return
    setRequestingRoute(true)
    setRoute(null)
    currentPositionNodeRef.current = null
    setSearchCollapsed(false)
    setIsPlaying(false)
    setPlaybackComplete(false)
    setRouteError(null)
    try {
      const result = await getNavigationRoute({ from_id: fromId, to_id: toId, avoid_stairs: avoidStairs })
      setRoute(result)
      currentPositionNodeRef.current = result.path_nodes[0] ?? null
      setActiveStep(0)
      setPlaybackComplete(false)
      setRestartToken((token) => token + 1)
      setSearchCollapsed(result.path_nodes.length > 0)
    } catch (cause) {
      setRouteError(cause instanceof Error ? cause.message : 'Unable to calculate this route.')
    } finally {
      setRequestingRoute(false)
    }
  }

  const routeSteps = route?.steps ?? []
  const fromLabel = originChoices.find((choice) => choice.id === fromId)?.label ?? fromId
  const toLabel = destinationChoices.find((choice) => choice.id === toId)?.label ?? toId
  const destinationNode = graph?.nodes.find((node) => node.id === route?.path_nodes.at(-1))
  const destinationRoom = destinationNode?.type === 'room'
    ? rooms.find((room) => room.id === destinationNode.id)
    : undefined
  const destinationStatus = destinationRoom ? roomStatuses[destinationRoom.id] : undefined
  const stepProgress = routeSteps.length > 0
    ? Math.min(100, ((Math.min(activeStep, routeSteps.length - 1) + 1) / routeSteps.length) * 100)
    : 0

  return (
    <RoutePageFrame title="Navigate campus" kicker="CAMPUS NAVIGATION">
      <section ref={workspaceRef} className="navigation-workspace" aria-busy={loading || requestingRoute}>
        <div className="navigation-map-panel">
          {graph ? (
            <NavigationScene
              graph={graph}
              route={route}
              buildings={buildings}
              rooms={rooms}
              statuses={roomStatuses}
              floorLayouts={floorLayouts}
              onSelectBuilding={handleSelectBuilding}
              onSelectDestination={selectDestination}
              onCurrentPositionChange={handleCurrentPositionChange}
              activeStep={activeStep}
              cameraInsets={cameraInsets}
              stepsOpen={stepsOpen}
              isPlaying={isPlaying}
              speed={playbackSpeed}
              restartToken={restartToken}
              cameraResetToken={cameraResetToken}
              onStepChange={setActiveStep}
              onComplete={() => {
                setIsPlaying(false)
                setPlaybackComplete(true)
              }}
            />
          ) : (
            <div className="navigation-map-placeholder">
              {loading ? (
                <div className="navigation-map-skeleton" role="status" aria-label="Loading campus map">
                  <span className="navigation-skeleton-building navigation-skeleton-building--one" />
                  <span className="navigation-skeleton-building navigation-skeleton-building--two" />
                  <span className="navigation-skeleton-building navigation-skeleton-building--three" />
                  <span className="navigation-skeleton-building navigation-skeleton-building--four" />
                  <span className="navigation-skeleton-building navigation-skeleton-building--five" />
                  <span className="navigation-skeleton-building navigation-skeleton-building--six" />
                  <span className="navigation-map-skeleton__caption"><span className="loader" />Loading campus map and room status</span>
                </div>
              ) : (
                <div className="navigation-map-load-error" role="alert">
                  <div className="navigation-map-placeholder__mark"><MapPin size={22} /></div>
                  <strong>We couldn&apos;t load campus navigation.</strong>
                  <span>{loadError}</span>
                  <button type="button" onClick={retryLoad}>Retry</button>
                </div>
              )}
            </div>
          )}
        </div>

        <aside ref={searchCardRef} className="navigation-search-card" aria-label="Plan a route">
          {loading ? (
            <div className="navigation-search-skeleton" role="status" aria-label="Loading route search">
              <span className="navigation-search-skeleton__title" />
              <span className="navigation-search-skeleton__field" />
              <span className="navigation-search-skeleton__field" />
              <span className="navigation-search-skeleton__button" />
            </div>
          ) : loadError ? (
            <div className="navigation-card-error" role="alert">
              <strong>We couldn&apos;t load campus navigation.</strong>
              <span>Check your connection and try loading the campus map again.</span>
              <small>Details: {loadError}</small>
              <button type="button" onClick={retryLoad}>Retry</button>
            </div>
          ) : graph && searchCollapsed && route?.path_nodes.length ? (
            <button className="navigation-search-pill" type="button" onClick={() => setSearchCollapsed(false)}>
              <Search size={14} />
              <span>{fromLabel} <i aria-hidden="true">-&gt;</i> {toLabel}</span>
              <b>Edit</b>
            </button>
          ) : graph && (
            <>
              <div className="navigation-search-heading"><MapPin size={15} /><strong>Plan a route</strong></div>
              <div className="navigation-search-fields">
                <LocationAutocomplete
                  label="From"
                  placeholder="Search starting point"
                  choices={originChoices}
                  selectedId={fromId}
                  onSelect={selectOrigin}
                />
                <button className="navigation-direction-icon" type="button" onClick={() => {
                  const previousFromId = fromId
                  const previousToId = toId
                  setFromId(previousToId)
                  setToId(previousFromId)
                  setRouteError(null)
                }} aria-label="Swap start and destination" title="Swap start and destination">
                  <ArrowDownUp size={15} />
                </button>
                <LocationAutocomplete
                  label="To"
                  placeholder="Search rooms or buildings"
                  choices={destinationChoices}
                  selectedId={toId}
                  onSelect={selectDestination}
                  groupByBuilding
                />
              </div>
              <div className="navigation-search-footer">
                <label className="navigation-toggle">
                  <input type="checkbox" checked={avoidStairs} onChange={(event) => setAvoidStairs(event.target.checked)} />
                  <span className="navigation-toggle__track"><i /></span>
                  <span>Avoid stairs</span>
                </label>
                <button className="navigation-submit" type="button" onClick={() => void calculateRoute()} disabled={!fromId || !toId || requestingRoute}>
                  {requestingRoute ? <><span className="loader" />Finding route</> : 'Get route'}
                </button>
              </div>
              {routeError && (
                <div className="navigation-card-error" role="alert">
                  <strong>We couldn&apos;t calculate that route.</strong>
                  <span>Check the selected locations or your connection, then try again.</span>
                  <small>Details: {routeError}</small>
                  <button type="button" onClick={() => void calculateRoute()} disabled={requestingRoute}>
                    {requestingRoute ? 'Retrying...' : 'Retry'}
                  </button>
                </div>
              )}
            </>
          )}
          {graph && !loading && !loadError && (
            <div className="navigation-quick-actions">
              <div className="navigation-quick-picks" aria-label="Quick destinations">
                {quickPicks.map((pick) => (
                  <button
                    key={`${pick.kind}-${pick.id}`}
                    type="button"
                    onClick={() => selectDestination(pick.id)}
                    disabled={requestingRoute}
                    aria-label={`Most scheduled ${pick.kind}: ${pick.label}`}
                    title={`Most scheduled ${pick.kind}`}
                  >
                    {pick.label}
                  </button>
                ))}
              </div>
              <button
                className="navigation-current-position"
                type="button"
                onClick={useCurrentPosition}
                disabled={!route?.path_nodes.length || requestingRoute || !currentPositionNodeRef.current}
              >
                <MapPin size={13} /> Use current position
              </button>
            </div>
          )}
        </aside>

        {route && route.path_nodes.length === 0 && (
          <div className="navigation-no-route-card" role="status">
            <strong>No route found between {fromLabel} and {toLabel}.</strong>
            <span>{avoidStairs
              ? 'Try turning off Avoid stairs or choosing different locations.'
              : 'Try choosing different starting or destination locations.'}</span>
          </div>
        )}

        {route && route.path_nodes.length > 0 && (
          <>
            <section ref={routeSummaryRef} className="navigation-route-summary-card" aria-label="Route summary">
              <div className="navigation-summary-destination">
                <div>
                  <span className="navigation-summary-kicker">DESTINATION</span>
                  <strong>{destinationNode?.name ?? toLabel}</strong>
                </div>
                {destinationStatus && <StatusBadge status={destinationStatus} />}
              </div>
              <div className="navigation-route-metrics">
                <div className="navigation-summary-time">
                  <strong>{route.duration_min?.toFixed(0) ?? '—'}<small> min</small></strong>
                  <span>ESTIMATED TIME</span>
                </div>
                <div className="navigation-summary-distance">
                  <strong>{route.distance_m?.toLocaleString() ?? '—'} <small>m</small></strong>
                  <span>DISTANCE</span>
                </div>
              </div>
              <div className="navigation-playback" aria-label="Route playback controls">
                <div className="navigation-playback__actions">
                  <button type="button" onClick={() => {
                    if (playbackComplete) {
                      setRestartToken((token) => token + 1)
                      setActiveStep(0)
                      setPlaybackComplete(false)
                    }
                    setIsPlaying(true)
                  }} disabled={isPlaying || route.path_nodes.length < 2} aria-label="Play route">
                    <Play size={14} /> Play
                  </button>
                  <button type="button" onClick={() => setIsPlaying(false)} disabled={!isPlaying} aria-label="Pause route">
                    <Pause size={14} /> Pause
                  </button>
                  <button type="button" onClick={() => {
                    setIsPlaying(false)
                    setActiveStep(0)
                    setPlaybackComplete(false)
                    setRestartToken((token) => token + 1)
                    setCameraResetToken((token) => token + 1)
                  }} disabled={route.path_nodes.length < 2} aria-label="Restart route">
                    <RotateCcw size={14} /> Restart
                  </button>
                </div>
                <div className="navigation-playback__speeds" aria-label="Playback speed">
                  {[1, 4, 10].map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      className={playbackSpeed === speed ? 'is-selected' : ''}
                      aria-pressed={playbackSpeed === speed}
                      onClick={() => setPlaybackSpeed(speed)}
                    >
                      {speed}x
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <aside ref={stepsDrawerRef} className={`navigation-steps-drawer${stepsOpen ? ' is-open' : ''}`} aria-label="Route steps">
              <button className="navigation-steps-toggle" type="button" aria-expanded={stepsOpen} onClick={() => setStepsOpen((open) => !open)}>
                <span>Route steps <i>{routeSteps.length}</i></span>
                {stepsOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
              </button>
              {stepsOpen && (
                <>
                  <div className="navigation-step-progress" role="progressbar" aria-label="Route progress" aria-valuemin={0} aria-valuemax={routeSteps.length} aria-valuenow={Math.min(activeStep + 1, routeSteps.length)}>
                    <span style={{ width: `${stepProgress}%` }} />
                  </div>
                  <ol className="navigation-step-list">
                    {routeSteps.map((step, index) => (
                      <li key={`${route.path_nodes[index]}-${index}`} className={index === activeStep ? 'is-active' : ''} aria-current={index === activeStep ? 'step' : undefined}>
                        <i>{index + 1}</i><span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </aside>
          </>
        )}

        <p className="navigation-simulation-note" role="note">
          Simulated position. A real deployment would use indoor positioning.
        </p>
      </section>
    </RoutePageFrame>
  )
}
