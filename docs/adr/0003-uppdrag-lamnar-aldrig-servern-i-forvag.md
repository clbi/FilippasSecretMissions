# 3. Uppdrag lämnar aldrig servern i förväg

Kopplingen deltagare → uppdrag skickas bara till ägaren själv fram till fasen Avslöjande. Varje vy har egna svarstyper (DTO) i stället för att serialisera databasmodellen, och automatiska tester kontrollerar att inga andra svar innehåller uppdragstext. Gissningar görs bara som fritext, så ingen lista med uppdrag behöver skickas ut under spelet. Gissningar visas bara för den som skrev dem tills gissningen stängts; då ser spelledaren dem för att bedöma, och vid avslöjandet ser alla allt.
