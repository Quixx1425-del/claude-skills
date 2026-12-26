import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { boot } from './state/useGame'
import './styles.css'

boot()
createRoot(document.getElementById('root')!).render(<App />)
