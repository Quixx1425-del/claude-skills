import { useEffect, useRef, useState } from 'react'
import { Stage } from './stage/Stage.js'

export default function App() {
  const host = useRef(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let stage
    try {
      stage = new Stage(host.current)
    } catch (error) {
      console.error(error)
      setFailed(true)
      return
    }
    if (import.meta.env.DEV) window.__stage = stage
    return () => stage.dispose()
  }, [])

  if (failed) {
    return <p className="fallback">Diese Animation benötigt WebGL 2. Bitte aktiviere die Hardwarebeschleunigung im Browser.</p>
  }
  return <div ref={host} className="stage" role="img" aria-label="Partikel formen eine Blüte und den Schriftzug OPUS 5.6" />
}
