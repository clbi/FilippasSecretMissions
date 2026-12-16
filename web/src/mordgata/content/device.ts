import type { CalendarEvent, Note, Payment, Photo } from './types'

export const photos: Photo[] = [
  { id: 'p1', at: '2026-12-12T14:09', place: 'Strandvägen 9, Ekhamn', icon: '📫', tone: 'grey', desc: 'En grön brevlåda vid en grind. På den sitter en laminerad lapp: "Nordkust Marinservice AB". Ingen namnskylt.' },
  { id: 'p2', at: '2026-12-12T12:48', place: 'Hamnkrogen, Ekhamn', icon: '☕', tone: 'warm', desc: 'Två kaffekoppar på ett bord. En kvinnohand med rödlackerade naglar håller i den ena.' },
  { id: 'p3', at: '2026-12-12T08:30', place: 'Lindqvists Båtvarv', icon: '🌫️', tone: 'sea', desc: 'Dimma över bryggan. En båtshake hänger på sin krok vid kranen.' },
  { id: 'p4', at: '2026-12-09T22:14', icon: '🧾', tone: 'grey', desc: 'Skärmdump av en fakturalista: 14 rader från Nordkust Marinservice AB, belopp mellan 72 000 och 118 000 kr. Alla attesterade.' },
  { id: 'p5', at: '2026-12-06T11:00', place: 'Lindqvists Båtvarv', icon: '⚓', tone: 'sea', desc: 'En segelbåt, Bavarian 34, på bockar i båthall 2. Motorluckan står öppen.' },
  { id: 'p6', at: '2026-11-21T16:00', place: 'Ekhamn', icon: '🌅', tone: 'sun', desc: 'Solnedgång över viken. Fyren i siluett.' },
  { id: 'p7', at: '2026-10-02T10:00', place: 'Lindqvists Båtvarv', icon: '🐕', tone: 'sun', desc: 'Varvets hund Kapten sover på en hög med presenningar.' },
  { id: 'p8', at: '2026-08-15T20:10', place: 'Lindqvists Båtvarv', icon: '🚗', tone: 'party', desc: 'Varvets sommarfest. Sofia visar stolt sin nya vita Passat kombi. I bakgrunden Rasmus vid sin vita skåpbil med firmanamn på sidan.' },
  { id: 'p9', at: '2026-08-15T19:40', place: 'Lindqvists Båtvarv', icon: '🍖', tone: 'party', desc: 'Fredrik grillar. Maria står bredvid sin röda elbil och skålar.' },
  { id: 'p10', at: '2026-06-12T14:00', place: 'Ekhamns gymnasium', icon: '🎓', tone: 'sun', desc: 'Ebba i studentmössa, omkramad av Katarina och Oskar.' },
]

export const calendar: CalendarEvent[] = [
  { at: '2026-12-09T15:00', title: 'Ida: EKG', place: 'Vårdcentralen' },
  { at: '2026-12-12T12:30', title: 'Lunch', place: 'Hamnkrogen' },
  { at: '2026-12-12T19:30', title: 'Luciaglögg', place: 'Ekhamns Segelsällskap' },
  { at: '2026-12-12T23:30', title: 'Möte', place: 'Varvet', note: 'Skapad 22.40. Inga deltagare.' },
  { at: '2026-12-14T09:00', title: 'Polisen? Ta med mappen' },
  { at: '2026-12-15T10:00', title: 'Jonas betalar' },
  { at: '2026-12-16T19:00', title: 'Padel med Ida', place: 'Padelhallen' },
  { at: '2026-12-18T18:00', title: 'Julbord varvet', place: 'Hamnkrogen' },
  { at: '2026-12-20T08:00', title: 'Ekhamns-Posten: artikeln publiceras' },
  { at: '2027-01-15T09:00', title: 'Bokslut klart' },
]

export const notes: Note[] = [
  {
    id: 'n1',
    title: 'Siffrorna',
    at: '2026-12-12T14:25',
    body:
      'Nordkust Marinservice AB. 14 fakturor 2025–2026, 1,38 milj.\nIngen motorservice gjord som jag vet. Rasmus har aldrig hört talas om dem.\nVem attesterade? Maria?? Hon har ju attesträtt.\nKolla org.nr i Företagsregistret.\n\n— 12 dec —\nInte Maria. Jag har varit fel hela tiden. Hur kunde jag missa det.',
  },
  {
    id: 'n2',
    title: 'Julklappar',
    at: '2026-12-10T15:10',
    body: 'Katarina: armband (hämta!)\nEbba: körlektioner\nOskar: ?',
  },
  {
    id: 'n3',
    title: 'Stugan',
    at: '2026-12-02T07:50',
    body: 'Sälja stugan på Kråkön och dela med Hanna?\nMäklaren säger 3,2 milj.\nHanna kommer aldrig gå med på det.',
  },
  {
    id: 'n4',
    title: 'Att göra varvet',
    at: '2026-12-03T09:25',
    body: '- Byta batteri bryggkameran ✅\n- Ny bricka Fredrik\n- Bavarian motor (Rasmus!!)\n- Prata med Maria om Holm',
  },
]

/** Pulsen från klockan, slag per minut. */
export const pulse: { at: string; bpm: number | null }[] = [
  { at: '2026-12-12T20:00', bpm: 78 },
  { at: '2026-12-12T20:30', bpm: 81 },
  { at: '2026-12-12T21:00', bpm: 76 },
  { at: '2026-12-12T21:30', bpm: 85 },
  { at: '2026-12-12T22:00', bpm: 80 },
  { at: '2026-12-12T22:30', bpm: 74 },
  { at: '2026-12-12T22:45', bpm: 88 },
  { at: '2026-12-12T23:00', bpm: 79 },
  { at: '2026-12-12T23:15', bpm: 82 },
  { at: '2026-12-12T23:31', bpm: 92 },
  { at: '2026-12-12T23:35', bpm: 104 },
  { at: '2026-12-12T23:36', bpm: 148 },
  { at: '2026-12-12T23:38', bpm: 131 },
  { at: '2026-12-12T23:39', bpm: 54 },
  { at: '2026-12-12T23:40', bpm: 31 },
  { at: '2026-12-12T23:41', bpm: null },
]

export const healthEvents: { at: string; text: string; alert?: boolean }[] = [
  { at: '2026-12-12T20:00', text: 'Påminnelse: Ta medicin (Kardiol). Missad.' },
  { at: '2026-12-12T23:36', text: 'Hög puls: 148 slag/min utan aktivitet.' },
  { at: '2026-12-12T23:38', text: 'Hårt fall upptäckt. Nödsamtal startar om 30 sekunder.', alert: true },
  { at: '2026-12-12T23:38', text: 'Nödsamtal avbrutet.', alert: true },
  { at: '2026-12-12T23:41', text: 'Ingen puls registrerad. Klockan är kanske inte på handleden.' },
]

export const healthProfile = 'Henrik Lindqvist, 54 år. Förmaksflimmer. Medicin: Kardiol 20.00 varje dag.'

export const gateLog: { at: string; text: string }[] = [
  { at: '2026-12-12T08:15', text: 'Bricka H.L. godkänd' },
  { at: '2026-12-12T12:20', text: 'Utpassage' },
  { at: '2026-12-12T15:02', text: 'Kod H.L. godkänd' },
  { at: '2026-12-12T16:40', text: 'Utpassage' },
  { at: '2026-12-12T22:58', text: 'Kod H.L. godkänd' },
  { at: '2026-12-12T23:24', text: 'Spärrad kod, nekad' },
  { at: '2026-12-12T23:32', text: 'Kod 4471 godkänd' },
  { at: '2026-12-12T23:55', text: 'Utpassage' },
  { at: '2026-12-13T07:08', text: 'Kod 4471 godkänd' },
]

export const cameras: { name: string; status: string; clips: { at: string; text: string }[] }[] = [
  {
    name: 'Grinden',
    status: 'Online',
    clips: [
      { at: '2026-12-12T22:58', text: 'Henriks grå Volvo kör in genom grinden.' },
      { at: '2026-12-12T23:21', text: 'En ljus kombi stannar utanför grinden. Lyktorna släcks. Regnet gör registreringsskylten omöjlig att läsa.' },
      { at: '2026-12-12T23:24', text: 'En person i mörk jacka med luvan uppe står vid kodlåset. Ansiktet syns inte.' },
      { at: '2026-12-12T23:32', text: 'Grinden öppnas. Personen går in.' },
      { at: '2026-12-12T23:55', text: 'Personen går ut genom grinden. Bär något avlångt under armen.' },
      { at: '2026-12-12T23:57', text: 'Kombin kör iväg österut.' },
      { at: '2026-12-13T07:08', text: 'Fredrik Nilsson cyklar in.' },
    ],
  },
  {
    name: 'Bryggan',
    status: 'Online · batteri bytt 3 dec',
    clips: [
      { at: '2026-12-12T23:37', text: 'Rörelse. Två personer längst ut på bryggan, dåligt ljus.' },
      { at: '2026-12-13T07:10', text: 'Rörelse. En person springer ut på bryggan.' },
    ],
  },
]
export const cameraNote = 'Inga båtar har lagt till vid bryggan sedan 11 december.'

export const payments: Payment[] = [
  { at: '2026-12-12T20:15', who: 'Ekhamns Segelsällskap', amount: -120, text: 'Glögg x2' },
  { at: '2026-12-12T12:52', who: 'Hamnkrogen', amount: -248, text: 'Lunch' },
  { at: '2026-12-10T12:01', who: 'Jonas Wikström', amount: 5000, text: 'Lite i taget' },
  { at: '2026-12-10T15:05', who: 'Guldsmeden i Ekhamn', amount: -12400, text: 'Armband' },
  { at: '2026-12-03T10:00', who: 'Fredrik Nilsson', amount: -300, text: 'Fika-kassan' },
  { at: '2026-12-01T09:00', who: 'Viktor Ahl', amount: -50000, text: 'Avbetalning O' },
  { at: '2026-11-25T18:30', who: 'Oskar', amount: -2000, text: 'Hyra' },
  { at: '2026-11-15T13:10', who: 'Ida Falk', amount: 150, text: 'Padelbanan' },
]

export const screenTime: { from: string; to: string; apps: string }[] = [
  { from: '2026-12-12T22:40', to: '2026-12-12T22:53', apps: 'Meddelanden 4 min, Kalender 1 min' },
  { from: '2026-12-12T23:31', to: '2026-12-12T23:35', apps: 'Telefon (videosamtal) 4 min' },
  { from: '2026-12-12T23:48', to: '2026-12-12T23:53', apps: 'Meddelanden 2 min, Mejl 3 min' },
]
