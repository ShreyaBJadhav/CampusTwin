import { createContext, useContext, useRef, useState } from 'react'
import type { Dispatch, MutableRefObject, PropsWithChildren, SetStateAction } from 'react'
import type { SimulationRun, SimulationSelection } from '../types/campus'

interface WorkspaceState {
  selection: SimulationSelection
  setSelection: Dispatch<SetStateAction<SimulationSelection>>
  selectionInitialized: boolean
  result: SimulationRun | null
  setResult: Dispatch<SetStateAction<SimulationRun | null>>
  history: SimulationRun[]
  setHistory: Dispatch<SetStateAction<SimulationRun[]>>
  selectedBuildingId: string | null
  setSelectedBuildingId: (buildingId: string | null) => void
  resetGeneration: MutableRefObject<number>
  resetWorkspace: () => void
}

const WorkspaceStateContext = createContext<WorkspaceState | null>(null)

export function WorkspaceStateProvider({ children }: PropsWithChildren) {
  const [selection, setSelectionValue] = useState<SimulationSelection>({ mode: 'room', targetId: '' })
  const [selectionInitialized, setSelectionInitialized] = useState(false)
  const [result, setResult] = useState<SimulationRun | null>(null)
  const [history, setHistory] = useState<SimulationRun[]>([])
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null)
  const resetGeneration = useRef(0)

  const setSelection: Dispatch<SetStateAction<SimulationSelection>> = (update) => {
    setSelectionValue(update)
    setSelectionInitialized(true)
  }

  const resetWorkspace = () => {
    resetGeneration.current += 1
    setSelectionValue({ mode: 'room', targetId: '' })
    setSelectionInitialized(true)
    setResult(null)
    setHistory([])
    setSelectedBuildingId(null)
  }

  return (
    <WorkspaceStateContext.Provider
      value={{
        selection,
        setSelection,
        selectionInitialized,
        result,
        setResult,
        history,
        setHistory,
        selectedBuildingId,
        setSelectedBuildingId,
        resetGeneration,
        resetWorkspace,
      }}
    >
      {children}
    </WorkspaceStateContext.Provider>
  )
}

export function useWorkspaceState() {
  const state = useContext(WorkspaceStateContext)
  if (!state) throw new Error('useWorkspaceState must be used within WorkspaceStateProvider.')
  return state
}
