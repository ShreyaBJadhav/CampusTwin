import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Grid, Line, OrbitControls } from '@react-three/drei'
import { Navigation, PersonStanding } from 'lucide-react'
import { InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Shape, ShapeGeometry, Vector3 } from 'three'
import type { Group } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { getFloorGridDimensions, getFloorGridPosition } from './FloorRoomPlan3D'
import { FloorStack3D } from './FloorStack3D'
import { StatusBadge } from './StatusBadge'
import type { CampusBuilding, FloorLayout, NavigationGraph, NavigationNode, NavigationRoute, Room, RoomStatus } from '../types/campus'

type Point3 = [number, number, number]

interface CameraInsets {
  left: number
  right: number
  top: number
  bottom: number
}

const EMPTY_CAMERA_INSETS: CameraInsets = { left: 0, right: 0, top: 0, bottom: 0 }
const EMPTY_ROUTE_NODES: string[] = []

interface RouteProgress {
  segmentIndex: number
  progress: number
}

interface NavigationSceneProps {
  graph: NavigationGraph
  route: NavigationRoute | null
  buildings: CampusBuilding[]
  rooms: Room[]
  statuses: Record<string, RoomStatus>
  floorLayouts: FloorLayout[]
  onSelectBuilding: (buildingId: string) => void
  onSelectDestination: (nodeId: string) => void
  onCurrentPositionChange: (nodeId: string) => void
  activeStep: number
  cameraInsets: CameraInsets
  stepsOpen: boolean
  isPlaying: boolean
  speed: number
  restartToken: number
  cameraResetToken: number
  onStepChange: (stepIndex: number) => void
  onComplete: () => void
}

interface NavigationOverlayElements {
  marker: HTMLSpanElement | null
  heading: HTMLSpanElement | null
  start: HTMLDivElement | null
  destination: HTMLDivElement | null
  status: HTMLDivElement | null
  buildingLabels: Map<string, HTMLSpanElement>
}

interface NavigationOverlayRef {
  current: NavigationOverlayElements
}

interface NavigationMarkerRef {
  current: Group | null
}

const CAMPUS_CAMERA_DIRECTION: Point3 = [
  Math.sin(35 * Math.PI / 180) * Math.cos(40 * Math.PI / 180),
  Math.sin(40 * Math.PI / 180),
  Math.cos(35 * Math.PI / 180) * Math.cos(40 * Math.PI / 180),
]

interface CameraBounds {
  minX: number
  minY: number
  minZ: number
  maxX: number
  maxY: number
  maxZ: number
}

function getBuildingCameraBounds(buildings: CampusBuilding[]): { bounds: CameraBounds; corners: Point3[] } {
  const bounds: CameraBounds = {
    minX: Infinity,
    minY: Infinity,
    minZ: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
    maxZ: -Infinity,
  }
  const corners = buildings.flatMap((building) => {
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
    return [x - halfWidth, x + halfWidth].flatMap((cornerX) =>
      [y, y + height + 0.4].flatMap((cornerY) =>
        [z - halfDepth, z + halfDepth].map((cornerZ) => [cornerX, cornerY, cornerZ] as Point3),
      ),
    )
  })

  if (buildings.length === 0) {
    bounds.minX = -5
    bounds.minY = 0
    bounds.minZ = -5
    bounds.maxX = 5
    bounds.maxY = 4
    bounds.maxZ = 5
    corners.push(...[-5, 5].flatMap((x) =>
      [0, 4].flatMap((y) =>
        [-5, 5].map((z) => [x, y, z] as Point3),
      ),
    ))
  }
  return { bounds, corners }
}

function getPointCameraBounds(points: Point3[]): { bounds: CameraBounds; corners: Point3[] } {
  const margin = 0.45
  const bounds: CameraBounds = {
    minX: Math.min(...points.map(([x]) => x)) - margin,
    minY: Math.min(...points.map(([, y]) => y)) - margin,
    minZ: Math.min(...points.map(([, , z]) => z)) - margin,
    maxX: Math.max(...points.map(([x]) => x)) + margin,
    maxY: Math.max(...points.map(([, y]) => y)) + margin,
    maxZ: Math.max(...points.map(([, , z]) => z)) + margin,
  }
  const corners = [bounds.minX, bounds.maxX].flatMap((x) =>
    [bounds.minY, bounds.maxY].flatMap((y) =>
      [bounds.minZ, bounds.maxZ].map((z) => [x, y, z] as Point3),
    ),
  )
  return { bounds, corners }
}

function fitCameraFrame(
  bounds: CameraBounds,
  corners: Point3[],
  width: number,
  height: number,
  insets: CameraInsets,
  padding: number,
): { target: Vector3; position: Vector3 } {
  const center = new Vector3(
    (bounds.minX + bounds.maxX) / 2,
    (bounds.minY + bounds.maxY) / 2,
    (bounds.minZ + bounds.maxZ) / 2,
  )
  const direction = new Vector3(...CAMPUS_CAMERA_DIRECTION).normalize()
  const forward = direction.clone().negate()
  const right = forward.clone().cross(new Vector3(0, 1, 0)).normalize()
  const up = right.clone().cross(forward).normalize()
  const aspect = width / height
  const tangentVertical = Math.tan((42 * Math.PI / 180) / 2)
  const safeLeft = Math.min(insets.left, width * 0.4)
  const safeRight = Math.min(insets.right, width * 0.4)
  const safeTop = Math.min(insets.top, height * 0.4)
  const safeBottom = Math.min(insets.bottom, height * 0.4)
  const visibleWidth = Math.max(0.25, 1 - (safeLeft + safeRight) / width)
  const visibleHeight = Math.max(0.25, 1 - (safeTop + safeBottom) / height)
  const tangentHorizontal = tangentVertical * aspect * visibleWidth
  const fittedTangentVertical = tangentVertical * visibleHeight
  let distance = 0

  for (const point of corners) {
    const relative = new Vector3(...point).sub(center)
    distance = Math.max(
      distance,
      relative.dot(direction) + Math.abs(relative.dot(right)) / tangentHorizontal,
      relative.dot(direction) + Math.abs(relative.dot(up)) / fittedTangentVertical,
    )
  }
  distance = Math.max(1, distance) * padding

  const horizontalPixelSpan = 2 * distance * tangentVertical * aspect / width
  const verticalPixelSpan = 2 * distance * tangentVertical / height
  const screenOffsetX = (safeLeft - safeRight) / 2
  const screenOffsetY = (safeBottom - safeTop) / 2
  const target = center
    .addScaledVector(right, -screenOffsetX * horizontalPixelSpan)
    .addScaledVector(up, -screenOffsetY * verticalPixelSpan)
  return { target, position: target.clone().addScaledVector(direction, distance) }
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

function RouteLine({ points, progressRef }: { points: Point3[]; progressRef: { current: RouteProgress } }) {
  const [walkedPoints, setWalkedPoints] = useState<Point3[]>([])
  const refreshElapsed = useRef(0)

  useFrame((_, delta) => {
    refreshElapsed.current += delta
    if (refreshElapsed.current < 0.08) return
    refreshElapsed.current = 0

    const { segmentIndex, progress } = progressRef.current
    const endIndex = Math.min(segmentIndex, points.length - 2)
    const travelled = points.slice(0, endIndex + 1)
    if (points.length > 1 && endIndex >= 0) {
      const from = points[endIndex]
      const to = points[endIndex + 1]
      travelled.push([
        from[0] + (to[0] - from[0]) * progress,
        from[1] + (to[1] - from[1]) * progress,
        from[2] + (to[2] - from[2]) * progress,
      ])
    }
    setWalkedPoints(travelled)
  })

  if (points.length < 2) return null
  return (
    <>
      <Line points={points} color="#45eaff" lineWidth={16} transparent opacity={0.2} depthWrite={false} renderOrder={9} />
      <Line points={points} color="#45eaff" lineWidth={7.8} depthWrite={false} renderOrder={10} />
      {walkedPoints.length > 1 && (
        <Line points={walkedPoints} color="#9aa7b8" lineWidth={7.8} depthWrite={false} renderOrder={11} />
      )}
    </>
  )
}

function RouteChevronFlow({ points }: { points: Point3[] }) {
  const meshRef = useRef<InstancedMesh>(null)
  const elapsed = useRef(0)
  const vector = useMemo(() => new Vector3(), [])
  const scale = useMemo(() => new Vector3(1, 1, 1), [])
  const quaternion = useMemo(() => new Quaternion(), [])
  const matrix = useMemo(() => new Matrix4(), [])
  const axis = useMemo(() => new Vector3(0, 1, 0), [])
  const geometry = useMemo(() => {
    const shape = new Shape()
    shape.moveTo(-0.32, -0.22)
    shape.lineTo(0, 0)
    shape.lineTo(-0.32, 0.22)
    shape.lineTo(-0.42, 0.12)
    shape.lineTo(-0.22, 0)
    shape.lineTo(-0.42, -0.12)
    shape.closePath()
    const chevron = new ShapeGeometry(shape)
    chevron.rotateX(-Math.PI / 2)
    return chevron
  }, [])
  const material = useMemo(() => new MeshBasicMaterial({
    color: '#d8fcff',
    depthTest: false,
    toneMapped: false,
  }), [])
  const path = useMemo(() => {
    const lengths = points.slice(1).map((point, index) =>
      new Vector3(...point).distanceTo(new Vector3(...points[index])),
    )
    const total = lengths.reduce((sum, length) => sum + length, 0)
    return { lengths, total }
  }, [points])
  const count = Math.min(40, Math.max(2, Math.floor(path.total / 1.5)))

  useFrame((_, delta) => {
    if (!meshRef.current || path.total <= 0) return
    elapsed.current = (elapsed.current + delta * 1.6) % path.total
    const spacing = path.total / count

    for (let index = 0; index < count; index += 1) {
      let distance = (index * spacing + elapsed.current) % path.total
      let segmentIndex = 0
      while (segmentIndex < path.lengths.length - 1 && distance > path.lengths[segmentIndex]) {
        distance -= path.lengths[segmentIndex]
        segmentIndex += 1
      }

      const from = points[segmentIndex]
      const to = points[segmentIndex + 1]
      const segmentLength = path.lengths[segmentIndex]
      const amount = segmentLength > 0 ? distance / segmentLength : 0
      vector.set(
        from[0] + (to[0] - from[0]) * amount,
        Math.max(from[1], to[1]) + 0.2,
        from[2] + (to[2] - from[2]) * amount,
      )
      quaternion.setFromAxisAngle(axis, Math.atan2(-(to[2] - from[2]), to[0] - from[0]))
      matrix.compose(vector, quaternion, scale)
      meshRef.current.setMatrixAt(index, matrix)
    }
    meshRef.current.instanceMatrix.needsUpdate = true
  })

  if (points.length < 2) return null
  return <instancedMesh ref={meshRef} args={[geometry, material, count]} frustumCulled={false} renderOrder={12} />
}

function PersonMarker({
  points,
  segmentDistances,
  stepIndices,
  progressRef,
  markerRef,
  overlayElements,
  isPlaying,
  speed,
  restartToken,
  onStepChange,
  onComplete,
}: {
  points: Point3[]
  segmentDistances: number[]
  stepIndices: number[]
  progressRef: { current: RouteProgress }
  markerRef: NavigationMarkerRef
  overlayElements: NavigationOverlayRef
  isPlaying: boolean
  speed: number
  restartToken: number
  onStepChange: (stepIndex: number) => void
  onComplete: () => void
}) {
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
    if (!markerRef.current) return
    if (segments.total === 0) {
      if (segments.coordinates[0]) {
        markerRef.current.position.set(segments.coordinates[0].x, segments.coordinates[0].y + 0.55, segments.coordinates[0].z)
      }
      overlayElements.current.heading?.style.setProperty('--travel-heading', '0deg')
      progressRef.current = { segmentIndex: 0, progress: 0 }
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
    markerRef.current.position.set(vector.x, vector.y + 0.55, vector.z)
    const from = segments.coordinates[segmentIndex]
    const to = segments.coordinates[segmentIndex + 1]
    const headingDegrees = Math.atan2(to.x - from.x, -(to.z - from.z)) * 180 / Math.PI
    overlayElements.current.heading?.style.setProperty('--travel-heading', `${headingDegrees}deg`)
    progressRef.current = { segmentIndex, progress }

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

  return <group ref={markerRef} raycast={() => null} />
}

function CurrentPositionTracker({
  points,
  progressRef,
  nodePositions,
  onCurrentPositionChange,
}: {
  points: Point3[]
  progressRef: { current: RouteProgress }
  nodePositions: Map<string, Point3>
  onCurrentPositionChange: (nodeId: string) => void
}) {
  const point = useMemo(() => new Vector3(), [])
  const nearestNodeId = useRef<string | null>(null)

  useFrame(() => {
    if (points.length === 0) return
    const lastIndex = points.length - 1
    const segmentIndex = Math.max(0, Math.min(progressRef.current.segmentIndex, lastIndex))
    const from = points[segmentIndex]
    const to = points[Math.min(segmentIndex + 1, lastIndex)]
    const progress = segmentIndex === lastIndex ? 0 : progressRef.current.progress
    point.set(
      from[0] + (to[0] - from[0]) * progress,
      from[1] + (to[1] - from[1]) * progress,
      from[2] + (to[2] - from[2]) * progress,
    )

    let closestId: string | null = null
    let closestDistance = Number.POSITIVE_INFINITY
    for (const [nodeId, position] of nodePositions) {
      const dx = point.x - position[0]
      const dy = point.y - position[1]
      const dz = point.z - position[2]
      const distance = dx * dx + dy * dy + dz * dz
      if (distance < closestDistance) {
        closestDistance = distance
        closestId = nodeId
      }
    }
    if (closestId && closestId !== nearestNodeId.current) {
      nearestNodeId.current = closestId
      onCurrentPositionChange(closestId)
    }
  })

  return null
}

function NavigationOverlayProjector({
  buildings,
  dimmedBuildingIds,
  hiddenBuildingId,
  start,
  destination,
  markerRef,
  markerVisible,
  statusPosition,
  statusVisible,
  overlayElements,
}: {
  buildings: CampusBuilding[]
  dimmedBuildingIds: Set<string>
  hiddenBuildingId: string | null
  start: Point3 | undefined
  destination: Point3 | undefined
  markerRef: NavigationMarkerRef
  markerVisible: boolean
  statusPosition: Point3 | null
  statusVisible: boolean
  overlayElements: NavigationOverlayRef
}) {
  const { camera, size } = useThree()
  const labelPositions = useMemo(() => buildings.map((building) =>
    new Vector3(
      building.position[0],
      building.position[1] + building.size[1] + 0.62,
      building.position[2],
    ),
  ), [buildings])

  useFrame(() => {
    const candidates = labelPositions.flatMap((position, index) => {
      const element = overlayElements.current.buildingLabels.get(buildings[index].id)
      if (!element) return []
      const projected = position.clone().project(camera)
      const rect = element.getBoundingClientRect()
      return [{
        buildingId: buildings[index].id,
        element,
        x: (projected.x + 1) * size.width / 2,
        y: (1 - projected.y) * size.height / 2,
        width: rect.width,
        height: rect.height,
        depth: camera.position.distanceTo(position),
        onScreen: buildings[index].id !== hiddenBuildingId
          && projected.z >= -1 && projected.z <= 1
          && projected.x >= -1 && projected.x <= 1
          && projected.y >= -1 && projected.y <= 1,
      }]
    }).sort((left, right) => left.depth - right.depth)
    const occupied: Array<{ x: number; y: number; width: number; height: number }> = []

    for (const candidate of candidates) {
      const overlaps = occupied.some((other) =>
        Math.abs(candidate.x - other.x) < (candidate.width + other.width) / 2 + 8
        && Math.abs(candidate.y - other.y) < (candidate.height + other.height) / 2 + 5,
      )
      const visible = candidate.onScreen && !overlaps
      candidate.element.style.left = `${candidate.x}px`
      candidate.element.style.top = `${candidate.y}px`
      candidate.element.style.visibility = visible ? 'visible' : 'hidden'
      candidate.element.classList.toggle(
        'navigation-building-label--dimmed',
        dimmedBuildingIds.has(candidate.buildingId),
      )
      if (visible) occupied.push(candidate)
    }

    const projectElement = (element: HTMLElement | null, position: Point3 | null | undefined, visible: boolean) => {
      if (!element || !position) {
        if (element) element.style.visibility = 'hidden'
        return
      }
      const projected = new Vector3(...position).project(camera)
      const onScreen = projected.z >= -1 && projected.z <= 1
        && projected.x >= -1 && projected.x <= 1
        && projected.y >= -1 && projected.y <= 1
      element.style.visibility = visible && onScreen ? 'visible' : 'hidden'
      element.style.left = `${(projected.x + 1) * size.width / 2}px`
      element.style.top = `${(1 - projected.y) * size.height / 2}px`
    }

    const markerPosition = markerRef.current?.position
    projectElement(overlayElements.current.start, start ?? null, start !== undefined)
    projectElement(overlayElements.current.destination, destination ?? null, destination !== undefined)
    projectElement(
      overlayElements.current.marker,
      markerPosition ? [markerPosition.x, markerPosition.y, markerPosition.z] : null,
      markerVisible,
    )
    projectElement(overlayElements.current.status, statusPosition, statusVisible)
  })

  return null
}

function NavigationBuilding({
  building,
  dimmed,
  onSelect,
}: {
  building: CampusBuilding
  dimmed: boolean
  onSelect: (buildingId: string) => void
}) {
  const [width, height, depth] = building.size
  const opacity = dimmed ? 0.26 : 1
  return (
    <group
      position={building.position}
      onClick={(event) => {
        if (event.delta > 5) return
        event.stopPropagation()
        onSelect(building.id)
      }}
      onPointerOver={() => { document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = 'auto' }}
    >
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
    </group>
  )
}

function NavigationCamera({
  buildings,
  routePoints,
  routeActive,
  routeKey,
  frameInsets,
  stepsOpen,
  indoorTarget,
  indoorFocusKey,
  isPlaying,
  cameraResetToken,
  controlsRef,
}: {
  buildings: CampusBuilding[]
  routePoints: Point3[]
  routeActive: boolean
  routeKey: string
  frameInsets: CameraInsets
  stepsOpen: boolean
  indoorTarget: Point3 | null
  indoorFocusKey: string | null
  isPlaying: boolean
  cameraResetToken: number
  controlsRef: React.RefObject<OrbitControlsImpl | null>
}) {
  const { camera, size } = useThree()
  const moving = useRef(false)
  const hasInitialFrame = useRef(false)
  const lastFrameKey = useRef('')
  const lastRouteKey = useRef(routeKey)
  const lastResetToken = useRef(cameraResetToken)
  const forceCampusFrame = useRef(false)
  const moveTarget = useRef(new Vector3(0, 0, 0))
  const movePosition = useRef(new Vector3(10, 12, 15))

  useLayoutEffect(() => {
    if (size.width <= 0 || size.height <= 0) return
    const routeChanged = routeKey !== lastRouteKey.current
    const resetRequested = cameraResetToken !== lastResetToken.current
    if (routeChanged) forceCampusFrame.current = false
    if (resetRequested && !routeChanged) forceCampusFrame.current = true
    if (isPlaying) forceCampusFrame.current = false
    lastRouteKey.current = routeKey
    lastResetToken.current = cameraResetToken

    const mode = forceCampusFrame.current
      ? 'campus'
      : indoorTarget
        ? 'indoor'
        : routeActive && routePoints.length > 0
          ? 'route'
          : 'campus'
    const frameKey = [
      mode,
      routeKey,
      indoorFocusKey ?? '',
      size.width,
      size.height,
      frameInsets.left,
      frameInsets.right,
      frameInsets.top,
      frameInsets.bottom,
      stepsOpen,
      cameraResetToken,
    ].join('|')
    if (frameKey === lastFrameKey.current) return
    lastFrameKey.current = frameKey

    let target: Vector3
    let position: Vector3
    if (mode === 'indoor' && indoorTarget) {
      target = new Vector3(...indoorTarget)
      position = new Vector3(indoorTarget[0] + 8.5, indoorTarget[1] + 7, indoorTarget[2] + 10)
    } else {
      const { bounds: campusBounds, corners: campusCorners } = getBuildingCameraBounds(buildings)
      const { bounds: routeBounds, corners: routeCorners } = routePoints.length > 0
        ? getPointCameraBounds(routePoints)
        : { bounds: campusBounds, corners: campusCorners }
      const frame = mode === 'route'
        ? fitCameraFrame(routeBounds, routeCorners, size.width, size.height, frameInsets, 1.15)
        : fitCameraFrame(campusBounds, campusCorners, size.width, size.height, EMPTY_CAMERA_INSETS, 1.1)
      target = frame.target
      position = frame.position
    }

    moveTarget.current.copy(target)
    movePosition.current.copy(position)
    if (!hasInitialFrame.current) {
      camera.position.copy(position)
      camera.updateProjectionMatrix()
      if (controlsRef.current) {
        controlsRef.current.target.copy(target)
        controlsRef.current.update()
      }
      moving.current = false
      hasInitialFrame.current = true
    } else {
      moving.current = true
    }
  }, [
    buildings,
    camera,
    cameraResetToken,
    controlsRef,
    frameInsets.bottom,
    frameInsets.left,
    frameInsets.right,
    frameInsets.top,
    indoorFocusKey,
    isPlaying,
    routeActive,
    routeKey,
    size.height,
    size.width,
    stepsOpen,
  ])

  useFrame((_, delta) => {
    if (!moving.current) return
    const ease = 1 - Math.exp(-delta * 2.2)
    camera.position.lerp(movePosition.current, ease)
    if (controlsRef.current) {
      controlsRef.current.target.lerp(moveTarget.current, ease)
      controlsRef.current.update()
      if (camera.position.distanceTo(movePosition.current) < 0.035 && controlsRef.current.target.distanceTo(moveTarget.current) < 0.035) {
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
  onSelectBuilding,
  onSelectDestination,
  onCurrentPositionChange,
  activeStep,
  cameraInsets,
  stepsOpen,
  isPlaying,
  speed,
  restartToken,
  cameraResetToken,
  onStepChange,
  onComplete,
  overlayElements,
}: NavigationSceneProps & { overlayElements: NavigationOverlayRef }) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const markerRef = useRef<Group>(null)
  const routeProgressRef = useRef<RouteProgress>({ segmentIndex: 0, progress: 0 })
  const positions = useMemo(
    () => buildNodePositions(graph, buildings, rooms, floorLayouts),
    [buildings, floorLayouts, graph, rooms],
  )
  const routeNodes = route?.path_nodes ?? EMPTY_ROUTE_NODES
  const routeKey = routeNodes.join(':')
  const graphNodesById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes])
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
  const destinationFloorRooms = useMemo(() => destinationFloor
    ? destinationFloor.room_ids.flatMap((id) => {
      const room = rooms.find((item) => item.id === id)
      return room ? [room] : []
    })
    : [], [destinationFloor, rooms])
  const destinationRoomIndex = destinationFloorRooms.findIndex((room) => room.id === destinationRoom?.id)
  const destinationFloorDimensions = getFloorGridDimensions(destinationFloorRooms.length)
  const [destinationRoomX, destinationRoomZ] = destinationRoomIndex >= 0
    ? getFloorGridPosition(destinationRoomIndex, destinationFloorDimensions)
    : [0, 0]
  const buildingFloors = useMemo(() => floorLayouts
    .filter((floor) => floor.building_id === destinationBuilding?.id)
    .sort((left, right) => left.floor_number - right.floor_number), [destinationBuilding?.id, floorLayouts])
  const destinationStackIndex = buildingFloors.findIndex((floor) => floor.floor_number === destinationFloorNumber)
  const activeRouteNode = graphNodesById.get(routeNodes[Math.min(activeStep, Math.max(routeNodes.length - 1, 0))])
  const activeFloorNumber = activeRouteNode?.floor ?? destinationFloorNumber ?? null
  const hasEnteredDestinationBuilding = Boolean(
    destinationBuilding
    && destinationRoom
    && destinationFloor
    && destinationRoomIndex >= 0
    && activeStep > 0
    && routeNodes.slice(0, Math.min(activeStep + 1, routeNodes.length)).some((id) => {
      const node = graphNodesById.get(id)
      return node?.building_id != null && destinationBuilding.source_building_ids.includes(node.building_id)
    }),
  )
  const indoorTarget: Point3 | null = useMemo(() => hasEnteredDestinationBuilding && destinationBuilding
    ? [
      destinationBuilding.position[0] + destinationRoomX,
      destinationBuilding.position[1] + destinationStackIndex * 1.5 + 0.16,
      destinationBuilding.position[2] + destinationRoomZ,
    ]
    : null, [destinationBuilding, destinationRoomX, destinationRoomZ, destinationStackIndex, hasEnteredDestinationBuilding])
  const statusPosition: Point3 | null = destinationBuilding && destinationRoom
    ? [
      destinationBuilding.position[0] + destinationRoomX,
      destinationBuilding.position[1] + destinationStackIndex * 1.5 + 0.78,
      destinationBuilding.position[2] + destinationRoomZ,
    ]
    : null
  const indoorFocusKey = indoorTarget && destinationRoom
    ? `${routeKey}:${destinationRoom.id}`
    : null
  const routeEntries = useMemo(() => routeNodes.flatMap((id, index) => {
    const point = positions.get(id)
    const node = graphNodesById.get(id)
    if (!point) return []
    if (hasEnteredDestinationBuilding && destinationBuilding && node?.building_id != null
      && destinationBuilding.source_building_ids.includes(node.building_id) && node.floor != null) {
      const floorIndex = buildingFloors.findIndex((floor) => floor.floor_number === node.floor)
      if (floorIndex >= 0) return [{ id, index, point: [point[0], destinationBuilding.position[1] + floorIndex * 1.5 + 0.14, point[2]] as Point3 }]
    }
    return [{ id, index, point }]
  }), [buildingFloors, destinationBuilding, graphNodesById, hasEnteredDestinationBuilding, positions, routeNodes])
  const routePoints = useMemo(() => routeEntries.map((entry) => entry.point), [routeEntries])
  const ribbonPoints = useMemo(() => routePoints.map(
    ([x, y, z]) => [x, y + 0.12, z] as Point3,
  ), [routePoints])
  const segmentDistances = useMemo(() => routeEntries.slice(1).map((entry, index) => {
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
  }), [graph.edges, routeEntries, routeNodes])
  const routeStepIndices = useMemo(() => routeEntries.map((entry) => entry.index), [routeEntries])
  const routeSourceBuildingIds = useMemo(() => new Set(graph.nodes
    .filter((node) => routeNodes.includes(node.id) && node.building_id)
    .map((node) => node.building_id as string)), [graph.nodes, routeNodes])
  const activeBuildingIds = useMemo(() => new Set(buildings
    .filter((building) => building.source_building_ids.some((id) => routeSourceBuildingIds.has(id)))
    .map((building) => building.id)), [buildings, routeSourceBuildingIds])
  const dimmedBuildingIds = useMemo(() => new Set(buildings
    .filter((building) => routeNodes.length > 0
      && building.id !== destinationBuilding?.id
      && !activeBuildingIds.has(building.id))
    .map((building) => building.id)), [activeBuildingIds, buildings, destinationBuilding?.id, routeNodes.length])
  const visibleBuildings = useMemo(() => buildings.filter((building) =>
    !(building.id === destinationBuilding?.id && hasEnteredDestinationBuilding),
  ), [buildings, destinationBuilding?.id, hasEnteredDestinationBuilding])
  const start = routeEntries.find((entry) => entry.index === 0)?.point
  const destination = routeEntries.find((entry) => entry.index === routeNodes.length - 1)?.point

  return (
    <>
      <color attach="background" args={['#0E1729']} />
      <fog attach="fog" args={['#0E1729', 70, 145]} />
      <hemisphereLight args={['#f4f7ff', '#8392aa', 2.4]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[-8, 18, 8]} intensity={1.8} />
      <NavigationCamera
        buildings={buildings}
        routePoints={routePoints}
        routeActive={routeNodes.length > 0}
        routeKey={routeKey}
        frameInsets={cameraInsets}
        stepsOpen={stepsOpen}
        indoorTarget={indoorTarget}
        indoorFocusKey={indoorFocusKey}
        isPlaying={isPlaying}
        cameraResetToken={cameraResetToken}
        controlsRef={controlsRef}
      />
      <NavigationOverlayProjector
        buildings={buildings}
        dimmedBuildingIds={dimmedBuildingIds}
        hiddenBuildingId={hasEnteredDestinationBuilding ? destinationBuilding?.id ?? null : null}
        start={start}
        destination={destination}
        markerRef={markerRef}
        markerVisible={routePoints.length > 0}
        statusPosition={statusPosition}
        statusVisible={Boolean(indoorTarget && destinationRoom && statuses[destinationRoom.id])}
        overlayElements={overlayElements}
      />
      <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.08} minDistance={9} maxDistance={250} maxPolarAngle={Math.PI / 2.05} />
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
      {visibleBuildings.map((building) => (
        <NavigationBuilding
          key={building.id}
          building={building}
          dimmed={dimmedBuildingIds.has(building.id)}
          onSelect={onSelectBuilding}
        />
      ))}
      {hasEnteredDestinationBuilding && destinationBuilding && destinationFloor && (
        <>
          <FloorStack3D
            building={destinationBuilding}
            floors={buildingFloors}
            selectedFloor={destinationFloorNumber ?? null}
            onSelectFloor={() => undefined}
            rooms={rooms}
            statuses={statuses}
            routePlaying={isPlaying}
            activeFloorNumber={activeFloorNumber}
          />
          <group position={destinationBuilding.position}>
            {destinationFloorRooms.map((room, index) => {
              if (graphNodesById.get(room.id)?.type !== 'room') return null
              const [roomX, roomZ] = getFloorGridPosition(index, destinationFloorDimensions)
              return (
                <mesh
                  key={room.id}
                  position={[roomX, destinationStackIndex * 1.5 + 0.18, roomZ]}
                  userData={{ navigationRoomTarget: true }}
                  onClick={(event) => {
                    if (event.delta > 5) return
                    event.stopPropagation()
                    onSelectDestination(room.id)
                  }}
                  onPointerOver={() => { document.body.style.cursor = 'pointer' }}
                  onPointerOut={() => { document.body.style.cursor = 'auto' }}
                >
                  <boxGeometry args={[1.6, 0.2, 1.2]} />
                  <meshBasicMaterial transparent opacity={0} colorWrite={false} depthWrite={false} />
                </mesh>
              )
            })}
          </group>
        </>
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
        </group>
      )}
      {route && ribbonPoints.length > 1 && (
        <>
          <RouteLine key={routeKey} points={ribbonPoints} progressRef={routeProgressRef} />
          <RouteChevronFlow points={ribbonPoints} />
        </>
      )}
      <PersonMarker
        points={routePoints}
        segmentDistances={segmentDistances}
        stepIndices={routeStepIndices}
        progressRef={routeProgressRef}
        markerRef={markerRef}
        overlayElements={overlayElements}
        isPlaying={isPlaying}
        speed={speed}
        restartToken={restartToken}
        onStepChange={onStepChange}
        onComplete={onComplete}
      />
      {routePoints.length > 0 && (
        <CurrentPositionTracker
          key={`current-position-${routeKey}`}
          points={routePoints}
          progressRef={routeProgressRef}
          nodePositions={positions}
          onCurrentPositionChange={onCurrentPositionChange}
        />
      )}
    </>
  )
}

export function NavigationScene(props: NavigationSceneProps) {
  const overlayElements = useRef<NavigationOverlayElements>({
    marker: null,
    heading: null,
    start: null,
    destination: null,
    status: null,
    buildingLabels: new Map(),
  })
  const graphNodesById = new Map(props.graph.nodes.map((node) => [node.id, node]))
  const startName = graphNodesById.get(props.route?.path_nodes[0] ?? '')?.name ?? ''
  const destinationName = graphNodesById.get(props.route?.path_nodes.at(-1) ?? '')?.name ?? ''
  const destinationNode = graphNodesById.get(props.route?.path_nodes.at(-1) ?? '')
  const destinationRoom = destinationNode?.type === 'room'
    ? props.rooms.find((room) => room.id === destinationNode.id)
    : undefined
  const destinationStatus = destinationRoom ? props.statuses[destinationRoom.id] : undefined

  return (
    <div className="navigation-scene-layer">
      <Canvas className="navigation-map-canvas" dpr={[1, 1.5]} camera={{ position: [10, 12, 15], fov: 42 }}>
        <NavigationSceneContents {...props} overlayElements={overlayElements} />
      </Canvas>
      <div className="navigation-html-overlay">
        {props.buildings.map((building) => (
          <span
            key={building.id}
            ref={(element) => {
              if (element) overlayElements.current.buildingLabels.set(building.id, element)
              else overlayElements.current.buildingLabels.delete(building.id)
            }}
            className="navigation-building-label"
          >
            {building.name}
          </span>
        ))}
        <div
          ref={(element) => { overlayElements.current.start = element }}
          className="navigation-endpoint navigation-endpoint--start"
        >
          <span className="navigation-endpoint__pin" aria-hidden="true" />
          <span className="navigation-endpoint__label">{`START · ${startName}`}</span>
        </div>
        <div
          ref={(element) => { overlayElements.current.destination = element }}
          className="navigation-endpoint navigation-endpoint--destination"
        >
          <span className="navigation-endpoint__pin" aria-hidden="true" />
          <span className="navigation-endpoint__label">{`DESTINATION · ${destinationName}`}</span>
        </div>
        <span
          ref={(element) => { overlayElements.current.marker = element }}
          className="navigation-person-marker"
          aria-label="Simulated pedestrian"
        >
          <span
            ref={(element) => { overlayElements.current.heading = element }}
            className="navigation-person-heading"
            aria-label="Direction of travel"
          >
            <Navigation size={13} strokeWidth={2.8} />
          </span>
          <PersonStanding size={26} strokeWidth={2.2} aria-hidden="true" />
        </span>
        <div ref={(element) => { overlayElements.current.status = element }} className="navigation-status-overlay">
          {destinationStatus ? <StatusBadge status={destinationStatus} /> : null}
        </div>
      </div>
    </div>
  )
}
