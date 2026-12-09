import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownUp, ChevronDown, ChevronUp, MapPin, Pause, Play, RotateCcw, Search } from 'lucide-react'
import { getBuildings, getFloorLayouts, getNavigationGraph, getNavigationRoute, getRooms, getUtilization } from '../api/campusApi'
import type { CampusBuilding, FloorLayout, NavigationGraph, NavigationNode, NavigationRoute, Room, RoomStatus } from '../types/campus'
import { NavigationScene } from './NavigationScene'
import { RoutePageFrame } from './RoutePageFrame'
import { StatusBadge } from './StatusBadge'

interface LocationChoice {
  id: string
  label: string
  searchText: string
}

interface CameraInsets {
  left: number
  right: number
  top: number
  bottom: number
}

const EMPTY_CAMERA_INSETS: CameraInsets = { left: 0, right: 0, top: 0, bottom: 0 }

function LocationAutocomplete({ label, placeholder, choices, selectedId, onSelect }: {
  label: string
  placeholder: string
  choices: LocationChoice[]
  selectedId: string
  onSelect: (id: string) => void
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
            {matches.map((choice) => (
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
                <span>{choice.label}</span>
                <small>{choice.id}</small>
              </button>
            ))}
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

export function NavigationPage() {
  const workspaceRef = useRef<HTMLElement>(null)
  const searchCardRef = useRef<HTMLElement>(null)
  const routeSummaryRef = useRef<HTMLElement>(null)
  const stepsDrawerRef = useRef<HTMLElement>(null)
  const [graph, setGraph] = useState<NavigationGraph | null>(null)
  const [buildings, setBuildings] = useState<CampusBuilding[]>([])
  const [rooms, setRooms] = useState<Room[]>([])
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
  const [requestingRoute, setRequestingRoute] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [routeError, setRouteError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [loadedGraph, loadedRooms] = await Promise.all([getNavigationGraph(), getRooms()])
        const [loadedBuildings, loadedUtilizations] = await Promise.all([
          getBuildings(loadedRooms),
          Promise.all(loadedRooms.map(async (room) => [room.id, await getUtilization(room.id)] as const)),
        ])
        const loadedFloorLayouts = await getFloorLayouts(loadedRooms, loadedBuildings)
        if (!active) return
        setGraph(loadedGraph)
        setRooms(loadedRooms)
        setRoomStatuses(Object.fromEntries(loadedUtilizations.map(([id, utilization]) => [id, utilization.status])))
        setBuildings(loadedBuildings)
        setFloorLayouts(loadedFloorLayouts)
        setFromId(loadedGraph.nodes.find((node) => node.type === 'gate')?.id ?? '')
      } catch (cause) {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load campus navigation.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [])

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
  const destinationChoices = useMemo(
    () => makeChoices(graph?.nodes ?? [], buildings, false),
    [buildings, graph],
  )

  const calculateRoute = async () => {
    if (!fromId || !toId) return
    setRequestingRoute(true)
    setRoute(null)
    setSearchCollapsed(false)
    setIsPlaying(false)
    setPlaybackComplete(false)
    setRouteError(null)
    try {
      const result = await getNavigationRoute({ from_id: fromId, to_id: toId, avoid_stairs: avoidStairs })
      setRoute(result)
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
              <div className="navigation-map-placeholder__mark"><MapPin size={22} /></div>
              {loading ? (
                <><span className="loader" /><strong>Loading campus map and room status</strong></>
              ) : (
                <><strong>We couldn&apos;t load campus navigation.</strong><span>{loadError}</span></>
              )}
            </div>
          )}
        </div>

        <aside ref={searchCardRef} className="navigation-search-card" aria-label="Plan a route">
          {loading ? (
            <div className="navigation-search-loading"><span className="loader" />Loading campus map and room status</div>
          ) : loadError ? (
            <div className="navigation-card-error" role="alert">
              <strong>We couldn&apos;t load campus navigation.</strong>
              <span>{loadError}</span>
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
                  onSelect={setFromId}
                />
                <button className="navigation-direction-icon" type="button" onClick={() => {
                  setFromId(toId)
                  setToId(fromId)
                }} aria-label="Swap start and destination" title="Swap start and destination">
                  <ArrowDownUp size={15} />
                </button>
                <LocationAutocomplete
                  label="To"
                  placeholder="Search rooms or buildings"
                  choices={destinationChoices}
                  selectedId={toId}
                  onSelect={setToId}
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
                  <span>Please check the selected locations and try again.</span>
                  <small>Details: {routeError}</small>
                </div>
              )}
            </>
          )}
        </aside>

        {route && route.path_nodes.length === 0 && (
          <div className="navigation-no-route-card" role="status">
            <strong>No accessible route found</strong>
            <span>Try another starting point or destination.</span>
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
