import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Grid, Html, Line, OrbitControls, Text } from '@react-three/drei'
import { Vector3 } from 'three'
import type { Line2 } from 'three-stdlib'
import { getFloorGridDimensions, getFloorGridPosition } from './FloorRoomPlan3D'
import type { CampusBuilding, FloorLayout, NavigationGraph, NavigationNode, NavigationRoute, Room } from '../types/campus'

type Point3 = [number, number, number]

interface NavigationSceneProps {
  graph: NavigationGraph
  route: NavigationRoute | null
  buildings: CampusBuilding[]
  rooms: Room[]
  floorLayouts: FloorLayout[]
}

function mapNodePosition(
  node: NavigationNode,
  graph: NavigationGraph,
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
    const position = mapNodePosition(node, graph, buildings, rooms, floorLayouts)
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

function RoutePulse({ points }: { points: Point3[] }) {
  const marker = useRef<THREE.Mesh>(null)
  const elapsed = useRef(0)
  const vector = useMemo(() => new Vector3(), [])
  const segments = useMemo(() => {
    const coordinates = points.map((point) => new Vector3(...point))
    const lengths = coordinates.slice(1).map((point, index) => point.distanceTo(coordinates[index]))
    return { coordinates, lengths, total: lengths.reduce((sum, length) => sum + length, 0) }
  }, [points])

  useFrame((_, delta) => {
    if (!marker.current || segments.total === 0) return
    elapsed.current = (elapsed.current + delta * 0.65) % 1
    let remaining = segments.total * elapsed.current
    for (let index = 0; index < segments.lengths.length; index += 1) {
      const length = segments.lengths[index]
      if (remaining <= length || index === segments.lengths.length - 1) {
        const progress = length > 0 ? remaining / length : 0
        vector.copy(segments.coordinates[index]).lerp(segments.coordinates[index + 1], progress)
        marker.current.position.set(vector.x, 0.3, vector.z)
        break
      }
      remaining -= length
    }
  })

  if (points.length < 2) return null
  return (
    <mesh ref={marker} raycast={() => null}>
      <sphereGeometry args={[0.075, 12, 12]} />
      <meshBasicMaterial color="#b9fbff" />
    </mesh>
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

function NavigationSceneContents({ graph, route, buildings, rooms, floorLayouts }: NavigationSceneProps) {
  const positions = useMemo(
    () => buildNodePositions(graph, buildings, rooms, floorLayouts),
    [buildings, floorLayouts, graph, rooms],
  )
  const routeNodes = route?.path_nodes ?? []
  const routePoints = routeNodes.flatMap((id) => {
    const point = positions.get(id)
    return point ? [point] : []
  })
  const activeBuildingIds = new Set(graph.nodes
    .filter((node) => routeNodes.includes(node.id) && node.building_id)
    .map((node) => node.building_id as string))
  const start = routeNodes.length > 0 ? positions.get(routeNodes[0]) : undefined
  const destination = routeNodes.length > 0 ? positions.get(routeNodes[routeNodes.length - 1]) : undefined
  const nodeNames = new Map(graph.nodes.map((node) => [node.id, node.name]))

  return (
    <>
      <color attach="background" args={['#0E1729']} />
      <fog attach="fog" args={['#0E1729', 70, 145]} />
      <hemisphereLight args={['#f4f7ff', '#8392aa', 2.4]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[-8, 18, 8]} intensity={1.8} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={9} maxDistance={70} maxPolarAngle={Math.PI / 2.05} />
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
        <NavigationBuilding key={building.id} building={building} dimmed={Boolean(route) && !activeBuildingIds.has(building.id)} />
      ))}
      {route && routePoints.length > 1 && <RouteLine points={routePoints} />}
      {routePoints.length > 1 && <RoutePulse points={routePoints} />}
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
