/**
 * ui.js - Steuert die Benutzeroberfläche und verbindet alle Module.
 */
import { Career } from './season.js';
import { TransferMarket } from './transfermarkt.js';
import { SaveSystem } from './saveSystem.js';
import { BUNDESLIGA_DB } from './database.js';

class GameUI {
    constructor() {
        this.career = new Career();
        this.transferMarket = new TransferMarket(this.career);
        this.init();
    }

    init() {
        this.renderTeamSelection();
        if (SaveSystem.hasSave()) {
            document.getElementById('load-game-btn').style.display = 'inline-block';
        }
        window.gameUI = this; // Globaler Zugriff für Buttons
    }

    renderTeamSelection() {
        const container = document.getElementById('team-selection');
        Object.keys(BUNDESLIGA_DB).forEach(teamName => {
            const card = document.createElement('div');
            card.className = 'team-card';
            card.innerHTML = `<h3>${teamName}</h3>`;
            card.onclick = () => this.startGame(teamName);
            container.appendChild(card);
        });
    }

    startGame(teamName) {
        this.career.starte(teamName);
        this.showScreen('dashboard');
        document.getElementById('start-screen').classList.remove('active');
        document.getElementById('main-header').style.display = 'flex';
        this.updateUI();
    }

    loadGame() {
        const data = SaveSystem.load();
        if (data) {
            // In einer echten Implementierung müssten hier die Instanzen korrekt wiederhergestellt werden
            // Für diesen Prototyp starten wir eine neue Karriere mit dem gespeicherten Team
            this.startGame(data.user_verein_name || "FC Bayern München");
            alert("Spielstand geladen (Basis-Daten wiederhergestellt).");
        }
    }

    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(screenId).classList.add('active');
        this.updateUI();
    }

    updateUI() {
        if (!this.career.user_verein) return;

        // Header
        document.getElementById('user-club-name').innerText = this.career.user_verein.name;
        document.getElementById('game-date').innerText = `Saison ${this.career.saison} - Woche ${this.career.woche}`;
        document.getElementById('user-budget').innerText = this.career.user_verein.budget.toLocaleString() + " €";

        // Dashboard
        this.renderEmails();
        this.renderNextMatch();

        // Kader
        this.renderKader();

        // Tabelle
        this.renderTabelle();

        // Transfermarkt
        this.renderTransfermarkt();
        
        // Speichern
        SaveSystem.save({
            user_verein_name: this.career.user_verein.name,
            saison: this.career.saison,
            woche: this.career.woche
        });
    }

    renderEmails() {
        const list = document.getElementById('email-list');
        list.innerHTML = '';
        this.career.emails.forEach(email => {
            const li = document.createElement('li');
            li.innerHTML = `<strong>${email.absender}:</strong> ${email.betreff}`;
            list.appendChild(li);
        });
    }

    renderNextMatch() {
        const info = document.getElementById('next-match-info');
        if (this.career.woche < this.career.liga.spielplan.length) {
            const tag = this.career.liga.spielplan[this.career.woche];
            const match = tag.find(m => m[0] === this.career.user_verein || m[1] === this.career.user_verein);
            if (match) {
                info.innerText = `${match[0].name} vs. ${match[1].name}`;
            } else {
                info.innerText = "Spielfrei";
            }
        } else {
            info.innerText = "Saison beendet";
        }
    }

    renderKader() {
        const tbody = document.querySelector('#kader-table tbody');
        tbody.innerHTML = '';
        this.career.user_verein.kader.forEach(p => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${p.name}</td>
                <td>${p.position}</td>
                <td>${p.alter}</td>
                <td>${p.ovr}</td>
                <td>${p.pot}</td>
                <td>${p.marktwert.toFixed(1)} Mio. €</td>
                <td>${(p.fitness * 100).toFixed(0)}%</td>
            `;
            tbody.appendChild(tr);
        });
    }

    renderTabelle() {
        const tbody = document.querySelector('#league-table tbody');
        tbody.innerHTML = '';
        const tabelle = this.career.getTabelle();
        tabelle.forEach((v, i) => {
            const tr = document.createElement('tr');
            if (v === this.career.user_verein) tr.style.fontWeight = 'bold';
            tr.innerHTML = `
                <td>${i + 1}</td>
                <td>${v.name}</td>
                <td>${v.siege + v.unentschieden + v.niederlagen}</td>
                <td>${v.siege}</td>
                <td>${v.unentschieden}</td>
                <td>${v.niederlagen}</td>
                <td>${v.tore}:${v.gegentore}</td>
                <td>${v.punkte}</td>
            `;
            tbody.appendChild(tr);
        });
    }

    renderTransfermarkt() {
        const tbody = document.querySelector('#transfer-table tbody');
        tbody.innerHTML = '';
        const players = this.transferMarket.getAvailablePlayers().slice(0, 20); // Top 20 zeigen
        players.forEach(item => {
            const p = item.player;
            const tr = document.createElement('tr');
            const price = Math.floor(p.marktwert * 1000000 * 1.2);
            tr.innerHTML = `
                <td>${p.name}</td>
                <td>${item.club.name}</td>
                <td>${p.position}</td>
                <td>${p.alter}</td>
                <td>${p.ovr}</td>
                <td>${(price/1000000).toFixed(1)} Mio. €</td>
                <td><button class="btn btn-primary" onclick="window.gameUI.buyPlayer('${p.name}', '${item.club.name}', ${price})">Kaufen</button></td>
            `;
            tbody.appendChild(tr);
        });
    }

    buyPlayer(playerName, clubName, price) {
        const players = this.transferMarket.getAvailablePlayers();
        const item = players.find(i => i.player.name === playerName && i.club.name === clubName);
        if (item) {
            const res = this.transferMarket.buyPlayer(item.player, item.club, price);
            alert(res.message);
            this.updateUI();
        }
    }

    nextWeek() {
        const berichte = this.career.simuliereWoche();
        if (this.career.letzter_bericht) {
            this.showMatchReport(this.career.letzter_bericht);
        } else {
            alert(berichte.join('\n') || "Woche simuliert.");
            this.updateUI();
        }
    }

    showMatchReport(report) {
        document.getElementById('match-title').innerText = `${report.home_team} vs. ${report.away_team}`;
        document.getElementById('match-score').innerText = `${report.score[0]} : ${report.score[1]}`;
        const eventsDiv = document.getElementById('match-events');
        eventsDiv.innerHTML = '';
        report.events.forEach(ev => {
            const div = document.createElement('div');
            div.className = 'match-event';
            div.innerText = ev.text;
            eventsDiv.appendChild(div);
        });
        document.getElementById('match-overlay').style.display = 'flex';
    }

    closeMatchReport() {
        document.getElementById('match-overlay').style.display = 'none';
        this.career.letzter_bericht = null;
        this.updateUI();
    }
}

// UI beim Laden initialisieren
document.addEventListener('DOMContentLoaded', () => {
    new GameUI();
});
