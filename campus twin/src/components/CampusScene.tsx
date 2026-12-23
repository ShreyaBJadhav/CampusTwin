import { Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import { Grid, Line, OrbitControls, Text } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { ScheduleEntry, CampusBuilding, FloorLayout, Room, RoomStatus } from '../types/campus'
import { Building } from './Building'
import { FloorRoomPlan3D, getFloorGridDimensions } from './FloorRoomPlan3D'
import { FloorStack3D } from './FloorStack3D'
import { RoomMarker } from './RoomMarker'

export interface SceneRoute {
  classId: string
  fromRoomId: string
  toRoomId: string
}

interface CampusSceneProps {
  cameraResetToken: number
  viewMode: 'campus' | 'building' | 'floors' | 'floor'
  buildings: CampusBuilding[]
  rooms: Room[]
  schedule: ScheduleEntry[]
  floorLayouts: FloorLayout[]
  selectedFloor: number | null
  statuses: Record<string, RoomStatus>
  selectedBuildingId: string | null
  selectedRoomId: string | null
  unavailableRoomIds: string[]
  previewRoomIds: string[]
  reallocatedRoomIds: string[]
  routes: SceneRoute[]
  onSelectBuilding: (buildingId: string) => void
  onSelectFloor: (floorNumber: number) => void
  onSelectRoom: (roomId: string) => void
}

interface CampusBounds {
  minX: number
  minY: number
  minZ: number
  maxX: number
  maxY: number
  maxZ: number
}

const CAMPUS_CAMERA_AZIMUTH = 35 * Math.PI / 180
const CAMPUS_CAMERA_ELEVATION = 40 * Math.PI / 180
const CAMPUS_CAMERA_DIRECTION = [
  Math.sin(CAMPUS_CAMERA_AZIMUTH) * Math.cos(CAMPUS_CAMERA_ELEVATION),
  Math.sin(CAMPUS_CAMERA_ELEVATION),
  Math.cos(CAMPUS_CAMERA_AZIMUTH) * Math.cos(CAMPUS_CAMERA_ELEVATION),
]
const FLOOR_CAMERA_LENGTH = Math.hypot(8.5, 11, 10)
const FLOOR_CAMERA_DIRECTION = [8.5 / FLOOR_CAMERA_LENGTH, 11 / FLOOR_CAMERA_LENGTH, 10 / FLOOR_CAMERA_LENGTH]

function markerPosition(room: Room, rooms: Room[], buildings: CampusBuilding[]): [number, number, number] {
  const building = buildings.find((item) => item.source_building_ids.includes(room.building_id))
  if (!building) return [0, 0.3, 0]
  const peers = rooms.filter((item) => buildings.find((candidate) => candidate.source_building_ids.includes(item.building_id))?.id === building.id)
  const index = peers.findIndex((item) => item.id === room.id)
  const x = (index - (peers.length - 1) / 2) * 0.82
  return [building.position[0] + x, 0.3, building.position[2] + building.size[2] / 2 + 0.95]
}

function buildingWorstStatus(building: CampusBuilding, rooms: Room[], statuses: Record<string, RoomStatus>): RoomStatus {
  const priority: Record<RoomStatus, number> = { low: 0, normal: 1, high: 2, overloaded: 3 }
  return rooms
    .filter((room) => building.source_building_ids.includes(room.building_id))
    .reduce<RoomStatus>((worst, room) => {
      const status = statuses[room.id] ?? 'low'
      return priority[status] > priority[worst] ? status : worst
    }, 'low')
}

function buildingMetrics(building: CampusBuilding, rooms: Room[]) {
  const buildingRooms = rooms.filter((room) => building.source_building_ids.includes(room.building_id))
  const capacity = buildingRooms.reduce((total, room) => total + room.capacity, 0)
  const occupancy = buildingRooms.reduce((total, room) => total + room.occupancy, 0)
  return {
    roomCount: buildingRooms.length,
    utilization: capacity > 0 ? occupancy / capacity * 100 : 0,
  }
}

function buildingBounds(buildings: CampusBuilding[]): CampusBounds {
  const bounds: CampusBounds = {
    minX: Infinity,
    minY: Infinity,
    minZ: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
    maxZ: -Infinity,
  }
  for (const building of buildings) {
    const [x, y, z] = building.position
    const [width, height, depth] = building.size
    const halfWidth = (width + 0.42) / 2
    const halfDepth = (depth + 0.42) / 2
    bounds.minX = Math.min(bounds.minX, x - halfWidth)
    bounds.minY = Math.min(bounds.minY, y)
    bounds.minZ = Math.min(bounds.minZ, z - halfDepth)
    bounds.maxX = Math.max(bounds.maxX, x + halfWidth)
    bounds.maxY = Math.max(bounds.maxY, y + height + 0.4)
    bounds.maxZ = Math.max(bounds.maxZ, z + halfDepth)
  }
  if (buildings.length === 0) {
    bounds.minX = -5
    bounds.minY = 0
    bounds.minZ = -5
    bounds.maxX = 5
    bounds.maxY = 4
    bounds.maxZ = 5
  }

  return bounds
}

function fitDistanceToBounds(bounds: CampusBounds, aspect: number, direction: number[], corners?: [number, number, number][]): number {
  const center = [
    (bounds.minX + bounds.maxX) / 2,
    (bounds.minY + bounds.maxY) / 2,
    (bounds.minZ + bounds.maxZ) / 2,
  ]
  const forward = direction.map((value) => -value)
  const normalize = (vector: number[]) => {
    const length = Math.hypot(...vector)
    return vector.map((value) => value / length)
  }
  const cross = (left: number[], right: number[]) => [
    left[1] * right[2] - left[2] * right[1],
    left[2] * right[0] - left[0] * right[2],
    left[0] * right[1] - left[1] * right[0],
  ]
  const right = normalize(cross(forward, [0, 1, 0]))
  const up = normalize(cross(right, forward))
  const dot = (left: number[], right: number[]) => left[0] * right[0] + left[1] * right[1] + left[2] * right[2]
  const tangentVertical = Math.tan((42 * Math.PI / 180) / 2)
  const tangentHorizontal = tangentVertical * aspect
  let distance = 0

  const points = corners ?? [
    ...[bounds.minX, bounds.maxX].flatMap((x) =>
      [bounds.minY, bounds.maxY].flatMap((y) =>
        [bounds.minZ, bounds.maxZ].map((z) => [x, y, z] as [number, number, number]),
      ),
    ),
  ]
  for (const [x, y, z] of points) {
    const corner = [x - center[0], y - center[1], z - center[2]]
    const depth = dot(corner, direction)
    distance = Math.max(
      distance,
      depth + Math.abs(dot(corner, right)) / tangentHorizontal,
      depth + Math.abs(dot(corner, up)) / tangentVertical,
    )
  }
  return distance
}

function fitOverviewDistanceToBounds(bounds: CampusBounds, aspect: number, buildings: CampusBuilding[]): number {
  const meshCorners = buildings.flatMap((building) => {
    const [x, y, z] = building.position
    const [width, height, depth] = building.size
    const halfWidth = (width + 0.42) / 2
    const halfDepth = (depth + 0.42) / 2
    return [x - halfWidth, x + halfWidth].flatMap((cornerX) =>
      [y, y + height + 0.4].flatMap((cornerY) =>
        [z - halfDepth, z + halfDepth].map((cornerZ) => [cornerX, cornerY, cornerZ] as [number, number, number]),
      ),
    )
  })
  return fitDistanceToBounds(bounds, aspect, CAMPUS_CAMERA_DIRECTION, meshCorners.length > 0 ? meshCorners : undefined) * 1.1
}

function CameraRig({ target, controlsRef, overview, buildings, fitToBounds, fitBounds, resetToken }: {
  target: [number, number, number]
  controlsRef: React.RefObject<OrbitControlsImpl | null>
  overview: boolean
  buildings: CampusBuilding[]
  fitToBounds: boolean
  fitBounds: CampusBounds
  resetToken: number
}) {
  const { camera, size } = useThree()
  const moving = useRef(true)
  const hasOverviewFrame = useRef(false)
  const lastResetToken = useRef(resetToken)
  const fitCenter: [number, number, number] = [
    (fitBounds.minX + fitBounds.maxX) / 2,
    (fitBounds.minY + fitBounds.maxY) / 2,
    (fitBounds.minZ + fitBounds.maxZ) / 2,
  ]
  const direction = overview ? CAMPUS_CAMERA_DIRECTION : FLOOR_CAMERA_DIRECTION
  const directionLength = Math.hypot(...direction)
  const fitDistance = overview
    ? fitOverviewDistanceToBounds(fitBounds, size.height > 0 ? size.width / size.height : 1, buildings)
    : fitDistanceToBounds(fitBounds, size.height > 0 ? size.width / size.height : 1, direction) * 1.05
  const cameraTarget: [number, number, number] = fitToBounds ? fitCenter : target
  const [targetX, targetY, targetZ] = cameraTarget

  useEffect(() => {
    if (!overview) moving.current = true
  }, [fitDistance, fitToBounds, overview, resetToken, targetX, targetY, targetZ])

  useLayoutEffect(() => {
    const resetRequested = lastResetToken.current !== resetToken
    lastResetToken.current = resetToken
    if (!overview || !fitToBounds || size.width <= 0 || size.height <= 0) return

    if (resetRequested && hasOverviewFrame.current) {
      moving.current = true
    } else {
      const destination = {
        x: targetX + direction[0] / directionLength * fitDistance,
        y: targetY + direction[1] / directionLength * fitDistance,
        z: targetZ + direction[2] / directionLength * fitDistance,
      }
      camera.position.set(destination.x, destination.y, destination.z)
      if (controlsRef.current) {
        controlsRef.current.target.set(targetX, targetY, targetZ)
        controlsRef.current.update()
      }
      moving.current = false
    }
    hasOverviewFrame.current = true
  }, [camera, controlsRef, direction, directionLength, fitDistance, fitToBounds, overview, resetToken, size.height, size.width, targetX, targetY, targetZ])

  useFrame((_, delta) => {
    if (!moving.current) return
    const ease = 1 - Math.exp(-delta * 2.2)
    const x = targetX
    const y = targetY
    const z = targetZ
    const destination = fitToBounds
      ? {
        x: x + direction[0] / directionLength * fitDistance,
        y: y + direction[1] / directionLength * fitDistance,
        z: z + direction[2] / directionLength * fitDistance,
      }
      : { x: x + 8.5, y: y + 8.2, z: z + 10 }
    camera.position.lerp(destination, ease)
    if (controlsRef.current) {
      controlsRef.current.target.lerp({ x, y, z }, ease)
      controlsRef.current.update()
      if (camera.position.distanceTo(destination) < 0.035 && controlsRef.current.target.distanceTo({ x, y, z }) < 0.035) {
        moving.current = false
      }
    }
  })
  return null
}

function CampusContents(props: CampusSceneProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const canvasSize = useThree((state) => state.size)
  const selectedBuilding = props.buildings.find((building) => building.id === props.selectedBuildingId)
  const selectedRoom = props.rooms.find((room) => room.id === props.selectedRoomId)
  const selectedBuildingFloors = props.floorLayouts.filter((floor) => floor.building_id === selectedBuilding?.id)
  const selectedFloorLayout = selectedBuildingFloors.find((floor) => floor.floor_number === props.selectedFloor)
  const focusedRoomPosition = selectedRoom ? markerPosition(selectedRoom, props.rooms, props.buildings) : null
  const overview = props.viewMode === 'campus'
  const overviewBounds = buildingBounds(props.buildings)
  const overviewAspect = canvasSize.height > 0 ? canvasSize.width / canvasSize.height : 1
  const overviewFitDistance = fitOverviewDistanceToBounds(overviewBounds, overviewAspect, props.buildings)
  const floorDimensions = getFloorGridDimensions(selectedFloorLayout?.room_ids.length ?? 0)
  const floorBounds: CampusBounds | null = selectedBuilding && selectedFloorLayout
    ? {
      minX: selectedBuilding.position[0] - floorDimensions.width / 2,
      minY: -0.08,
      minZ: selectedBuilding.position[2] - floorDimensions.depth / 2 - 0.8,
      maxX: selectedBuilding.position[0] + floorDimensions.width / 2,
      maxY: 1.05,
      maxZ: selectedBuilding.position[2] + floorDimensions.depth / 2,
    }
    : null
  const fitToBounds = overview || props.viewMode === 'floor'
  const fitBounds = props.viewMode === 'floor' && floorBounds ? floorBounds : overviewBounds
  const focusTarget: [number, number, number] = focusedRoomPosition && props.viewMode === 'campus'
      ? [focusedRoomPosition[0], 0, focusedRoomPosition[2]]
    : selectedBuilding
      ? [selectedBuilding.position[0], props.viewMode === 'floors' ? (selectedBuildingFloors.length - 1) * 0.75 : 0, selectedBuilding.position[2]]
      : [0, 0, 0]
  const routeRoomIds = new Set(props.routes.flatMap((route) => [route.fromRoomId, route.toRoomId]))

  return (
    <>
      <color attach="background" args={['#0E1729']} />
      <fog attach="fog" args={['#0E1729', overview ? 70 : 25, overview ? 150 : 48]} />
      <hemisphereLight args={['#f4f7ff', '#8392aa', overview ? 3 : 1.8]} />
      {overview && <ambientLight intensity={0.8} />}
      <directionalLight position={[-8, 18, 8]} intensity={2.2} />
      <CameraRig target={focusTarget} controlsRef={controlsRef} overview={overview} buildings={props.buildings} fitToBounds={fitToBounds} fitBounds={fitBounds} resetToken={props.cameraResetToken} />
      <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.08} minDistance={9} maxDistance={overview ? Math.max(overviewFitDistance * 1.4, 24) : 70} maxPolarAngle={Math.PI / 2.05} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial color="#0E1729" />
      </mesh>
      {props.viewMode === 'campus' && (
        <>
          <Grid
            args={[100, 100]}
            position={[0, 0.005, 0]}
            cellSize={1}
            cellThickness={0.18}
            sectionSize={4}
            sectionThickness={0.18}
            cellColor="#8CA1C0"
            sectionColor="#8CA1C0"
            fadeDistance={30}
            fadeStrength={1.5}
          />
          <mesh position={[0, 0.015, 8]}><boxGeometry args={[14, 0.025, 7]} /><meshBasicMaterial color="#15233A" /></mesh>
          <mesh position={[0, 0.045, 13]}><boxGeometry args={[1.8, 0.025, 12]} /><meshBasicMaterial color="#33476B" /></mesh>
          <mesh position={[0, 0.05, 8]}><boxGeometry args={[14, 0.025, 1.4]} /><meshBasicMaterial color="#33476B" /></mesh>
          <mesh position={[0, 0.05, 4]}><boxGeometry args={[1.4, 0.025, 1.3]} /><meshBasicMaterial color="#33476B" /></mesh>
          {props.buildings.map((building) => {
            const metrics = buildingMetrics(building, props.rooms)
            return (
              <Building
                key={building.id}
                building={building}
                status={buildingWorstStatus(building, props.rooms, props.statuses)}
                {...metrics}
                selected={building.id === props.selectedBuildingId}
                affected={props.rooms.some((room) => building.source_building_ids.includes(room.building_id) && props.unavailableRoomIds.includes(room.id))}
                onSelect={props.onSelectBuilding}
              />
            )
          })}
          {props.rooms.map((room) => {
            const visible = props.buildings.find((building) => building.id === props.selectedBuildingId)?.source_building_ids.includes(room.building_id)
              || props.unavailableRoomIds.includes(room.id)
              || props.previewRoomIds.includes(room.id)
              || routeRoomIds.has(room.id)
              || room.id === props.selectedRoomId
            if (!visible) return null
            return (
              <RoomMarker
                key={room.id}
                room={room}
                position={markerPosition(room, props.rooms, props.buildings)}
                status={props.statuses[room.id] ?? 'low'}
                affected={props.unavailableRoomIds.includes(room.id)}
                preview={props.previewRoomIds.includes(room.id)}
                receiving={props.reallocatedRoomIds.includes(room.id)}
                selected={room.id === props.selectedRoomId}
                onSelect={props.onSelectRoom}
              />
            )
          })}
          {props.routes.map((route) => {
            const fromRoom = props.rooms.find((room) => room.id === route.fromRoomId)
            const toRoom = props.rooms.find((room) => room.id === route.toRoomId)
            if (!fromRoom || !toRoom) return null
            const from = markerPosition(fromRoom, props.rooms, props.buildings)
            const to = markerPosition(toRoom, props.rooms, props.buildings)
            return <group key={route.classId}><Line points={[[from[0], 0.2, from[2]], [to[0], 0.2, to[2]]]} color="#80d9a4" lineWidth={2} dashed dashSize={0.22} gapSize={0.12} /><mesh position={[to[0], 0.23, to[2]]}><coneGeometry args={[0.13, 0.24, 5]} /><meshBasicMaterial color="#80d9a4" /></mesh></group>
          })}
          <Text position={[-10.4, 0.1, -6.4]} fontSize={0.16} anchorX="left" anchorY="middle" color="#b6c3b8" outlineColor="#131a1a" outlineWidth={0.012}>CAMPUS / NORTH</Text>
        </>
      )}
      {props.viewMode === 'building' && selectedBuilding && (
        <>
          <Building
            building={selectedBuilding}
            status={buildingWorstStatus(selectedBuilding, props.rooms, props.statuses)}
            {...buildingMetrics(selectedBuilding, props.rooms)}
            selected
            affected={props.rooms.some((room) => selectedBuilding.source_building_ids.includes(room.building_id) && props.unavailableRoomIds.includes(room.id))}
            onSelect={props.onSelectBuilding}
          />
          {props.rooms.filter((room) => selectedBuilding.source_building_ids.includes(room.building_id)).map((room) => (
            <RoomMarker
              key={room.id}
              room={room}
              position={markerPosition(room, props.rooms, props.buildings)}
              status={props.statuses[room.id] ?? 'low'}
              affected={props.unavailableRoomIds.includes(room.id)}
              preview={props.previewRoomIds.includes(room.id)}
              selected={room.id === props.selectedRoomId}
              onSelect={props.onSelectRoom}
            />
          ))}
        </>
      )}
      {props.viewMode === 'floors' && selectedBuilding && selectedBuildingFloors.length > 0 && (
        <FloorStack3D
          building={selectedBuilding}
          floors={selectedBuildingFloors}
          selectedFloor={props.selectedFloor}
          onSelectFloor={props.onSelectFloor}
          rooms={props.rooms}
          statuses={props.statuses}
        />
      )}
      {props.viewMode === 'floor' && selectedBuilding && selectedFloorLayout && (
        <FloorRoomPlan3D building={selectedBuilding} floor={selectedFloorLayout} rooms={props.rooms} statuses={props.statuses} selectedRoomId={props.selectedRoomId} onSelectRoom={props.onSelectRoom} />
      )}
    </>
  )
}

export function CampusScene(props: CampusSceneProps) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [10, 12, 15], fov: 42 }}>
      <Suspense fallback={null}>
        <CampusContents {...props} />
      </Suspense>
    </Canvas>
  )
}
