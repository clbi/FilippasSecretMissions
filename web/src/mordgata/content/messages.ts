import type { Message, Thread } from './types'

const m = (at: string, from: string, text: string): Message => ({ at, from, text })
const del = (at: string, from: string): Message => ({ at, from, deleted: true })
const sys = (at: string, text: string): Message => ({ at, from: 'system', text })

// Trådarna sorteras på senaste meddelandet i appen.
export const threads: Thread[] = [
  {
    id: 'maria',
    title: 'Maria Sundberg',
    messages: [
      m('2026-12-05T10:02', 'Maria Sundberg', 'Holm har lagt ett nytt bud. 14 miljoner för marken. Vi måste prata.'),
      m('2026-12-05T10:30', 'me', 'Det finns inget att prata om. Varvet säljs inte så länge jag lever.'),
      m('2026-12-09T08:11', 'Maria Sundberg', 'Om du inte skriver på så säljer jag min halva till Holm ändå. Du kan inte stoppa mig.'),
      m('2026-12-09T08:40', 'me', 'Vi måste prata om pengarna först. Det fattas saker i bokföringen, Maria.'),
      m('2026-12-09T08:41', 'Maria Sundberg', 'Vad menar du med det? Anklagar du mig??'),
      m('2026-12-09T08:43', 'Maria Sundberg', 'Ring mig. Nu.'),
      m('2026-12-11T07:50', 'Maria Sundberg', 'Åker till Göteborg nu. Mässmiddag lördag. Vi tar det på måndag, lugnt och sansat.'),
      m('2026-12-12T22:10', 'Maria Sundberg', 'Sitter på hotellet. Ring när du läst det jag mejlade.'),
      m('2026-12-12T22:52', 'me', 'Ringer om en halvtimme. Jag har något viktigt att berätta. Jag har haft fel om dig.'),
      m('2026-12-12T23:37', 'Maria Sundberg', 'Vem var det som kom? Du la på så fort. Ring mig!'),
      m('2026-12-12T23:58', 'Maria Sundberg', 'Henrik??'),
      m('2026-12-13T00:30', 'Maria Sundberg', 'Jag får ingen ro. Svara när du ser detta.'),
    ],
  },
  {
    id: 'familjen',
    title: 'Familjen 🏠',
    members: ['Henrik', 'Katarina', 'Oskar', 'Ebba'],
    messages: [
      m('2026-12-01T18:02', 'Katarina', 'Oskar du får INTE köra bilen, du har inget körkort förrän i mars!!'),
      m('2026-12-01T18:05', 'Oskar', 'Det var bara till macken'),
      m('2026-12-01T18:06', 'Katarina', 'Nej. Polisen tog det av en anledning.'),
      m('2026-12-01T18:20', 'me', 'Mamma har rätt. Nycklarna stannar hemma.'),
      m('2026-12-08T17:30', 'Ebba', 'Vem fixar glöggen till lördag?'),
      m('2026-12-08T17:31', 'Katarina', 'Segelsällskapet bjuder i år 🕯️'),
      m('2026-12-12T19:10', 'Ebba', 'Vi går dit nu! Pappa kommer du?'),
      m('2026-12-12T19:11', 'me', 'Om en halvtimme'),
      m('2026-12-12T21:05', 'Katarina', 'Jag åker hem från glöggen nu, huvudvärk. Släck i ladan.'),
      m('2026-12-12T22:44', 'Ebba', 'Pappa vart tog du vägen?'),
      m('2026-12-12T22:46', 'me', 'Måste förbi varvet. Ha det kul! Ta taxi hem.'),
      m('2026-12-12T23:12', 'Oskar', 'Var tog du vägen? Jonas letar efter dig.'),
      m('2026-12-13T00:01', 'Katarina', 'Var är du?'),
      m('2026-12-13T00:41', 'Ebba', 'Vi tar taxi nu. Sov gott ❤️'),
    ],
  },
  {
    id: 'varvet',
    title: 'Varvet 🛥️',
    members: ['Henrik', 'Maria', 'Fredrik', 'Rasmus', 'Oskar', 'Sofia'],
    messages: [
      m('2026-09-02T07:15', 'Maria', 'Välkommen tillbaka efter semestern alla! Oskars sommarjobb är slut, tack för i år Oskar 🙌'),
      m('2026-09-02T07:20', 'Oskar', 'Tack själv! Kommer sakna lacklukten'),
      m('2026-09-15T16:00', 'Fredrik', 'Vem har tagit stora slipmaskinen?'),
      m('2026-09-15T16:05', 'Rasmus', 'Ligger i båthall 2'),
      m('2026-09-30T12:00', 'Sofia', 'Påminnelse: kvitton för september senast fredag 😊'),
      m('2026-10-10T08:12', 'me', 'Anders kommer inte in idag. Vi pratar på måndag.'),
      m('2026-10-14T09:30', 'Anders', 'Tack för 31 år. Ni vet var ni har mig.'),
      sys('2026-10-14T09:31', 'Anders Nyström lämnade gruppen'),
      m('2026-10-14T09:40', 'Fredrik', 'Skönt att slippa höra honom gnälla om lönen 😅'),
      m('2026-10-14T09:42', 'Maria', 'Fredrik. Lite respekt.'),
      m('2026-10-20T15:00', 'Rasmus', 'Vinterförvaringen är full. 41 båtar.'),
      m('2026-10-28T10:10', 'Maria', 'Fikalistan nästa vecka: Fredrik och Rasmus'),
      m('2026-11-03T07:05', 'Fredrik', 'Min bricka är trasig. Min kod är 4471 tills de fixar ny, säg inte till nån utanför gruppen!'),
      m('2026-11-03T07:09', 'Sofia', 'Haha noterat 👍'),
      m('2026-11-03T07:12', 'me', 'Jag mejlar Grindteknik.'),
      m('2026-11-12T13:30', 'Sofia', 'Momsen inlämnad ✅'),
      m('2026-11-21T08:00', 'me', 'Rasmus, motorn i Bavarian ska vara klar fredag. Inget mer slarv.'),
      m('2026-11-21T08:14', 'Rasmus', 'Den blir klar.'),
      m('2026-12-03T09:00', 'Fredrik', 'Någon som vet varför kameran vid bryggan piper?'),
      m('2026-12-03T09:20', 'me', 'Den har lågt batteri. Jag byter.'),
      m('2026-12-10T15:30', 'Maria', 'Julbord 18/12 kl 18, Hamnkrogen. Varvet bjuder 🎄'),
      m('2026-12-10T15:31', 'Sofia', 'Yes! Jag tar med glögg 🍷'),
      m('2026-12-12T16:30', 'Maria', 'Jag åker till Göteborg nu, mässmiddag. Ingen rör Holm-mappen.'),
      m('2026-12-12T18:45', 'Rasmus', 'Vi spelar på Ankaret ikväll, kom och lyssna!'),
    ],
  },
  {
    id: 'sofia',
    title: 'Sofia Ek',
    messages: [
      m('2026-11-12T13:31', 'Sofia Ek', 'Momsen klar! Allt ser bra ut 😊'),
      m('2026-12-08T09:15', 'me', 'Hej Sofia. Jag går igenom leverantörerna inför bokslutet. Mejlar dig en fråga.'),
      m('2026-12-08T09:40', 'Sofia Ek', 'Absolut! Fråga på'),
      m('2026-12-10T08:38', 'Sofia Ek', 'Hej! Bokslutsfilerna är nästan klara, skickar efter helgen 😊'),
      m('2026-12-12T21:58', 'me', 'Har du tid att ses ikväll? Viktigt.'),
      m('2026-12-12T22:12', 'Sofia Ek', 'Är på glöggen på Segelsällskapet, kan vi ta det på måndag?'),
      del('2026-12-12T22:41', 'me'),
      m('2026-12-12T22:47', 'Sofia Ek', 'Okej. Jag åker hem nu ändå, har fått migrän. Vi tar det på måndag.'),
    ],
  },
  {
    id: 'lennart',
    title: 'Lennart Bilverkstad',
    messages: [
      m('2026-11-30T23:10', 'Lennart Bilverkstad', 'Tack för ikväll ❤️ /L'),
      m('2026-12-04T22:02', 'me', 'Kan inte sluta tänka på dig.'),
      m('2026-12-11T22:40', 'Lennart Bilverkstad', 'Jag saknar dig redan. Imorgon?'),
      m('2026-12-12T12:10', 'Lennart Bilverkstad', 'Sitter längst in på Hamnkrogen'),
      del('2026-12-12T14:12', 'me'),
      m('2026-12-12T14:30', 'Lennart Bilverkstad', 'Okej. Om det är så du vill ha det.'),
      m('2026-12-12T22:20', 'Lennart Bilverkstad', 'Tomas har läst mina sms. Han vet. Förlåt.'),
      m('2026-12-13T00:05', 'Lennart Bilverkstad', 'Han somnade på soffan halv elva, han har druckit hela kvällen. Glöm det han skrev.'),
    ],
  },
  {
    id: 'tomas',
    title: 'Tomas Berg',
    messages: [
      m('2026-08-20T10:00', 'Tomas Berg', 'Tack för hjälpen med båten. Bjuder på en bärs nån gång'),
      m('2026-12-12T22:15', 'Tomas Berg', 'Jag vet om dig och Lena. Jag vet var du är ikväll.'),
      m('2026-12-12T22:16', 'Tomas Berg', 'Svara din fega jävel'),
      m('2026-12-12T23:46', 'Tomas Berg', 'Imorgon. Du och jag.'),
    ],
  },
  {
    id: 'katarina',
    title: 'Katarina ❤️',
    messages: [
      m('2026-12-03T17:00', 'Katarina', 'Köper du mjölk?'),
      m('2026-12-03T17:02', 'me', '👍'),
      m('2026-12-08T21:50', 'Katarina', 'Vem är Lennart Bilverkstad som du pratar med varje kväll? Bilen är ju besiktad.'),
      m('2026-12-08T22:30', 'me', 'Han har en båt som ska renoveras. Inget att oroa sig för.'),
      m('2026-12-08T22:31', 'Katarina', 'Mitt i natten?'),
      m('2026-12-12T18:00', 'Katarina', 'Glöm inte medicinen innan vi går'),
    ],
  },
  {
    id: 'oskar',
    title: 'Oskar',
    messages: [
      m('2026-12-05T23:30', 'Oskar', 'Pappa förlåt. Jag fixar det.'),
      m('2026-12-06T08:00', 'me', 'Du fixar ingenting. Jag har betalat 50 000 till honom. Inget mer spel.'),
      m('2026-12-10T19:00', 'Oskar', 'Pappa snälla. Viktor säger att det blir ränta på räntan.'),
      m('2026-12-10T19:30', 'me', 'Vi pratar. Ingen mer kontakt med honom.'),
    ],
  },
  {
    id: 'viktor',
    title: 'Viktor Ahl',
    messages: [
      m('2026-12-05T22:12', 'Viktor Ahl', 'Din son är skyldig 180. Pappa betalar eller så får vi prata med pojken på annat sätt.'),
      m('2026-12-06T08:05', 'me', 'Du får 50 000 nu. Resten kan du glömma. Rör du Oskar går jag till polisen.'),
      m('2026-12-06T08:10', 'Viktor Ahl', 'Polisen 😂 Lycka till.'),
      m('2026-12-12T21:41', 'Viktor Ahl', 'Du kan inte trycka bort mig för alltid.'),
    ],
  },
  {
    id: 'ebba',
    title: 'Ebba',
    messages: [
      m('2026-12-06T16:20', 'Ebba', 'Pappa jag såg dig och Lena Berg vid Hamnkrogen. Jag säger inget till mamma men du måste sluta.'),
      m('2026-12-06T18:45', 'me', 'Det är inte som du tror, gumman.'),
      m('2026-12-06T18:46', 'Ebba', 'Det är exakt som jag tror.'),
      m('2026-12-12T14:50', 'me', 'Du hade rätt. Det är slut nu.'),
      m('2026-12-12T14:52', 'Ebba', '❤️'),
    ],
  },
  {
    id: 'peter',
    title: 'Peter Holm',
    messages: [
      m('2026-11-15T09:00', 'Peter Holm', 'Henrik! Lunch på torsdag? Jag bjuder.'),
      m('2026-12-11T17:20', 'Peter Holm', 'Erbjudandet står kvar till nyår. Sen går jag via Maria. Det här kommer du ångra, Henrik.'),
    ],
  },
  {
    id: 'anders',
    title: 'Anders Nyström',
    messages: [
      m('2026-10-14T20:00', 'Anders Nyström', '31 år gav jag dig. Du kommer få återbetalt.'),
      m('2026-10-14T20:05', 'Anders Nyström', 'Och jag vet saker om ditt varv som du inte vet.'),
    ],
  },
  {
    id: 'bengt',
    title: 'Bengt Ström',
    messages: [
      m('2026-11-20T06:12', 'Bengt Ström', 'Du ska få se din jävla angivare.'),
    ],
  },
  {
    id: 'ida',
    title: 'Ida Falk',
    messages: [
      m('2026-12-09T10:20', 'Ida Falk', 'Ditt EKG såg inte bra ut. Du MÅSTE ta medicinen varje dag.'),
      m('2026-12-09T10:40', 'me', 'Ja ja doktorn'),
      m('2026-12-12T20:55', 'Ida Falk', 'Jobbar natt på akuten. Ta din medicin, jag menar det. Padel tisdag?'),
    ],
  },
  {
    id: 'jonas',
    title: 'Jonas Wikström',
    messages: [
      m('2026-12-10T12:00', 'Jonas Wikström', 'Swishade 5 000. Lite i taget 🙏'),
      m('2026-12-12T19:02', 'Jonas Wikström', 'Kan vi prata om pengarna ikväll på glöggen? Jag behöver en månad till.'),
      m('2026-12-12T20:40', 'me', 'Vi pratar på måndag. Den 15:e gäller.'),
    ],
  },
  {
    id: 'rasmus',
    title: 'Rasmus Ek',
    messages: [
      m('2026-11-21T08:20', 'Rasmus Ek', 'Behövde du skriva det i gruppen? Inför alla?'),
      m('2026-11-21T08:35', 'me', 'Ja. Tredje gången.'),
      m('2026-12-12T18:40', 'Rasmus Ek', 'Spelar på Ankaret ikväll med Fredrik om du vill komma 🥁'),
    ],
  },
  {
    id: 'hanna',
    title: 'Hanna (syrran)',
    messages: [
      m('2026-12-01T21:00', 'Hanna (syrran)', 'Har du läst mitt mejl?'),
      m('2026-12-12T15:30', 'Hanna (syrran)', 'Ring mig. Jag är i Málaga men jag har tid.'),
    ],
  },
  {
    id: 'elin',
    title: 'Elin Sjöberg',
    messages: [
      m('2026-12-02T14:00', 'Elin Sjöberg', 'Har du fått tag i protokollen från bygglovsnämnden?'),
      m('2026-12-12T17:10', 'me', 'Jag hoppar av. Det är för mycket just nu. Förlåt.'),
      m('2026-12-12T17:12', 'Elin Sjöberg', 'Ring mig.'),
    ],
  },
  {
    id: 'grannen',
    title: 'Mikael Strand',
    messages: [
      m('2026-11-28T19:00', 'Mikael Strand', 'Grattis. Du och kommunen. Hoppas bryggan ruttnar.'),
    ],
  },
]
