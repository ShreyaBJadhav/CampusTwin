import { useEffect, useMemo, useState } from 'react'
import { ArrowDownUp, MapPin, Search } from 'lucide-react'
import { getBuildings, getFloorLayouts, getNavigationGraph, getNavigationRoute, getRooms } from '../api/campusApi'
import type { CampusBuilding, FloorLayout, NavigationGraph, NavigationNode, NavigationRoute, Room } from '../types/campus'
import { NavigationScene } from './NavigationScene'
import { RoutePageFrame } from './RoutePageFrame'

interface LocationChoice {
  id: string
  label: string
  searchText: string
}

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
  const [graph, setGraph] = useState<NavigationGraph | null>(null)
  const [buildings, setBuildings] = useState<CampusBuilding[]>([])
  const [rooms, setRooms] = useState<Room[]>([])
  const [floorLayouts, setFloorLayouts] = useState<FloorLayout[]>([])
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [avoidStairs, setAvoidStairs] = useState(false)
  const [route, setRoute] = useState<NavigationRoute | null>(null)
  const [loading, setLoading] = useState(true)
  const [requestingRoute, setRequestingRoute] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [routeError, setRouteError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [loadedGraph, loadedRooms] = await Promise.all([getNavigationGraph(), getRooms()])
        const loadedBuildings = await getBuildings(loadedRooms)
        const loadedFloorLayouts = await getFloorLayouts(loadedRooms, loadedBuildings)
        if (!active) return
        setGraph(loadedGraph)
        setRooms(loadedRooms)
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
    setRouteError(null)
    try {
      const result = await getNavigationRoute({ from_id: fromId, to_id: toId, avoid_stairs: avoidStairs })
      setRoute(result)
    } catch (cause) {
      setRouteError(cause instanceof Error ? cause.message : 'Unable to calculate this route.')
    } finally {
      setRequestingRoute(false)
    }
  }

  const routeSteps = route?.steps ?? []

  return (
    <RoutePageFrame title="Navigate campus" kicker="CAMPUS NAVIGATION">
      <section className="navigation-workspace" aria-busy={loading || requestingRoute}>
        <aside className="navigation-control-panel">
          <div className="navigation-panel-heading">
            <div className="navigation-heading-icon"><MapPin size={17} /></div>
            <div><h2>Plan a route</h2><p>Choose a starting point and destination.</p></div>
          </div>
          {loading ? (
            <div className="navigation-page-state"><span className="loader" />Loading campus navigation</div>
          ) : loadError ? (
            <div className="navigation-page-state navigation-page-state--error" role="alert">{loadError}</div>
          ) : graph && (
            <>
              <LocationAutocomplete
                label="From"
                placeholder="Search starting point"
                choices={originChoices}
                selectedId={fromId}
                onSelect={setFromId}
              />
              <div className="navigation-direction-icon" aria-hidden="true"><ArrowDownUp size={15} /></div>
              <LocationAutocomplete
                label="To"
                placeholder="Search rooms or buildings"
                choices={destinationChoices}
                selectedId={toId}
                onSelect={setToId}
              />
              <label className="navigation-toggle">
                <input type="checkbox" checked={avoidStairs} onChange={(event) => setAvoidStairs(event.target.checked)} />
                <span className="navigation-toggle__track"><i /></span>
                <span>Avoid stairs</span>
              </label>
              <button className="navigation-submit" type="button" onClick={() => void calculateRoute()} disabled={!fromId || !toId || requestingRoute}>
                {requestingRoute ? <><span className="loader" />Finding route</> : 'Get route'}
              </button>
              {routeError && <p className="navigation-inline-error" role="alert">{routeError}</p>}
              {route && route.path_nodes.length === 0 && (
                <p className="navigation-no-route" role="status">{route.message ?? 'No accessible route was found for these locations.'}</p>
              )}
              {route && route.path_nodes.length > 0 && (
                <div className="navigation-route-summary" aria-live="polite">
                  <div className="navigation-route-metrics">
                    <div><span>Distance</span><strong>{route.distance_m?.toLocaleString() ?? '—'} m</strong></div>
                    <div><span>Estimated time</span><strong>{route.duration_min?.toFixed(0) ?? '—'} min</strong></div>
                  </div>
                  <h3>Route steps <span>{routeSteps.length}</span></h3>
                  <ol className="navigation-step-list">
                    {routeSteps.map((step, index) => <li key={`${route.path_nodes[index]}-${index}`}><i>{index + 1}</i><span>{step}</span></li>)}
                  </ol>
                </div>
              )}
            </>
          )}
        </aside>
        <div className="navigation-map-panel">
          {graph ? (
            <NavigationScene graph={graph} route={route} buildings={buildings} rooms={rooms} floorLayouts={floorLayouts} />
          ) : (
            <div className="navigation-map-placeholder">
            <div className="navigation-map-placeholder__mark"><MapPin size={22} /></div>
            <strong>Campus route view</strong>
            <span>Choose a destination to preview your journey.</span>
            </div>
          )}
        </div>
      </section>
    </RoutePageFrame>
  )
}
