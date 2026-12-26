export type WallStyle = 'putz' | 'fachwerk' | 'klinker' | 'planken'
export type RoofStyle = 'ziegel' | 'reet' | 'schiefer'

export interface HouseColor {
  id: string
  name: string
  wall: string
  trim: string
  roof: string
  shutter: string
  door: string
  style: WallStyle
  roofStyle: RoofStyle
  /** Steilheit des Dachs */
  pitch: number
}

/** Reihenfolge ist Teil des Speicherformats: neue Farben nur anhängen. */
export const PALETTE: HouseColor[] = [
  { id: 'krabbe', name: 'Krabbe', wall: '#f0907a', trim: '#fff3e2', roof: '#8c4a4f', shutter: '#3f7f86', door: '#2f5d6b', style: 'putz', roofStyle: 'ziegel', pitch: 1 },
  { id: 'duene', name: 'Düne', wall: '#f7dfa6', trim: '#7b5138', roof: '#b9925a', shutter: '#5d8a63', door: '#4b7a5c', style: 'fachwerk', roofStyle: 'reet', pitch: 1.14 },
  { id: 'klinker', name: 'Klinker', wall: '#bf5a46', trim: '#fbeedb', roof: '#46586b', shutter: '#f4ead2', door: '#2c6a63', style: 'klinker', roofStyle: 'schiefer', pitch: 1.05 },
  { id: 'minze', name: 'Minze', wall: '#93d3b8', trim: '#fffaf0', roof: '#cf6b4e', shutter: '#f6f2e4', door: '#c9553f', style: 'planken', roofStyle: 'ziegel', pitch: 0.95 },
  { id: 'flieder', name: 'Flieder', wall: '#c3a5dc', trim: '#fff5f7', roof: '#5f5a8c', shutter: '#6d5aa0', door: '#54427f', style: 'putz', roofStyle: 'schiefer', pitch: 1.1 },
  { id: 'dotter', name: 'Dotter', wall: '#f6bd4a', trim: '#fff6e0', roof: '#b04f3c', shutter: '#3b7c8c', door: '#28616f', style: 'putz', roofStyle: 'ziegel', pitch: 1 },
  { id: 'kreide', name: 'Kreide', wall: '#fbf4e6', trim: '#4a3d3a', roof: '#c08f55', shutter: '#4a7ba5', door: '#35638c', style: 'fachwerk', roofStyle: 'reet', pitch: 1.18 },
  { id: 'hafen', name: 'Hafenblau', wall: '#5b9ccb', trim: '#fdfaf0', roof: '#3d5873', shutter: '#fdf1d8', door: '#f0a63c', style: 'planken', roofStyle: 'schiefer', pitch: 0.95 },
  { id: 'hagebutte', name: 'Hagebutte', wall: '#d8475a', trim: '#fff2e6', roof: '#5b4350', shutter: '#fbe9d2', door: '#3a2f45', style: 'planken', roofStyle: 'schiefer', pitch: 1.05 },
  { id: 'rose', name: 'Heckenrose', wall: '#f7b9c4', trim: '#8d5a58', roof: '#a8574f', shutter: '#7f9f77', door: '#6c8d66', style: 'fachwerk', roofStyle: 'ziegel', pitch: 1.08 },
  { id: 'salbei', name: 'Salbei', wall: '#a9ba82', trim: '#fcf6e4', roof: '#7a4b3f', shutter: '#58704a', door: '#46603c', style: 'putz', roofStyle: 'ziegel', pitch: 1 },
  { id: 'torf', name: 'Torfbrand', wall: '#8b5a4a', trim: '#f3e3c8', roof: '#c8a062', shutter: '#d8b45c', door: '#dba63f', style: 'klinker', roofStyle: 'reet', pitch: 1.16 },
  { id: 'petrol', name: 'Petrol', wall: '#2f8f94', trim: '#fdf3df', roof: '#d9824e', shutter: '#f7cf7a', door: '#f2b64f', style: 'putz', roofStyle: 'ziegel', pitch: 1.04 },
  { id: 'nebel', name: 'Nebel', wall: '#b9c7d0', trim: '#fdfdfb', roof: '#54606c', shutter: '#d26f5e', door: '#bb5546', style: 'klinker', roofStyle: 'schiefer', pitch: 1 },
]
