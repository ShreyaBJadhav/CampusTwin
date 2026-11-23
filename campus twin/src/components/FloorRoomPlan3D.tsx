import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Html, Text } from '@react-three/drei'
import { Color, Object3D } from 'three'
import type { InstancedMesh } from 'three'
import { calculate_utilization } from '../api/campusApi'
import { STATUS_COLORS } from '../constants/status'
import type { CampusBuilding, FloorLayout, Room, RoomStatus } from '../types/campus'

interface FloorRoomPlan3DProps {
  building: CampusBuilding
  floor: FloorLayout
  rooms: Room[]
  statuses: Record<string, RoomStatus>
  selectedRoomId: string | null
  onSelectRoom: (roomId: string) => void
}

interface FloorGridDimensions {
  columns: number
  rows: number
  width: number
  depth: number
}

export const FLOOR_GRID_CELL_WIDTH = 1.65
export const FLOOR_GRID_CELL_DEPTH = 1.25

export function getFloorGridDimensions(roomCount: number): FloorGridDimensions {
  const columns = roomCount === 0 ? 1 : Math.ceil(Math.sqrt(roomCount * 1.4))
  const rows = Math.ceil(roomCount / columns)
  return {
    columns,
    rows,
    width: Math.max(columns * FLOOR_GRID_CELL_WIDTH + 0.6, 6.8),
    depth: Math.max(rows * FLOOR_GRID_CELL_DEPTH + 0.6, 4.6),
  }
}

export function getFloorGridPosition(index: number, dimensions: FloorGridDimensions): [number, number] {
  const column = index % dimensions.columns
  const row = Math.floor(index / dimensions.columns)
  return [
    (column - (dimensions.columns - 1) / 2) * FLOOR_GRID_CELL_WIDTH,
    (row - (dimensions.rows - 1) / 2) * FLOOR_GRID_CELL_DEPTH,
  ]
}

const ROOM_WIDTH = 1.1
const ROOM_HEIGHT = 0.28
const ROOM_DEPTH = 0.76
type RoomScale = [number, number, number]
const SEMINAR_SCALE: RoomScale = [1.45, 1, 1.28]

export function FloorRoomPlan3D({ building, floor, rooms, statuses, selectedRoomId, onSelectRoom }: FloorRoomPlan3DProps) {
  const boxesRef = useRef<InstancedMesh>(null)
  const labMarkersRef = useRef<InstancedMesh>(null)
  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null)

  const floorRooms = useMemo(() => {
    const roomsById = new Map(rooms.map((room) => [room.id, room]))
    return floor.room_ids.flatMap((roomId) => {
      const room = roomsById.get(roomId)
      return room ? [room] : []
    })
  }, [floor.room_ids, rooms])
  const dimensions = getFloorGridDimensions(floorRooms.length)
  const roomInstances = useMemo(() => floorRooms.map((room, index) => {
    const [x, z] = getFloorGridPosition(index, dimensions)
    const scale: RoomScale = room.type === 'seminar_hall' ? SEMINAR_SCALE : [1, 1, 1]
    return {
      room,
      x,
      z,
      scale,
      status: statuses[room.id] ?? 'low',
      utilization: calculate_utilization(room).percentage,
    }
  }), [dimensions.columns, dimensions.rows, floorRooms, statuses])
  const labInstances = roomInstances.filter(({ room }) => room.type === 'lab')

  useLayoutEffect(() => {
    const mesh = boxesRef.current
    if (!mesh) return

    const transform = new Object3D()
    roomInstances.forEach(({ x, z, scale, status }, index) => {
      transform.position.set(x, ROOM_HEIGHT / 2 + 0.02, z)
      transform.scale.set(...scale)
      transform.updateMatrix()
      mesh.setMatrixAt(index, transform.matrix)
      mesh.setColorAt(index, new Color(STATUS_COLORS[status]))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [roomInstances])

  useLayoutEffect(() => {
    const mesh = labMarkersRef.current
    if (!mesh) return

    const transform = new Object3D()
    labInstances.forEach(({ x, z, scale }, index) => {
      transform.position.set(x, ROOM_HEIGHT + 0.15, z)
      transform.scale.set(scale[0], 1, scale[2])
      transform.updateMatrix()
      mesh.setMatrixAt(index, transform.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [labInstances])

  const hoveredInstance = roomInstances.find(({ room }) => room.id === hoveredRoomId)
  const selectedInstance = roomInstances.find(({ room }) => room.id === selectedRoomId)

  return (
    <group position={[building.position[0], 0, building.position[2]]}>
      <mesh position={[0, -0.08, 0]} receiveShadow>
        <boxGeometry args={[dimensions.width, 0.16, dimensions.depth]} />
        <meshStandardMaterial color="#1b2a32" roughness={0.9} />
      </mesh>
      <Text position={[0, 0.9, -dimensions.depth / 2 - 0.45]} fontSize={0.3} anchorX="center" anchorY="bottom" color="#d8f0ef" outlineColor="#10191f" outlineWidth={0.02}>
        {`${building.name} / FLOOR ${floor.floor_number}`}
      </Text>
      <Text position={[0, 0.08, -dimensions.depth / 2 + 0.22]} fontSize={0.16} anchorX="center" anchorY="middle" color="#9db1b5" outlineColor="#10191f" outlineWidth={0.012}>
        {`${floorRooms.length} rooms`}
      </Text>
      {roomInstances.length > 0 && (
        <instancedMesh
          ref={boxesRef}
          args={[undefined, undefined, roomInstances.length]}
          onClick={(event) => {
            if (event.instanceId == null) return
            event.stopPropagation()
            const room = roomInstances[event.instanceId]?.room
            if (room) onSelectRoom(room.id)
          }}
          onPointerMove={(event) => {
            if (event.instanceId == null) return
            event.stopPropagation()
            setHoveredRoomId(roomInstances[event.instanceId]?.room.id ?? null)
            document.body.style.cursor = 'pointer'
          }}
          onPointerOut={() => {
            setHoveredRoomId(null)
            document.body.style.cursor = 'auto'
          }}
        >
          <boxGeometry args={[ROOM_WIDTH, ROOM_HEIGHT, ROOM_DEPTH]} />
          <meshStandardMaterial roughness={0.55} metalness={0.02} />
        </instancedMesh>
      )}
      {labInstances.length > 0 && (
        <instancedMesh ref={labMarkersRef} args={[undefined, undefined, labInstances.length]} raycast={() => {}}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial color="#d8f0ef" emissive="#3c9fac" emissiveIntensity={0.4} roughness={0.4} />
        </instancedMesh>
      )}
      {selectedInstance && (
        <mesh
          position={[selectedInstance.x, ROOM_HEIGHT / 2 + 0.02, selectedInstance.z]}
          scale={selectedInstance.scale}
          raycast={() => {}}
        >
          <boxGeometry args={[ROOM_WIDTH + 0.13, ROOM_HEIGHT + 0.13, ROOM_DEPTH + 0.13]} />
          <meshBasicMaterial color="#22d3ee" wireframe />
        </mesh>
      )}
      {hoveredInstance && (
        <Html position={[hoveredInstance.x, 0.8, hoveredInstance.z]} center style={{ pointerEvents: 'none' }}>
          <div className="building-hover-tooltip" role="tooltip">
            <strong className="building-hover-tooltip__name">{hoveredInstance.room.name ?? hoveredInstance.room.id}</strong>
            <span>Type <b>{hoveredInstance.room.type.replace('_', ' ')}</b></span>
            <span>Utilization <b>{hoveredInstance.utilization.toFixed(1)}%</b></span>
          </div>
        </Html>
      )}
    </group>
  )
}
