import type { Place, SharedPerson, Visit } from './types'

// Påhittad karta över Ekhamn. x/y i ett 360 x 420-koordinatsystem (vattnet till vänster).
export const places: Place[] = [
  { id: 'hem', name: 'Hem', address: 'Ekvägen 3', x: 268, y: 92 },
  { id: 'varvet', name: 'Lindqvists Båtvarv', address: 'Varvsvägen 7', x: 92, y: 300 },
  { id: 'hamnkrogen', name: 'Hamnkrogen', address: 'Hamngatan 1', x: 132, y: 190 },
  { id: 'strandvagen', name: 'Strandvägen 9', address: 'Strandvägen 9', x: 300, y: 338 },
  { id: 'segel', name: 'Ekhamns Segelsällskap', address: 'Seglarvägen 2', x: 84, y: 118 },
  { id: 'ankaret', name: 'Krogen Ankaret', address: 'Hamngatan 12', x: 168, y: 232 },
  { id: 'kyrkan', name: 'Ekhamns kyrka', address: 'Kyrkbacken 1', x: 226, y: 170 },
  { id: 'hamngatan4', name: 'Hamngatan 4', address: 'Hamngatan 4', x: 150, y: 206 },
]

export const placeById = (id: string) => places.find((p) => p.id === id)!

/** Henriks platshistorik lördag 12 december. */
export const timeline: Visit[] = [
  { from: '2026-12-12T00:00', to: '2026-12-12T07:40', place: 'hem' },
  { from: '2026-12-12T08:15', to: '2026-12-12T12:20', place: 'varvet' },
  { from: '2026-12-12T12:30', to: '2026-12-12T13:50', place: 'hamnkrogen' },
  { from: '2026-12-12T14:05', to: '2026-12-12T14:20', place: 'strandvagen' },
  { from: '2026-12-12T15:00', to: '2026-12-12T16:40', place: 'varvet' },
  { from: '2026-12-12T16:55', to: '2026-12-12T19:30', place: 'hem' },
  { from: '2026-12-12T19:40', to: '2026-12-12T22:44', place: 'segel' },
  { from: '2026-12-12T22:57', place: 'varvet' },
]

/** Hitta: familjen delar plats med varandra. */
export const shared: SharedPerson[] = [
  {
    name: 'Katarina',
    color: '#c2577a',
    visits: [
      { from: '2026-12-12T19:30', to: '2026-12-12T21:05', place: 'segel' },
      { from: '2026-12-12T21:15', place: 'hem' },
    ],
  },
  {
    name: 'Oskar',
    color: '#4f7fd1',
    visits: [
      { from: '2026-12-12T19:30', to: '2026-12-13T00:40', place: 'segel' },
      { from: '2026-12-13T00:52', place: 'hem' },
    ],
  },
  {
    name: 'Ebba',
    color: '#d98ac4',
    visits: [
      { from: '2026-12-12T19:30', to: '2026-12-13T00:40', place: 'segel' },
      { from: '2026-12-13T00:52', place: 'hem' },
    ],
  },
  {
    name: 'Henrik (du)',
    color: '#3ef0c8',
    visits: [{ from: '2026-12-12T22:57', to: '2026-12-12T23:41', place: 'varvet' }],
  },
]
