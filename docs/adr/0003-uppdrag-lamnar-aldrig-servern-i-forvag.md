# 3. Uppdrag lämnar aldrig servern i förväg

Kopplingen deltagare → uppdrag skickas bara till ägaren själv fram till fasen Avslöjande. Varje vy har egna svarstyper (DTO) i stället för att serialisera databasmodellen, och automatiska tester kontrollerar att inga andra svar innehåller uppdragstext. Gissningslistan (utdelade uppdrag + lockbeten, blandade och utan personkoppling) skickas först när den första gissningsrundan öppnar, eftersom gissning ur lista annars är omöjlig. När den gissade markerar en gissning som rätt får bara den som gissade veta det.
