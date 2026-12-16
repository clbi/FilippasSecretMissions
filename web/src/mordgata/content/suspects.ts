import type { Suspect } from './types'

// Samma id:n och ordning som internal/mordgata/case.go.
export const suspects: Suspect[] = [
  { id: 'katarina', name: 'Katarina Lindqvist', age: 51, role: 'Henriks fru', line: 'Gifta i 22 år. Gick hem tidigt från glöggen.', color: '#c2577a' },
  { id: 'oskar', name: 'Oskar Lindqvist', age: 24, role: 'Son', line: 'Sommarjobbade på varvet. Har lånat pengar av fel person.', color: '#4f7fd1' },
  { id: 'ebba', name: 'Ebba Lindqvist', age: 19, role: 'Dotter', line: 'Tar bilder av allt. Vet mer än hon säger.', color: '#d98ac4' },
  { id: 'maria', name: 'Maria Sundberg', age: 49, role: 'Delägare i varvet', line: 'Äger halva varvet och vill sälja.', color: '#c94b3d' },
  { id: 'sofia', name: 'Sofia Ek', age: 41, role: 'Redovisningskonsult', line: 'Sköter varvets bokföring sedan sju år.', color: '#5aa28e' },
  { id: 'rasmus', name: 'Rasmus Ek', age: 38, role: 'Båtmekaniker', line: 'Sofias lillebror. Trummis på fritiden.', color: '#7a8a3a' },
  { id: 'fredrik', name: 'Fredrik Nilsson', age: 33, role: 'Varvsarbetare', line: 'Hittade Henrik på morgonen.', color: '#d1923f' },
  { id: 'anders', name: 'Anders "Ankan" Nyström', age: 59, role: 'Före detta varvsarbetare', line: 'Avskedad i oktober efter 31 år.', color: '#8a6a4f' },
  { id: 'peter', name: 'Peter Holm', age: 56, role: 'Fastighetsexploatör', line: 'Vill bygga lägenheter där varvet ligger.', color: '#3b4a6b' },
  { id: 'goran', name: 'Göran Lund', age: 62, role: 'Kommunalråd', line: 'Har makt över bygglov i Ekhamn.', color: '#6b5aa8' },
  { id: 'lena', name: 'Lena Berg', age: 46, role: 'Bekant', line: 'Ringer ofta. Från ett nummer med ett annat namn.', color: '#e07a5f' },
  { id: 'tomas', name: 'Tomas Berg', age: 48, role: 'Lenas man', line: 'Kort stubin, stor bil.', color: '#2f2f2f' },
  { id: 'viktor', name: 'Viktor Ahl', age: 35, role: 'Långivare', line: 'Lånar ut pengar. Tar tillbaka dem.', color: '#1f6f6f' },
  { id: 'pernilla', name: 'Pernilla Åkesson', age: 52, role: 'Exfru', line: 'Oskars mamma. Bor i Malmö.', color: '#a88a3a' },
  { id: 'hanna', name: 'Hanna Lindqvist', age: 50, role: 'Henriks syster', line: 'Bråkar om familjens sommarstuga.', color: '#b05aa8' },
  { id: 'jonas', name: 'Jonas Wikström', age: 54, role: 'Barndomsvän', line: 'Är skyldig Henrik mycket pengar.', color: '#5a7aa8' },
  { id: 'elin', name: 'Elin Sjöberg', age: 31, role: 'Journalist', line: 'Skriver för Ekhamns-Posten.', color: '#3a9ad9' },
  { id: 'bengt', name: 'Bengt Ström', age: 67, role: 'Fiskare', line: 'Har fiskat i viken i femtio år.', color: '#4a6a5a' },
  { id: 'ida', name: 'Ida Falk', age: 44, role: 'Läkare', line: 'Henriks padelpartner. Känner till hans hjärta.', color: '#d9534f' },
  { id: 'mikael', name: 'Mikael Strand', age: 58, role: 'Granne till varvet', line: 'Förlorade en tvist om bryggan.', color: '#6a6a6a' },
]
