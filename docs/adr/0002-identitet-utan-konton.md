# 2. Identitet utan konton: token-cookie + PIN

Deltagare identifieras av en slumpad 256-bitars token i en långlivad `HttpOnly`-cookie, med spelkod + namn + PIN som reservväg vid byte av enhet. Bara hashar av token och PIN sparas. Spelledarens styrrätt ligger i en separat spelledarnyckel så att spelledaren kan delta som vanlig deltagare utan att se andras uppdrag. Konton med e-post förkastades eftersom leken ska vara enkel för barn och inte samla personuppgifter.
