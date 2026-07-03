/**
 * app.js - Kernlogik und Klassen-Definitionen.
 */
import { BUNDESLIGA_DB } from './database.js';

export const POSITIONS = ["TW", "LV", "IV", "RV", "DM", "ZM", "OM", "LF", "RF", "MS", "ST"];

export function mapPosition(posString) {
    if (!posString) return "ZM";
    const primaryPos = posString.split(',')[0].trim();
    const mapping = {
        "GK": "TW", "CB": "IV", "LB": "LV", "LWB": "LV",
        "RB": "RV", "RWB": "RV", "CDM": "DM", "CM": "ZM",
        "CAM": "OM", "LM": "LF", "LW": "LF", "RM": "RF",
        "RW": "RF", "CF": "MS", "ST": "ST"
    };
    return mapping[primaryPos] || "ZM";
}

export class Player {
    constructor(vorname, nachname, alter, position, ovr, pot, vertrag, stats = {}) {
        this.vorname = vorname;
        this.nachname = nachname;
        this.alter = alter;
        this.position = position;
        this.ovr = ovr;
        this.pot = pot;
        this.vertrag = vertrag;
        
        this.verletzt_bis = stats.verletzt_bis || 0;
        this.gesperrt_bis = stats.gesperrt_bis || 0;
        this.gelbe_karten = stats.gelbe_karten || 0;
        
        this.fitness = stats.fitness !== undefined ? stats.fitness : 1.0;
        this.moral = stats.moral !== undefined ? stats.moral : 1.0;
        this.form = stats.form !== undefined ? stats.form : 1.0;
        
        this.offense = stats.offense !== undefined ? stats.offense : (position !== "TW" ? ovr : 10);
        this.defense = stats.defense !== undefined ? stats.defense : (position !== "TW" ? ovr : 20);
        this.gk = stats.gk !== undefined ? stats.gk : (position === "TW" ? ovr : 10);
        
        this.marktwert = this.berechneMarktwert();
        
        // Match-Status
        this.yellow_cards_match = 0;
        this.is_sent_off = false;
        this.is_injured_match = false;
        this.injury_details = null;
    }

    get name() {
        return `${this.vorname} ${this.nachname}`.trim();
    }

    berechneMarktwert() {
        const basis = Math.pow(this.ovr - 40, 2) * 0.05;
        let faktor = 1.0;
        if (this.alter < 23) {
            faktor = 1.2;
        } else if (this.alter > 30) {
            faktor = Math.max(0.1, 1.0 - (this.alter - 30) * 0.1);
        }
        return parseFloat((basis * faktor).toFixed(1));
    }

    alterung() {
        this.alter += 1;
        this.vertrag -= 1;
        let change = 0;
        if (this.alter <= 23) {
            change = Math.floor(Math.random() * 4); // 0 bis 3
        } else if (this.alter <= 30) {
            change = Math.floor(Math.random() * 3) - 1; // -1 bis 1
        } else {
            change = Math.floor(Math.random() * 5) - 5; // -5 bis -1
        }
        this.ovr = Math.max(40, Math.min(this.pot, this.ovr + change));
        this.marktwert = this.berechneMarktwert();
    }
}

export class Club {
    constructor(name, liga_name, realData = false) {
        this.name = name;
        this.liga_name = liga_name;
        this.budget = 50000000;
        this.kader = [];
        this.aufstellung = [];
        this.bank = [];
        
        this.punkte = 0;
        this.tore = 0;
        this.gegentore = 0;
        this.siege = 0;
        this.unentschieden = 0;
        this.niederlagen = 0;
        
        this.tactic = "Ausgeglichen";
        this.substitutions_made = 0;
        this.max_substitutions = 5;
        
        this.avg_ovr = 0;
        this.offense_power = 0;
        this.defense_power = 0;
        this.gk_quality = 0;
        this.avg_fitness = 0;
        this.avg_moral = 0;
        this.avg_form = 0;

        if (realData && BUNDESLIGA_DB[name]) {
            this.loadRealData(name);
        } else {
            this.generiereZufallskader();
        }
        this.autoAufstellung();
    }

    loadRealData(name) {
        const teamData = BUNDESLIGA_DB[name];
        const allPlayers = [...(teamData.stammspieler || []), ...(teamData.auswechselspieler || [])];
        
        allPlayers.forEach(p => {
            const nameParts = p.short_name.split(' ');
            const vn = nameParts.length > 1 ? nameParts[0] : "";
            const nn = nameParts.length > 1 ? nameParts.slice(1).join(' ') : nameParts[0];
            
            const off = p.shooting || p.overall || 75;
            const deff = p.defending || p.overall || 75;
            const isGK = p.player_positions && p.player_positions.includes("GK");
            const gkVal = isGK ? (p.overall || 75) : 10;
            
            const player = new Player(vn, nn, p.age || 25, mapPosition(p.player_positions), 
                                     p.overall || 75, p.potential || 80, 
                                     Math.floor(Math.random() * 5) + 1,
                                     { offense: off, defense: deff, gk: gkVal });
            this.kader.push(player);
        });
        
        if (this.kader.length > 0) {
            const avgKaderOvr = this.kader.reduce((sum, p) => sum + p.ovr, 0) / this.kader.length;
            this.budget = Math.floor((avgKaderOvr - 70) * 10000000);
            if (this.budget < 5000000) this.budget = 5000000;
        }
    }

    generiereZufallskader() {
        const vornamen = ["Max", "Paul", "Leon", "Lukas", "Jonas"];
        const nachnamen = ["Müller", "Schmidt", "Schneider", "Fischer", "Weber"];
        for (let i = 0; i < 22; i++) {
            const p = new Player(
                vornamen[Math.floor(Math.random() * vornamen.length)],
                nachnamen[Math.floor(Math.random() * nachnamen.length)],
                Math.floor(Math.random() * 18) + 18,
                POSITIONS[Math.floor(Math.random() * POSITIONS.length)],
                Math.floor(Math.random() * 26) + 60,
                Math.floor(Math.random() * 26) + 70,
                Math.floor(Math.random() * 5) + 1
            );
            this.kader.push(p);
        }
    }

    autoAufstellung() {
        const verfuegbar = this.kader
            .filter(p => p.verletzt_bis === 0 && p.gesperrt_bis === 0)
            .sort((a, b) => b.ovr - a.ovr);
            
        this.aufstellung = [];
        const tws = verfuegbar.filter(p => p.position === "TW");
        if (tws.length > 0) {
            this.aufstellung.push(tws[0]);
            const idx = verfuegbar.indexOf(tws[0]);
            verfuegbar.splice(idx, 1);
        }
        
        const remainingNeeded = 11 - this.aufstellung.length;
        this.aufstellung.push(...verfuegbar.slice(0, remainingNeeded));
        
        const usedIds = this.aufstellung.map(p => p.name);
        this.bank = this.kader
            .filter(p => !usedIds.includes(p.name) && p.verletzt_bis === 0 && p.gesperrt_bis === 0)
            .sort((a, b) => b.ovr - a.ovr)
            .slice(0, 7);
    }

    updateStats(toreErzielt, toreKassiert) {
        this.tore += toreErzielt;
        this.gegentore += toreKassiert;
        if (toreErzielt > toreKassiert) {
            this.punkte += 3;
            this.siege += 1;
        } else if (toreErzielt === toreKassiert) {
            this.punkte += 1;
            this.unentschieden += 1;
        } else {
            this.niederlagen += 1;
        }
    }

    analyzeTeam() {
        const onField = this.aufstellung.filter(p => !p.is_sent_off && !p.is_injured_match);
        if (onField.length === 0) return;

        const count = onField.length;
        this.avg_ovr = onField.reduce((s, p) => s + p.ovr, 0) / count;
        this.offense_power = onField.reduce((s, p) => s + p.offense, 0) / count;
        this.defense_power = onField.reduce((s, p) => s + p.defense, 0) / count;
        this.avg_fitness = onField.reduce((s, p) => s + p.fitness, 0) / count;
        this.avg_moral = onField.reduce((s, p) => s + p.moral, 0) / count;
        this.avg_form = onField.reduce((s, p) => s + p.form, 0) / count;
        
        const tws = onField.filter(p => p.position === "TW");
        this.gk_quality = tws.length > 0 ? tws[0].gk : (this.avg_ovr * 0.5);
    }
}
