import { useState } from 'react'
import { Html, Text } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import type { CampusBuilding as CampusBuildingData, RoomStatus } from '../types/campus'
import { STATUS_COLORS, STATUS_LABELS } from '../constants/status'

interface BuildingProps {
  building: CampusBuildingData
  status: RoomStatus
  roomCount: number
  utilization: number
  selected: boolean
  affected: boolean
  onSelect: (buildingId: string) => void
}

const BUILDING_STATUS_COLORS: Record<RoomStatus, string> = {
  low: '#34D399',
  normal: '#38BDF8',
  high: '#FBBF24',
  overloaded: '#F87171',
}

const TOOLTIP_WIDTH = 220
const TOOLTIP_OFFSET = 16

export function Building({ building, status, roomCount, utilization, selected, affected, onSelect }: BuildingProps) {
  const [hovered, setHovered] = useState(false)
  const [tooltipPointer, setTooltipPointer] = useState<{ x: number; y: number } | null>(null)
  const canvasWidth = useThree((state) => state.size.width)
  const [width, height, depth] = building.size
  const windowRows = Math.max(2, building.floors)
  const windowColumns = 4
  const statusColor = BUILDING_STATUS_COLORS[status]
  const ringThickness = 0.08
  const ringHeight = 0.2
  const ringY = ringHeight / 2
  const tooltipLeft = tooltipPointer && tooltipPointer.x + TOOLTIP_OFFSET + TOOLTIP_WIDTH > canvasWidth
    ? Math.max(8, tooltipPointer.x - TOOLTIP_OFFSET - TOOLTIP_WIDTH)
    : (tooltipPointer?.x ?? 0) + TOOLTIP_OFFSET

  return (
    <group
      position={building.position}
      onClick={(event) => {
        event.stopPropagation()
        onSelect(building.id)
      }}
      onPointerOver={() => {
        setHovered(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerMove={(event) => {
        setTooltipPointer({ x: event.nativeEvent.offsetX, y: event.nativeEvent.offsetY })
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = 'auto'
      }}
    >
      {hovered && tooltipPointer && (
        <Html
          position={[0, 0, 0]}
          fullscreen
          calculatePosition={(_object, _camera, size) => [size.width / 2, size.height / 2]}
          style={{ pointerEvents: 'none' }}
        >
          <div
            className="building-hover-tooltip"
            role="tooltip"
            style={{ left: tooltipLeft, top: tooltipPointer.y + TOOLTIP_OFFSET }}
          >
            <strong className="building-hover-tooltip__name">{building.name}</strong>
            <span>Rooms <b>{roomCount}</b></span>
            <span>Utilization <b>{utilization.toFixed(1)}%</b></span>
            <span>Worst status <b style={{ color: STATUS_COLORS[status] }}>{STATUS_LABELS[status]}</b></span>
          </div>
        </Html>
      )}
        <mesh position={[0, ringY, -(depth + 0.42) / 2]} receiveShadow>
          <boxGeometry args={[width + 0.42, ringHeight, ringThickness]} />
          <meshStandardMaterial color={statusColor} roughness={0.88} />
        </mesh>
        <mesh position={[0, ringY, (depth + 0.42) / 2]} receiveShadow>
          <boxGeometry args={[width + 0.42, ringHeight, ringThickness]} />
          <meshStandardMaterial color={statusColor} roughness={0.88} />
        </mesh>
        <mesh position={[-(width + 0.42) / 2, ringY, 0]} receiveShadow>
          <boxGeometry args={[ringThickness, ringHeight, depth + 0.42]} />
          <meshStandardMaterial color={statusColor} roughness={0.88} />
        </mesh>
        <mesh position={[(width + 0.42) / 2, ringY, 0]} receiveShadow>
          <boxGeometry args={[ringThickness, ringHeight, depth + 0.42]} />
          <meshStandardMaterial color={statusColor} roughness={0.88} />
        </mesh>
      <mesh position={[0, height / 2 + 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
          <meshStandardMaterial color="#C9D3E3" roughness={0.82} />
      </mesh>
      <mesh position={[0, height + 0.24, 0]} castShadow>
        <boxGeometry args={[width + 0.12, 0.18, depth + 0.12]} />
          <meshStandardMaterial color={statusColor} roughness={0.9} />
      </mesh>
      {Array.from({ length: windowRows * windowColumns }, (_, index) => {
        const row = Math.floor(index / windowColumns)
        const column = index % windowColumns
        const x = -width * 0.36 + column * (width * 0.24)
        const y = 0.42 + row * ((height - 0.45) / windowRows)
        return (
          <mesh key={index} position={[x, y, depth / 2 + 0.012]}>
            <boxGeometry args={[0.28, 0.16, 0.025]} />
            <meshStandardMaterial color="#73839A" roughness={0.78} />
          </mesh>
        )
      })}
      <mesh position={[0, height + 0.34, 0]}>
        <boxGeometry args={[width * 0.62, 0.12, depth * 0.58]} />
        <meshStandardMaterial color={affected ? '#e16c66' : selected ? '#d6bd72' : '#566561'} />
      </mesh>
      {(selected || affected) && (
        <mesh position={[0, 0.22, 0]}>
          <boxGeometry args={[width + 0.54, 0.025, depth + 0.54]} />
          <meshBasicMaterial color={affected ? '#ef6969' : '#d5c27b'} wireframe />
        </mesh>
      )}
      <Text
        position={[0, height + 0.72, 0]}
        fontSize={0.24}
        anchorX="center"
        anchorY="bottom"
        color={affected ? '#ffb8af' : selected ? '#f0e4b5' : '#c8d3c9'}
        outlineColor="#131a1a"
        outlineWidth={0.018}
      >
        {building.name}
      </Text>
    </group>
  )
}
