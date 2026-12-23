import { useLayoutEffect, useMemo, useRef } from 'react'
import { Billboard, Html } from '@react-three/drei'
import { Color, Object3D } from 'three'
import type { InstancedMesh } from 'three'
import { STATUS_COLORS } from '../constants/status'
import type { CampusBuilding, FloorLayout, Room, RoomStatus } from '../types/campus'
import { getFloorGridDimensions, getFloorGridPosition } from './FloorRoomPlan3D'

interface FloorStack3DProps {
  building: CampusBuilding
  floors: FloorLayout[]
  selectedFloor: number | null
  onSelectFloor: (floorNumber: number) => void
  rooms?: Room[]
  statuses?: Record<string, RoomStatus>
  routePlaying?: boolean
  activeFloorNumber?: number | null
}

function FloorRoomInstances({
  floor,
  rooms,
  statuses,
  dimmed,
}: {
  floor: FloorLayout
  rooms: Room[]
  statuses: Record<string, RoomStatus>
  dimmed: boolean
}) {
  const boxesRef = useRef<InstancedMesh>(null)
  const labMarkersRef = useRef<InstancedMesh>(null)
  const roomsById = useMemo(() => new Map(rooms.map((room) => [room.id, room])), [rooms])
  const floorRooms = useMemo(() => floor.room_ids.flatMap((roomId) => {
    const room = roomsById.get(roomId)
    return room ? [room] : []
  }), [floor.room_ids, roomsById])
  const dimensions = getFloorGridDimensions(floorRooms.length)
  const roomInstances = useMemo(() => floorRooms.map((room, index) => {
    const [x, z] = getFloorGridPosition(index, dimensions)
    return {
      room,
      x,
      z,
      scale: room.type === 'seminar_hall' ? [1.45, 1, 1.28] as [number, number, number] : [1, 1, 1] as [number, number, number],
      status: statuses[room.id] ?? 'low',
    }
  }), [dimensions, floorRooms, statuses])
  const labInstances = roomInstances.filter(({ room }) => room.type === 'lab')

  useLayoutEffect(() => {
    const mesh = boxesRef.current
    if (!mesh) return
    const transform = new Object3D()
    roomInstances.forEach(({ x, z, scale, status }, index) => {
      transform.position.set(x, 0.16, z)
      transform.scale.set(...scale)
      transform.updateMatrix()
      mesh.setMatrixAt(index, transform.matrix)
      mesh.setColorAt(index, new Color(STATUS_COLORS[status]))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [roomInstances])

  useLayoutEffect(() => {
    const mesh = labMarkersRef.current
    if (!mesh) return
    const transform = new Object3D()
    labInstances.forEach(({ x, z, scale }, index) => {
      transform.position.set(x, 0.39, z)
      transform.scale.set(scale[0], 1, scale[2])
      transform.updateMatrix()
      mesh.setMatrixAt(index, transform.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }, [labInstances])

  if (roomInstances.length === 0) return null

  return (
    <>
      <instancedMesh
        ref={boxesRef}
        args={[undefined, undefined, roomInstances.length]}
        raycast={() => {}}
      >
        <boxGeometry args={[1.1, 0.28, 0.76]} />
        <meshStandardMaterial
          transparent={dimmed}
          opacity={dimmed ? 0.4 : 1}
          roughness={0.55}
          metalness={0.02}
        />
      </instancedMesh>
      {labInstances.length > 0 && (
        <instancedMesh ref={labMarkersRef} args={[undefined, undefined, labInstances.length]} raycast={() => {}}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial
            color="#d8f0ef"
            emissive="#3c9fac"
            emissiveIntensity={dimmed ? 0.1 : 0.4}
            transparent={dimmed}
            opacity={dimmed ? 0.4 : 1}
            roughness={0.4}
          />
        </instancedMesh>
      )}
    </>
  )
}

export function FloorStack3D({
  building,
  floors,
  selectedFloor,
  onSelectFloor,
  rooms = [],
  statuses = {},
  routePlaying = false,
  activeFloorNumber = null,
}: FloorStack3DProps) {
  const sortedFloors = [...floors].sort((left, right) => left.floor_number - right.floor_number)

  return (
    <group position={building.position}>
      {sortedFloors.map((floor, index) => {
        const y = index * 1.5
        const selected = floor.floor_number === selectedFloor
        const dimmed = routePlaying && activeFloorNumber !== null && floor.floor_number !== activeFloorNumber
        return (
          <group
            key={floor.floor_number}
            position={[0, y, 0]}
            onClick={(event) => {
              if (event.delta > 5) return
              if (event.intersections.some(({ object }) => object.userData.navigationRoomTarget)) return
              event.stopPropagation()
              onSelectFloor(floor.floor_number)
            }}
            onPointerOver={() => { document.body.style.cursor = 'pointer' }}
            onPointerOut={() => { document.body.style.cursor = 'auto' }}
          >
            <mesh position={[0, 0, 0]} castShadow>
              <boxGeometry args={[8.4, 0.22, 6.2]} />
              <meshStandardMaterial
                color={selected ? '#327b91' : '#293c48'}
                emissive={selected ? '#174a58' : '#101d25'}
                emissiveIntensity={dimmed ? 0.15 : 0.5}
                transparent={dimmed}
                opacity={dimmed ? 0.4 : 1}
                roughness={0.68}
              />
            </mesh>
            <mesh position={[0, 0.13, 0]}>
              <boxGeometry args={[8.55, 0.035, 6.35]} />
              <meshBasicMaterial color={selected ? '#5ae0ef' : '#526977'} transparent={dimmed} opacity={dimmed ? 0.4 : 1} wireframe />
            </mesh>
            {Array.from({ length: 8 }, (_, windowIndex) => (
              <mesh key={windowIndex} position={[-3.3 + windowIndex * 0.94, 0.18, 3.12]}>
                <boxGeometry args={[0.45, 0.12, 0.035]} />
                <meshBasicMaterial color={selected ? '#7ae7ed' : '#8da4a8'} />
              </mesh>
            ))}
            <FloorRoomInstances
              floor={floor}
              rooms={rooms}
              statuses={statuses}
              dimmed={dimmed}
            />
            <Billboard position={[0, 0.78, -2.65]} follow>
              <Html center transform={false} style={{ pointerEvents: 'none' }}>
                <div className={`floor-billboard-label${selected ? ' is-selected' : ''}${dimmed ? ' is-dimmed' : ''}`}>
                  {`Floor ${floor.floor_number} · ${floor.room_ids.length} rooms`}
                </div>
              </Html>
            </Billboard>
          </group>
        )
      })}
      <Billboard position={[0, sortedFloors.length * 1.5 + 0.95, 0]} follow>
        <Html center transform={false} style={{ pointerEvents: 'none' }}>
          <div className="floor-view-title">{building.name} / EXPLODED FLOORS</div>
        </Html>
      </Billboard>
    </group>
  )
}
