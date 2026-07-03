/**
 * matchEngine.js - Die Logik für die Spielsimulation.
 */
export class MatchSimulation {
    static TACTICS = {
        "Defensiv": { offense: 0.8, defense: 1.2, possession: 0.4, fitness_cost: 0.9, card_risk: 1.0 },
        "Ausgeglichen": { offense: 1.0, defense: 1.0, possession: 0.5, fitness_cost: 1.0, card_risk: 1.0 },
        "Offensiv": { offense: 1.3, defense: 0.7, possession: 0.6, fitness_cost: 1.1, card_risk: 1.1 },
        "Pressing": { offense: 1.1, defense: 1.1, possession: 0.5, fitness_cost: 1.4, card_risk: 1.3 },
        "Konter": { offense: 1.2, defense: 1.1, possession: 0.3, fitness_cost: 1.0, card_risk: 0.9 },
        "Ballbesitz": { offense: 1.0, defense: 1.0, possession: 0.7, fitness_cost: 0.9, card_risk: 0.8 }
    };

    static INJURY_TYPES = [
        { name: "Prellung", weeks: 1, prob: 0.6 },
        { name: "Zerrung", weeks: 2, prob: 0.25 },
        { name: "Bänderriss", weeks: 6, prob: 0.1 },
        { name: "Kreuzbandriss", weeks: 24, prob: 0.05 }
    ];

    constructor(homeTeam, awayTeam) {
        this.home = homeTeam;
        this.away = awayTeam;
        this.score = [0, 0];
        this.events = [];
        this.minute = 0;
        this.stoppage_time = 0;
    }

    simulate() {
        this.stoppage_time = Math.floor(Math.random() * 6) + 1;
        const totalTime = 90 + this.stoppage_time;
        
        // Reset Match-Status
        [this.home, this.away].forEach(team => {
            team.substitutions_made = 0;
            const allMatchPlayers = [...team.aufstellung, ...team.bank];
            allMatchPlayers.forEach(p => {
                p.yellow_cards_match = 0;
                p.is_sent_off = false;
                p.is_injured_match = false;
                p.injury_details = null;
            });
        });
        
        for (let m = 1; m <= totalTime; m++) {
            this.minute = m;
            this._simulateMinute();
            
            if (m % 15 === 0) {
                this._checkSubstitutions(this.home);
                this._checkSubstitutions(this.away);
            }
        }

        return this._generateReport();
    }

    _simulateMinute() {
        const [hProb, aProb] = this._calculateCurrentProbs();
        const roll = Math.random();
        
        if (roll < hProb) {
            this._handleGoal(this.home, this.away, true);
        } else if (roll < hProb + aProb) {
            this._handleGoal(this.away, this.home, false);
        } else if (roll < hProb + aProb + 0.004) {
            this._handleCard();
        } else if (roll < hProb + aProb + 0.0048) {
            this._handleInjury();
        }

        [this.home, this.away].forEach(team => {
            const tacticData = MatchSimulation.TACTICS[team.tactic] || MatchSimulation.TACTICS["Ausgeglichen"];
            const cost = tacticData.fitness_cost * 0.001;
            team.aufstellung.forEach(p => {
                if (!p.is_injured_match && !p.is_sent_off) {
                    p.fitness = Math.max(0.1, p.fitness - cost);
                }
            });
        });
    }

    _calculateCurrentProbs() {
        const probs = [];
        const teams = [[this.home, this.away], [this.away, this.home]];
        
        teams.forEach(([team, opponent]) => {
            team.analyzeTeam();
            opponent.analyzeTeam();
            
            let power = (team.avg_ovr * 0.5 + team.offense_power * 0.5);
            let oppDef = (opponent.avg_ovr * 0.5 + opponent.defense_power * 0.5);
            
            const tData = MatchSimulation.TACTICS[team.tactic] || MatchSimulation.TACTICS["Ausgeglichen"];
            const oData = MatchSimulation.TACTICS[opponent.tactic] || MatchSimulation.TACTICS["Ausgeglichen"];
            
            power *= tData.offense;
            oppDef *= oData.defense;
            
            const playersCount = team.aufstellung.filter(p => !p.is_sent_off && !p.is_injured_match).length;
            power *= (1.0 - (11 - playersCount) * 0.1);
            
            const condition = (team.avg_fitness * 0.4 + team.avg_moral * 0.3 + team.avg_form * 0.3);
            power *= (0.85 + condition * 0.15);
            
            const chance = (power / (oppDef + opponent.gk_quality * 0.2)) * 0.015;
            probs.push(chance);
        });
        
        return probs;
    }

    _handleGoal(team, opponent, isHome) {
        const onField = team.aufstellung.filter(p => !p.is_sent_off && !p.is_injured_match);
        if (onField.length === 0) return;

        const weights = onField.map(p => {
            if (p.position === "ST") return 10;
            if (["LF", "RF", "MS"].includes(p.position)) return 7;
            if (["OM", "ZM"].includes(p.position)) return 4;
            if (["LM", "RM"].includes(p.position)) return 3;
            if (["IV", "LV", "RV"].includes(p.position)) return 1;
            return 0.01;
        });
        
        const scorer = this._weightedRandom(onField, weights);
        
        const assistWeights = onField.map(p => {
            if (p === scorer) return 0;
            if (["LF", "RF", "OM", "LM", "RM"].includes(p.position)) return 8;
            if (["ZM", "LV", "RV"].includes(p.position)) return 4;
            if (p.position === "ST") return 2;
            return 0.1;
        });
        
        // Add a "no assist" option
        const assistCandidates = [...onField, null];
        const finalAssistWeights = [...assistWeights, 5];
        const assist = this._weightedRandom(assistCandidates, finalAssistWeights);
        
        if (isHome) this.score[0]++;
        else this.score[1]++;
        
        let txt = `${this.minute}’ Tor ${scorer.name}`;
        if (assist) txt += ` (Vorlage ${assist.name})`;
        
        this.events.push({
            minute: this.minute, type: "Tor", team: team.name, 
            player: scorer.name, assist: assist ? assist.name : null, text: txt
        });
    }

    _handleCard() {
        const team = Math.random() < 0.5 ? this.home : this.away;
        const onField = team.aufstellung.filter(p => !p.is_sent_off && !p.is_injured_match);
        if (onField.length === 0) return;
        
        const tacticData = MatchSimulation.TACTICS[team.tactic] || MatchSimulation.TACTICS["Ausgeglichen"];
        if (Math.random() > 0.1 * tacticData.card_risk) return;

        const player = onField[Math.floor(Math.random() * onField.length)];
        const isSecondYellow = player.yellow_cards_match === 1 && Math.random() < 0.2;
        const isStraightRed = Math.random() < 0.1;
        
        if (isStraightRed) {
            player.is_sent_off = true;
            this.events.push({ minute: this.minute, type: "Rote Karte", team: team.name, player: player.name, text: `${this.minute}’ Rote Karte ${player.name}` });
        } else if (isSecondYellow) {
            player.yellow_cards_match++;
            player.is_sent_off = true;
            this.events.push({ minute: this.minute, type: "Gelb-Rote Karte", team: team.name, player: player.name, text: `${this.minute}’ Gelb-Rote Karte ${player.name}` });
        } else {
            player.yellow_cards_match++;
            this.events.push({ minute: this.minute, type: "Gelbe Karte", team: team.name, player: player.name, text: `${this.minute}’ Gelbe Karte ${player.name}` });
        }
    }

    _handleInjury() {
        const team = Math.random() < 0.5 ? this.home : this.away;
        const onField = team.aufstellung.filter(p => !p.is_sent_off && !p.is_injured_match);
        if (onField.length === 0) return;
        
        const player = onField[Math.floor(Math.random() * onField.length)];
        const types = MatchSimulation.INJURY_TYPES.map(t => t.name);
        const weights = MatchSimulation.INJURY_TYPES.map(t => t.prob);
        const iTypeName = this._weightedRandom(types, weights);
        const iData = MatchSimulation.INJURY_TYPES.find(t => t.name === iTypeName);
        
        player.is_injured_match = true;
        player.injury_details = { type: iTypeName, duration: iData.weeks };
        
        this.events.push({
            minute: this.minute, type: "Verletzung", team: team.name, 
            player: player.name, text: `${this.minute}’ Verletzung ${player.name} (${iTypeName}, ca. ${iData.weeks} Wochen)`
        });
        this._checkSubstitutions(team, player);
    }

    _checkSubstitutions(team, forceInjured = null) {
        if (team.substitutions_made >= team.max_substitutions) return;
        
        if (forceInjured) {
            this._doSub(team, forceInjured);
            return;
        }
        
        if (this.minute >= 60) {
            const playersByFitness = team.aufstellung
                .filter(p => !p.is_injured_match && !p.is_sent_off)
                .sort((a, b) => a.fitness - b.fitness);
                
            for (let p of playersByFitness) {
                if (p.fitness < 0.7) {
                    if (this._doSub(team, p)) return;
                }
            }
        }
        
        if (this.minute >= 75) {
            const isTrailing = (team === this.home && this.score[0] < this.score[1]) || (team === this.away && this.score[1] < this.score[0]);
            if (isTrailing && Math.random() < 0.3) {
                const defPlayers = team.aufstellung.filter(p => ["IV", "LV", "RV", "DM"].includes(p.position) && !p.is_sent_off);
                if (defPlayers.length > 0) {
                    this._doSub(team, defPlayers[Math.floor(Math.random() * defPlayers.length)]);
                }
            }
        }
    }

    _doSub(team, playerOut) {
        if (team.bank.length === 0) return false;
        
        let playerIn;
        if (playerOut.position === "TW") {
            const twsOnBank = team.bank.filter(p => p.position === "TW");
            if (twsOnBank.length > 0) {
                playerIn = twsOnBank[0];
                team.bank.splice(team.bank.indexOf(playerIn), 1);
            } else {
                team.bank.sort((a, b) => b.ovr - a.ovr);
                playerIn = team.bank.shift();
            }
        } else {
            const fieldPlayersBank = team.bank.filter(p => p.position !== "TW");
            if (fieldPlayersBank.length > 0) {
                fieldPlayersBank.sort((a, b) => b.ovr - a.ovr);
                playerIn = fieldPlayersBank[0];
                team.bank.splice(team.bank.indexOf(playerIn), 1);
            } else {
                playerIn = team.bank.shift();
            }
        }

        const idx = team.aufstellung.indexOf(playerOut);
        if (idx !== -1) {
            team.aufstellung[idx] = playerIn;
            team.substitutions_made++;
            this.events.push({
                minute: this.minute, type: "Auswechslung", team: team.name,
                player_in: playerIn.name, player_out: playerOut.name,
                text: `${this.minute}’ Auswechslung: ${playerIn.name} für ${playerOut.name}`
            });
            return true;
        }
        return false;
    }

    _generateReport() {
        return {
            home_team: this.home.name, away_team: this.away.name,
            score: [...this.score], events: [...this.events],
            stats: { home_subs: this.home.substitutions_made, away_subs: this.away.substitutions_made }
        };
    }

    _weightedRandom(items, weights) {
        const totalWeight = weights.reduce((sum, w) => sum + w, 0);
        let random = Math.random() * totalWeight;
        for (let i = 0; i < items.length; i++) {
            if (random < weights[i]) return items[i];
            random -= weights[i];
        }
        return items[0];
    }
}
