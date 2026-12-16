import type { Mail } from './types'

const me = 'henrik@lindqvistsbatvarv.se'

export const mails: Mail[] = [
  // ---- Inkorgen ----
  {
    id: 'm-hotell-nyhet', folder: 'inbox', from: 'Båtmässan Väst <info@batmassanvast.se>', to: me,
    at: '2026-12-12T08:00', subject: 'Programmet för vårmässan är klart!', unread: true,
    body: 'Hej utställare!\n\nNu är programmet för vårmässan i mars klart. Monterplatser fördelas i januari.\n\nVälkommen!\nBåtmässan Väst',
  },
  {
    id: 'm-maria-bud', folder: 'inbox', from: 'Maria Sundberg <maria@lindqvistsbatvarv.se>', to: me,
    at: '2026-12-12T22:05', subject: 'Bokslutet', attachment: 'Holm_bud_final.pdf', unread: true,
    body: 'Henrik.\n\nLäs budet innan du säger nej igen. 14 miljoner för marken, och Holm tar över alla anställda i två år. Det är mer än varvet tjänar på tjugo år.\n\nOch om det du skrev om bokföringen: jag har aldrig tagit en krona. Om något fattas vill jag veta det lika mycket som du.\n\nMaria',
  },
  {
    id: 'm-elin', folder: 'inbox', from: 'Elin Sjöberg <elin.sjoberg@ekhamnsposten.se>', to: me,
    at: '2026-12-12T17:40', subject: 'Re: Artikeln',
    body: 'Synd att du hoppar av. Jag kör artikeln om Lund och Holm ändå, med eller utan dig. Den publiceras 20 december.\n\nOm du ändrar dig vet du var jag finns.\n\n/Elin',
  },
  {
    id: 'm-hotell', folder: 'inbox', from: 'Hotell Kajen <bokning@hotellkajen.se>', to: me,
    at: '2026-11-30T10:12', subject: 'Bokningsbekräftelse 44128',
    body: 'Tack för din bokning!\n\nGäst: Maria Sundberg\nIncheckning: 11 december 2026\nUtcheckning: 13 december 2026\nRum: Dubbelrum, havsutsikt\n\nFakturan skickas till Lindqvists Båtvarv AB.\n\nVälkommen till Göteborg!',
  },
  {
    id: 'm-livforsakring', folder: 'inbox', from: 'Trygg Liv <kundservice@trygglivforsakring.se>', to: me,
    at: '2026-11-18T09:00', subject: 'Ändring av din livförsäkring',
    body: 'Hej Henrik,\n\nDin livförsäkring är nu höjd till 5 000 000 kr enligt din begäran.\n\nFörmånstagare: make/maka, därefter barn.\n\nVänliga hälsningar\nTrygg Liv',
  },
  {
    id: 'm-grindteknik', folder: 'inbox', from: 'Grindteknik Väst <support@grindteknikvast.se>', to: me,
    at: '2026-11-02T14:20', subject: 'Uppdaterad kodlista Lindqvists Båtvarv',
    body: 'Hej Henrik,\n\nHär är den uppdaterade listan över koder och brickor för grinden på Varvsvägen 7.\n\nAKTIVA\n• H.L. – bricka + kod\n• M.S. – bricka + kod\n• F.N. – kod 4471 (bricka trasig, ny bricka beställd)\n• R.E. – bricka + kod\n\nSPÄRRADE\n• O.L. – spärrad 1/9 (sommarpersonal)\n• S.E. – spärrad 1/9 (extern konsult)\n• A.N. – spärrad 14/10\n\nAv säkerhetsskäl skriver vi bara ut koder som saknar bricka. En spärrad kod som slås in loggas som "Spärrad kod, nekad".\n\nMed vänlig hälsning\nJohan, Grindteknik Väst',
  },
  {
    id: 'm-lund', folder: 'inbox', from: 'Göran Lund <goran.lund@ekhamn.se>', to: me,
    at: '2026-12-04T11:40', subject: 'Vårt samtal',
    body: 'Henrik,\n\nVi är väl överens om att det som sades om bygglovet stannar mellan oss. Det gagnar ingen att dra in tidningen i det här. Varken dig eller mig.\n\nGöran',
  },
  {
    id: 'm-pernilla', folder: 'inbox', from: 'Pernilla Åkesson <pernilla.akesson@mail.se>', to: me,
    at: '2026-12-07T19:10', subject: 'Oskar',
    body: 'Henrik.\n\nOskar ringde mig gråtande. Han säger att han är skyldig någon pengar och att du vägrar hjälpa honom. Vad håller du på med? Du har alltid haft tid för varvet men aldrig för honom.\n\nOch underhållet för förra året är fortfarande inte reglerat.\n\nPernilla',
  },
  {
    id: 'm-hanna', folder: 'inbox', from: 'Hanna Lindqvist <hanna.lindqvist@mail.se>', to: me,
    at: '2026-12-01T20:45', subject: 'Stugan',
    body: 'Mamma lovade MIG stugan på Kråkön. Det vet du. Att du nu vill sälja den och "dela lika" är ett svek. Jag har pratat med en advokat.\n\nHanna',
  },
  {
    id: 'm-kommunen', folder: 'inbox', from: 'Ekhamns kommun <byggnadsnamnden@ekhamn.se>', to: me,
    at: '2026-11-28T08:30', subject: 'Beslut: brygga Varvsvägen 5–7',
    body: 'Byggnadsnämnden har prövat Mikael Strands överklagande gällande bryggan mellan fastigheterna Varvsvägen 5 och 7.\n\nBeslut: Överklagandet avslås. Bryggan tillhör Lindqvists Båtvarv AB.',
  },
  {
    id: 'm-jonas', folder: 'inbox', from: 'Jonas Wikström <jonas.w@mail.se>', to: me,
    at: '2026-12-01T22:00', subject: 'Lånet',
    body: 'Henrik, min vän.\n\n300 000 återbetalas senast 15/12. Jag lovar. Affären med lastbilarna har bara dragit ut på tiden.\n\nJonas',
  },
  {
    id: 'm-pizza', folder: 'inbox', from: 'Pizzeria Fyren <noreply@pizzeriafyren.se>', to: me,
    at: '2026-12-08T12:05', subject: 'Ditt kvitto',
    body: '2 x Capricciosa, 1 x Kebabpizza\nTotalt: 297 kr\n\nTack för din beställning!',
  },
  {
    id: 'm-guld', folder: 'inbox', from: 'Guldsmeden i Ekhamn <info@guldsmedenekhamn.se>', to: me,
    at: '2026-12-10T15:00', subject: 'Kvitto: armband',
    body: 'Armband i 18K guld med gravyr "K – för alltid"\nPris: 12 400 kr\n\nPresentinslaget och klart att hämta.',
  },
  {
    id: 'm-sofia-svar', folder: 'inbox', from: 'Sofia Ek <sofia@ekredovisning.se>', to: me,
    at: '2026-12-09T11:30', subject: 'Re: Nordkust Marinservice',
    body: 'Hej Henrik!\n\nKlart! Det är deras ramavtal för motorservice som Rasmus beställer genom. Jag letar fram avtalet och alla fakturor och skickar på måndag 😊\n\nHa en fin helg!\nSofia',
  },

  // ---- Skickat ----
  {
    id: 's-grind', folder: 'sent', from: me, to: 'support@grindteknikvast.se',
    at: '2026-11-01T16:00', subject: 'Fredrik behöver ny bricka',
    body: 'Hej,\n\nFredrik Nilssons bricka har gått sönder. Kan ni beställa en ny och skicka en uppdaterad kodlista?\n\nHenrik Lindqvist',
  },
  {
    id: 's-sofia', folder: 'sent', from: me, to: 'sofia@ekredovisning.se',
    at: '2026-12-08T09:20', subject: 'Nordkust Marinservice',
    body: 'Hej Sofia,\n\nKan du skicka alla fakturor från Nordkust Marinservice? Hittar inte avtalet. Rasmus säger att han aldrig hört talas om dem.\n\nHenrik',
  },
  {
    id: 's-elin', folder: 'sent', from: me, to: 'elin.sjoberg@ekhamnsposten.se',
    at: '2026-12-12T17:05', subject: 'Artikeln',
    body: 'Elin, jag hoppar av. Jag har en annan sak jag måste reda ut först, något som är närmare än Lund och Holm. Förlåt.\n\nHenrik',
  },
  {
    id: 's-hanna', folder: 'sent', from: me, to: 'hanna.lindqvist@mail.se',
    at: '2026-12-02T08:00', subject: 'Re: Stugan',
    body: 'Hanna. Mamma skrev inget testamente. Vi delar lika, det är det enda rättvisa. Ring mig.\n\nHenrik',
  },

  // ---- Papperskorgen ----
  {
    id: 't-registreringsbevis', folder: 'trash', from: 'Företagsregistret <noreply@foretagsregistret.se>', to: me,
    at: '2026-12-12T13:02', subject: 'Registreringsbevis Nordkust Marinservice AB', deletedAt: '2026-12-12T23:52',
    body: 'Registreringsbevis\n\nFöretagsnamn: Nordkust Marinservice AB\nOrganisationsnummer: 559188-4402\nRegistrerat: 2024-10-03\nVerksamhet: Service och reparation av fritidsbåtar\n\nStyrelse: Gunnel Ek, ordinarie ledamot\nPostadress: Strandvägen 9, 452 31 Ekhamn\n\nBolaget har inte lämnat någon årsredovisning för 2025.',
  },
  {
    id: 't-nyhetsbrev', folder: 'trash', from: 'Båtnytt <nyhetsbrev@batnytt.se>', to: me,
    at: '2026-12-03T07:00', subject: 'Veckans båtar', deletedAt: '2026-12-03T07:15',
    body: 'Veckans båtar på marknaden...',
  },
]
