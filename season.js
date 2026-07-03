/**
 * season.js - Handhabt die Saison, den Spielplan und die Karriere-Logik.
 */
import { Club } from './app.js';
import { BUNDESLIGA_DB } from './database.js';
import { MatchSimulation } from './matchEngine.js';

export class League {
    constructor(name, realData = false) {
        this.name = name;
        const teamNames = realData ? Object.keys(BUNDESLIGA_DB) : Array.from({ length: 18 }, (_, i) => `Team ${i + 1}`);
        this.vereine = teamNames.map(n => new Club(n, name, realData));
        this.spielplan = this.erstelleSpielplan();
    }

    erstelleSpielplan() {
        let v = [...this.vereine];
        if (v.length % 2 !== 0) v.push(null);
        const n = v.length;
        const rounds = n - 1;
        const matchesPerRound = n / 2;
        const plan = [];

        for (let i = 0; i < rounds; i++) {
            const roundMatches = [];
            for (let j = 0; j < matchesPerRound; j++) {
                const v1 = v[j];
                const v2 = v[n - 1 - j];
                if (v1 && v2) roundMatches.push([v1, v2]);
            }
            plan.push(roundMatches);
            // Rotate teams (keep first team fixed)
            v.splice(1, 0, v.pop());
        }

        // Add second half of the season (reversed home/away)
        const secondHalf = plan.map(round => round.map(([v1, v2]) => [v2, v1]));
        return [...plan, ...secondHalf];
    }
}

export class Career {
    constructor() {
        this.liga = new League("1. Bundesliga", true);
        this.user_verein = null;
        this.saison = 2025;
        this.woche = 0;
        this.emails = [];
        this.transfer_angebote = [];
        this.letzter_bericht = null;
    }

    starte(vereinName) {
        this.user_verein = this.liga.vereine.find(v => v.name === vereinName);
        this.emails.push({
            absender: "Vorstand",
            betreff: "Willkommen!",
            inhalt: `Viel Erfolg beim ${this.user_verein.name}! Wir zählen auf Sie.`,
            gelesen: false
        });
    }

    simuliereWoche() {
        this.woche++;
        const berichte = [];
        
        // 1. Verletzungen & Sperren verringern
        this.liga.vereine.forEach(v => {
            v.kader.forEach(s => {
                if (s.verletzt_bis > 0) s.verletzt_bis--;
                if (s.gesperrt_bis > 0) s.gesperrt_bis--;
            });
        });

        // 2. Spieltag simulieren
        if (this.woche <= this.liga.spielplan.length) {
            const tag = this.liga.spielplan[this.woche - 1];
            tag.forEach(([v1, v2]) => {
                const sim = new MatchSimulation(v1, v2);
                const res = sim.simulate();
                
                v1.updateStats(res.score[0], res.score[1]);
                v2.updateStats(res.score[1], res.score[0]);
                
                if (v1 === this.user_verein || v2 === this.user_verein) {
                    berichte.push(`Ergebnis: ${v1.name} ${res.score[0]}:${res.score[1]} ${v2.name}`);
                    this.letzter_bericht = res;
                }
            });
        }

        // 3. Saisonende prüfen
        if (this.woche >= this.liga.spielplan.length) {
            this.saisonEnde();
        }

        return berichte;
    }

    saisonEnde() {
        // Spieler altern lassen
        this.liga.vereine.forEach(v => {
            v.kader.forEach(s => s.alterung());
            // Reset Stats
            v.punkte = v.tore = v.gegentore = v.siege = v.unentschieden = v.niederlagen = 0;
        });
        
        this.saison++;
        this.woche = 0;
        this.liga.spielplan = this.liga.erstelleSpielplan();
        
        this.emails.push({
            absender: "Liga-Verband",
            betreff: `Saison ${this.saison} gestartet`,
            inhalt: `Die neue Saison hat begonnen. Viel Erfolg!`,
            gelesen: false
        });
    }

    getTabelle() {
        return [...this.liga.vereine].sort((a, b) => {
            if (b.punkte !== a.punkte) return b.punkte - a.punkte;
            const diffA = a.tore - a.gegentore;
            const diffB = b.tore - b.gegentore;
            if (diffB !== diffA) return diffB - diffA;
            return b.tore - a.tore;
        });
    }
}
