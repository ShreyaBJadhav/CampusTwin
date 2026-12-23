import type { ReactNode } from 'react'

interface RoutePageFrameProps {
  title: string
  kicker: string
  children: ReactNode
}

export function RoutePageFrame({ title, kicker, children }: RoutePageFrameProps) {
  return (
    <section className="route-page">
      <div className="workspace-heading route-heading">
        <div className="workspace-title">
          <p className="title-kicker"><span>●</span> CAMPUS TWIN <span>/</span> {kicker}</p>
          <h1>{title}</h1>
        </div>
      </div>
      {children}
    </section>
  )
}
