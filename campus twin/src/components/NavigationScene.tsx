import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Grid, Html, Line, OrbitControls, Text } from '@react-three/drei'
import { Vector3 } from 'three'
import type { Group } from 'three'
import type { Line2, OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { getFloorGridDimensions, getFloorGridPosition } from './FloorRoomPlan3D'
import { FloorStack3D } from './FloorStack3D'
import { StatusBadge } from './StatusBadge'
import type { CampusBuilding, FloorLayout, NavigationGraph, NavigationNode, NavigationRoute, Room, RoomStatus } from '../types/campus'

type Point3 = [number, number, number]

interface NavigationSceneProps {
  graph: NavigationGraph
  route: NavigationRoute | null
  buildings: CampusBuilding[]
  rooms: Room[]
  statuses: Record<string, RoomStatus>
  floorLayouts: FloorLayout[]
  activeStep: number
  isPlaying: boolean
  speed: number
  restartToken: number
  onStepChange: (stepIndex: number) => void
  onComplete: () => void
}

function mapNodePosition(
  node: NavigationNode,
  buildings: CampusBuilding[],
  rooms: Room[],
  floorLayouts: FloorLayout[],
): Point3 | null {
  const building = node.building_id
    ? buildings.find((item) => item.source_building_ids.includes(node.building_id!))
    : undefined

  if (node.type === 'gate' && node.name.toLowerCase() === 'main gate') return [0, 0.14, 23]
  if (node.type === 'junction' && !node.building_id && node.name.toLowerCase() === 'central quad') return [0, 0.14, 8]
  if (!building) return null

  if (node.type === 'entrance') {
    return [building.position[0], 0.14, building.position[2] + building.size[2] / 2 + 0.48]
  }

  if (node.floor == null) return null
  const floor = floorLayouts.find((layout) =>
    building.source_building_ids.includes(layout.building_id) && layout.floor_number === node.floor,
  )
  if (!floor) return null

  const floorRooms = floor.room_ids.flatMap((id) => {
    const room = rooms.find((item) => item.id === id)
    return room ? [room] : []
  })
  const dimensions = getFloorGridDimensions(floorRooms.length)
  let localX = 0
  let localZ = 0

  if (node.type === 'room') {
    const room = rooms.find((item) => item.id === node.id)
    const roomIndex = floorRooms.findIndex((item) => item.id === room?.id)
    if (roomIndex < 0) return null
    ;[localX, localZ] = getFloorGridPosition(roomIndex, dimensions)
  } else if (node.type === 'stairs') {
    localX = -dimensions.width * 0.34
    localZ = dimensions.depth * 0.22
  } else if (node.type === 'lift') {
    localX = dimensions.width * 0.34
    localZ = dimensions.depth * 0.22
  } else if (node.type === 'junction') {
    localZ = -dimensions.depth * 0.26
  } else {
    return null
  }

  return [building.position[0] + localX, 0.14, building.position[2] + localZ]
}

function buildNodePositions(
  graph: NavigationGraph,
  buildings: CampusBuilding[],
  rooms: Room[],
  floorLayouts: FloorLayout[],
): Map<string, Point3> {
  const positions = new Map<string, Point3>()
  for (const node of graph.nodes) {
    const position = mapNodePosition(node, buildings, rooms, floorLayouts)
    if (position) {
      positions.set(node.id, position)
    } else {
      console.warn(`[Navigation] No 3D position is available for graph node "${node.id}" (${node.name}).`)
    }
  }
  return positions
}

function RouteLine({ points }: { points: Point3[] }) {
  const lineRef = useRef<Line2>(null)

  useFrame((_, delta) => {
    if (lineRef.current) lineRef.current.material.dashOffset -= delta * 0.7
  })

  if (points.length < 2) return null
  return <Line ref={lineRef} points={points} color="#45eaff" lineWidth={2.6} dashed dashSize={0.52} gapSize={0.28} dashOffset={0} />
}

function PersonMarker({
  points,
  segmentDistances,
  stepIndices,
  isPlaying,
  speed,
  restartToken,
  onStepChange,
  onComplete,
}: {
  points: Point3[]
  segmentDistances: number[]
  stepIndices: number[]
  isPlaying: boolean
  speed: number
  restartToken: number
  onStepChange: (stepIndex: number) => void
  onComplete: () => void
}) {
  const marker = useRef<Group>(null)
  const elapsed = useRef(0)
  const lastStep = useRef(-1)
  const finished = useRef(false)
  const lastRestartToken = useRef(restartToken)
  const vector = useMemo(() => new Vector3(), [])
  const segments = useMemo(() => {
    const coordinates = points.map((point) => new Vector3(...point))
    const lengths = coordinates.slice(1).map((point, index) => segmentDistances[index] || point.distanceTo(coordinates[index]))
    const durations = lengths.map((length) => length / (1.3 * speed))
    return { coordinates, durations, total: durations.reduce((sum, duration) => sum + duration, 0) }
  }, [points, segmentDistances, speed])

  useFrame((_, delta) => {
    if (!marker.current) return
    if (segments.total === 0) {
      if (segments.coordinates[0]) {
        marker.current.position.set(segments.coordinates[0].x, segments.coordinates[0].y + 0.55, segments.coordinates[0].z)
      }
      return
    }
    if (lastRestartToken.current !== restartToken) {
      lastRestartToken.current = restartToken
      elapsed.current = 0
      lastStep.current = stepIndices[0] ?? 0
      finished.current = false
      onStepChange(lastStep.current)
    } else if (isPlaying) {
      elapsed.current = Math.min(segments.total, elapsed.current + delta)
    }

    let remaining = elapsed.current
    let segmentIndex = segments.durations.length - 1
    let progress = 1
    for (let index = 0; index < segments.durations.length; index += 1) {
      const duration = segments.durations[index]
      if (remaining <= duration || index === segments.durations.length - 1) {
        segmentIndex = index
        progress = duration > 0 ? Math.min(1, remaining / duration) : 1
        break
      }
      remaining -= duration
    }
    vector.copy(segments.coordinates[segmentIndex]).lerp(segments.coordinates[segmentIndex + 1], progress)
    marker.current.position.set(vector.x, vector.y + 0.55, vector.z)

    const stepIndex = elapsed.current === 0
      ? stepIndices[0] ?? 0
      : stepIndices[segmentIndex + 1] ?? stepIndices[stepIndices.length - 1] ?? 0
    if (stepIndex !== lastStep.current) {
      lastStep.current = stepIndex
      onStepChange(stepIndex)
    }
    if (isPlaying && elapsed.current >= segments.total && !finished.current) {
      finished.current = true
      onComplete()
    }
  })

  if (points.length === 0) return null
  return (
    <group ref={marker} raycast={() => null}>
      <Html center sprite distanceFactor={10} style={{ pointerEvents: 'none' }}>
        <span className="navigation-person-marker" aria-label="Simulated pedestrian">🚶</span>
      </Html>
    </group>
  )
}

function EndpointPin({ position, label, tone }: { position: Point3; label: string; tone: string }) {
  return (
    <group position={[position[0], 0.2, position[2]]}>
      <mesh position={[0, 0.25, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.025, 0.045, 0.45, 10]} />
        <meshBasicMaterial color={tone} />
      </mesh>
      <mesh position={[0, 0.5, 0]} raycast={() => null}>
        <sphereGeometry args={[0.1, 16, 16]} />
        <meshBasicMaterial color={tone} />
      </mesh>
      <Html position={[0, 0.85, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}>
        <span className="navigation-pin-label" style={{ borderColor: tone }}>{label}</span>
      </Html>
    </group>
  )
}

function NavigationBuilding({ building, dimmed }: { building: CampusBuilding; dimmed: boolean }) {
  const [width, height, depth] = building.size
  const opacity = dimmed ? 0.26 : 1
  return (
    <group position={building.position}>
      <mesh position={[0, height / 2 + 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color={dimmed ? '#45534f' : '#c9d3e3'} transparent={dimmed} opacity={opacity} roughness={0.78} />
      </mesh>
      <mesh position={[0, height + 0.2, 0]}>
        <boxGeometry args={[width + 0.12, 0.16, depth + 0.12]} />
        <meshStandardMaterial color={dimmed ? '#45534f' : '#596d67'} transparent={dimmed} opacity={opacity} />
      </mesh>
      {Array.from({ length: Math.max(2, building.floors) * 3 }, (_, index) => {
        const row = Math.floor(index / 3)
        const column = index % 3
        const x = -width * 0.31 + column * width * 0.31
        const y = 0.45 + row * Math.max(0.38, (height - 0.65) / Math.max(2, building.floors))
        return (
          <mesh key={index} position={[x, y, depth / 2 + 0.012]}>
            <boxGeometry args={[0.25, 0.14, 0.025]} />
            <meshBasicMaterial color={dimmed ? '#45534f' : '#708a83'} transparent={dimmed} opacity={opacity} />
          </mesh>
        )
      })}
      <Text position={[0, height + 0.52, 0]} fontSize={0.22} anchorX="center" anchorY="bottom" color={dimmed ? '#68756e' : '#c8d3c9'} outlineColor="#131a1a" outlineWidth={0.015}>
        {building.name}
      </Text>
    </group>
  )
}

function NavigationCamera({ target, focusKey, controlsRef }: {
  target: Point3 | null
  focusKey: string | null
  controlsRef: React.RefObject<OrbitControlsImpl | null>
}) {
  const { camera } = useThree()
  const moving = useRef(false)
  const lastFocusKey = useRef<string | null>(null)

  useEffect(() => {
    if (focusKey !== lastFocusKey.current) {
      moving.current = focusKey !== null
      lastFocusKey.current = focusKey
    }
  }, [focusKey])

  useFrame((_, delta) => {
    if (!moving.current || !target) return
    const targetVector = new Vector3(...target)
    const cameraDestination = new Vector3(target[0] + 8.5, target[1] + 7, target[2] + 10)
    const ease = 1 - Math.exp(-delta * 2.2)
    camera.position.lerp(cameraDestination, ease)
    if (controlsRef.current) {
      controlsRef.current.target.lerp(targetVector, ease)
      controlsRef.current.update()
      if (camera.position.distanceTo(cameraDestination) < 0.035 && controlsRef.current.target.distanceTo(targetVector) < 0.035) {
        moving.current = false
      }
    }
  })

  return null
}

function NavigationSceneContents({
  graph,
  route,
  buildings,
  rooms,
  statuses,
  floorLayouts,
  activeStep,
  isPlaying,
  speed,
  restartToken,
  onStepChange,
  onComplete,
}: NavigationSceneProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const positions = useMemo(
    () => buildNodePositions(graph, buildings, rooms, floorLayouts),
    [buildings, floorLayouts, graph, rooms],
  )
  const routeNodes = route?.path_nodes ?? []
  const graphNodesById = new Map(graph.nodes.map((node) => [node.id, node]))
  const destinationNode = routeNodes.length > 0 ? graphNodesById.get(routeNodes[routeNodes.length - 1]) : undefined
  const destinationRoom = destinationNode?.type === 'room'
    ? rooms.find((room) => room.id === destinationNode.id)
    : undefined
  const destinationBuilding = destinationRoom
    ? buildings.find((building) => building.source_building_ids.includes(destinationRoom.building_id))
    : undefined
  const destinationFloorNumber = destinationNode?.floor ?? destinationRoom?.floor
  const destinationFloor = floorLayouts.find((floor) =>
    floor.building_id === destinationBuilding?.id && floor.floor_number === destinationFloorNumber,
  )
  const destinationFloorRooms = destinationFloor
    ? destinationFloor.room_ids.flatMap((id) => {
      const room = rooms.find((item) => item.id === id)
      return room ? [room] : []
    })
    : []
  const destinationRoomIndex = destinationFloorRooms.findIndex((room) => room.id === destinationRoom?.id)
  const destinationFloorDimensions = getFloorGridDimensions(destinationFloorRooms.length)
  const [destinationRoomX, destinationRoomZ] = destinationRoomIndex >= 0
    ? getFloorGridPosition(destinationRoomIndex, destinationFloorDimensions)
    : [0, 0]
  const buildingFloors = floorLayouts
    .filter((floor) => floor.building_id === destinationBuilding?.id)
    .sort((left, right) => left.floor_number - right.floor_number)
  const destinationStackIndex = buildingFloors.findIndex((floor) => floor.floor_number === destinationFloorNumber)
  const hasEnteredDestinationBuilding = Boolean(
    destinationBuilding
    && destinationRoom
    && destinationFloor
    && destinationRoomIndex >= 0
    && routeNodes.slice(0, Math.min(activeStep + 1, routeNodes.length)).some((id) => {
      const node = graphNodesById.get(id)
      return node?.building_id != null && destinationBuilding.source_building_ids.includes(node.building_id)
    }),
  )
  const indoorTarget: Point3 | null = hasEnteredDestinationBuilding && destinationBuilding
    ? [
      destinationBuilding.position[0] + destinationRoomX,
      destinationBuilding.position[1] + destinationStackIndex * 1.5 + 0.16,
      destinationBuilding.position[2] + destinationRoomZ,
    ]
    : null
  const indoorFocusKey = indoorTarget && destinationRoom
    ? `${routeNodes.join(':')}:${destinationRoom.id}`
    : null
  const routeEntries = routeNodes.flatMap((id, index) => {
    const point = positions.get(id)
    const node = graphNodesById.get(id)
    if (!point) return []
    if (hasEnteredDestinationBuilding && destinationBuilding && node?.building_id != null
      && destinationBuilding.source_building_ids.includes(node.building_id) && node.floor != null) {
      const floorIndex = buildingFloors.findIndex((floor) => floor.floor_number === node.floor)
      if (floorIndex >= 0) return [{ id, index, point: [point[0], destinationBuilding.position[1] + floorIndex * 1.5 + 0.14, point[2]] as Point3 }]
    }
    return [{ id, index, point }]
  })
  const routePoints = routeEntries.map((entry) => entry.point)
  const segmentDistances = routeEntries.slice(1).map((entry, index) => {
    let distance = 0
    for (let nodeIndex = routeEntries[index].index + 1; nodeIndex <= entry.index; nodeIndex += 1) {
      const from = routeNodes[nodeIndex - 1]
      const to = routeNodes[nodeIndex]
      const edge = graph.edges.find((item) =>
        (item.from === from && item.to === to) || (item.to === from && item.from === to),
      )
      distance += edge?.distance_m ?? 0
    }
    return distance
  })
  const routeStepIndices = routeEntries.map((entry) => entry.index)
  const activeBuildingIds = new Set(graph.nodes
    .filter((node) => routeNodes.includes(node.id) && node.building_id)
    .map((node) => node.building_id as string))
  const start = routeEntries.find((entry) => entry.index === 0)?.point
  const destination = routeEntries.find((entry) => entry.index === routeNodes.length - 1)?.point
  const nodeNames = new Map(graph.nodes.map((node) => [node.id, node.name]))

  return (
    <>
      <color attach="background" args={['#0E1729']} />
      <fog attach="fog" args={['#0E1729', 70, 145]} />
      <hemisphereLight args={['#f4f7ff', '#8392aa', 2.4]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[-8, 18, 8]} intensity={1.8} />
      <NavigationCamera target={indoorTarget} focusKey={indoorFocusKey} controlsRef={controlsRef} />
      <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.08} minDistance={9} maxDistance={70} maxPolarAngle={Math.PI / 2.05} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#0E1729" />
      </mesh>
      <Grid
        args={[100, 100]}
        position={[0, 0.005, 0]}
        cellSize={1}
        cellThickness={0.18}
        sectionSize={4}
        sectionThickness={0.18}
        cellColor="#657c9b"
        sectionColor="#657c9b"
        fadeDistance={32}
        fadeStrength={1.5}
      />
      <mesh position={[0, 0.015, 8]}><boxGeometry args={[14, 0.025, 7]} /><meshBasicMaterial color="#15233A" /></mesh>
      <mesh position={[0, 0.045, 13]}><boxGeometry args={[1.8, 0.025, 12]} /><meshBasicMaterial color="#33476B" /></mesh>
      <mesh position={[0, 0.05, 8]}><boxGeometry args={[14, 0.025, 1.4]} /><meshBasicMaterial color="#33476B" /></mesh>
      <mesh position={[0, 0.05, 4]}><boxGeometry args={[1.4, 0.025, 1.3]} /><meshBasicMaterial color="#33476B" /></mesh>
      {buildings.map((building) => (
        building.id === destinationBuilding?.id && hasEnteredDestinationBuilding
          ? null
          : <NavigationBuilding key={building.id} building={building} dimmed={Boolean(route) && !activeBuildingIds.has(building.id)} />
      ))}
      {hasEnteredDestinationBuilding && destinationBuilding && destinationFloor && (
        <FloorStack3D
          building={destinationBuilding}
          floors={buildingFloors}
          selectedFloor={destinationFloorNumber ?? null}
          onSelectFloor={() => undefined}
        />
      )}
      {indoorTarget && destinationBuilding && destinationRoom && (
        <group position={destinationBuilding.position}>
          <Line
            points={[
              [destinationRoomX - 0.68, destinationStackIndex * 1.5 + 0.31, destinationRoomZ - 0.48],
              [destinationRoomX + 0.68, destinationStackIndex * 1.5 + 0.31, destinationRoomZ - 0.48],
              [destinationRoomX + 0.68, destinationStackIndex * 1.5 + 0.31, destinationRoomZ + 0.48],
              [destinationRoomX - 0.68, destinationStackIndex * 1.5 + 0.31, destinationRoomZ + 0.48],
              [destinationRoomX - 0.68, destinationStackIndex * 1.5 + 0.31, destinationRoomZ - 0.48],
            ]}
            color="#45eaff"
            lineWidth={2.5}
          />
          {statuses[destinationRoom.id] && (
            <Html
              position={[destinationRoomX, destinationStackIndex * 1.5 + 0.78, destinationRoomZ]}
              center
              distanceFactor={12}
              style={{ pointerEvents: 'none' }}
            >
              <StatusBadge status={statuses[destinationRoom.id]} />
            </Html>
          )}
        </group>
      )}
      {route && routePoints.length > 1 && <RouteLine points={routePoints} />}
      {routePoints.length > 0 && (
        <PersonMarker
          key={routeNodes.join(':')}
          points={routePoints}
          segmentDistances={segmentDistances}
          stepIndices={routeStepIndices}
          isPlaying={isPlaying}
          speed={speed}
          restartToken={restartToken}
          onStepChange={onStepChange}
          onComplete={onComplete}
        />
      )}
      {start && <EndpointPin position={start} label={`START · ${nodeNames.get(routeNodes[0]) ?? ''}`} tone="#8ce5a0" />}
      {destination && <EndpointPin position={destination} label={`DESTINATION · ${nodeNames.get(routeNodes[routeNodes.length - 1]) ?? ''}`} tone="#45eaff" />}
    </>
  )
}

export function NavigationScene(props: NavigationSceneProps) {
  return (
    <Canvas className="navigation-map-canvas" dpr={[1, 1.5]} camera={{ position: [10, 12, 15], fov: 42 }}>
      <NavigationSceneContents {...props} />
    </Canvas>
  )
}
