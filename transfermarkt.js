/**
 * transfermarkt.js - Handhabt Spielertransfers.
 */
export class TransferMarket {
    constructor(career) {
        this.career = career;
    }

    getAvailablePlayers() {
        // Alle Spieler der Liga außer die des User-Vereins
        const players = [];
        this.career.liga.vereine.forEach(v => {
            if (v !== this.career.user_verein) {
                v.kader.forEach(p => {
                    players.push({ player: p, club: v });
                });
            }
        });
        return players;
    }

    buyPlayer(player, fromClub, price) {
        if (this.career.user_verein.budget < price) {
            return { success: false, message: "Nicht genügend Budget!" };
        }

        // Transfer durchführen
        this.career.user_verein.budget -= price;
        fromClub.budget += price;
        
        const idx = fromClub.kader.indexOf(player);
        if (idx !== -1) {
            fromClub.kader.splice(idx, 1);
            this.career.user_verein.kader.push(player);
            fromClub.autoAufstellung();
            this.career.user_verein.autoAufstellung();
            return { success: true, message: `${player.name} wurde erfolgreich verpflichtet!` };
        }
        
        return { success: false, message: "Fehler beim Transfer." };
    }

    sellPlayer(player, toClub, price) {
        const idx = this.career.user_verein.kader.indexOf(player);
        if (idx !== -1) {
            this.career.user_verein.kader.splice(idx, 1);
            toClub.kader.push(player);
            this.career.user_verein.budget += price;
            toClub.budget -= price;
            
            this.career.user_verein.autoAufstellung();
            toClub.autoAufstellung();
            return { success: true, message: `${player.name} wurde für ${price.toLocaleString()} € verkauft.` };
        }
        return { success: false, message: "Spieler nicht im Kader." };
    }
}
