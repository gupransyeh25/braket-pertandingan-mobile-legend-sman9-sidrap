"use strict";

const SHEET_ID = "14twM6J3nbAtGrrl4pd_VY2c2OJlSgsL5f6rpSQKl9NQ";
const DEFAULT_ROSTER_GID = "";
const POLL_INTERVAL_MS = 30_000;
const REQUIRED_TEAM_COUNT = 6;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const input = String(text).replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

function normalizeHeader(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function columnIndex(headers, aliases) {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const index = normalized.indexOf(normalizeHeader(alias));
    if (index !== -1) return index;
  }
  return -1;
}

const ROSTER_HEADERS = ["nama tim", "nama team", "team name", "team", "tim", "squad", "nama squad", "nama regu"];
const TEAM_ONE_HEADERS = ["tim 1", "team 1", "team a", "tim a"];
const MATCH_ID_HEADERS = ["match id", "id match", "kode pertandingan", "match code"];

function locateTable(rows, type) {
  const aliases = type === "roster" ? ROSTER_HEADERS : TEAM_ONE_HEADERS;
  for (let i = 0; i < Math.min(rows.length, 12); i += 1) {
    if (columnIndex(rows[i], aliases) !== -1) {
      return { headers: rows[i], data: rows.slice(i + 1) };
    }
  }
  return null;
}

function parseTeams(csv) {
  const table = locateTable(parseCsv(csv), "roster");
  if (!table) return { teams: [], state: "missing-header" };
  const nameIndex = columnIndex(table.headers, ROSTER_HEADERS);
  const statusIndex = columnIndex(table.headers, ["status", "status pendaftaran", "registration status"]);
  const excluded = new Set(["batal", "dibatalkan", "cancel", "cancelled", "canceled", "ditolak", "rejected", "tidak valid"]);
  const teams = [];
  const seen = new Set();

  for (const row of table.data) {
    const name = String(row[nameIndex] || "").trim();
    const status = statusIndex === -1 ? "" : normalizeHeader(row[statusIndex]);
    if (!name || excluded.has(status)) continue;
    const key = normalizeHeader(name);
    if (seen.has(key)) continue;
    seen.add(key);
    teams.push(name);
  }

  if (teams.length === 0) return { teams, state: "empty" };
  if (teams.length < REQUIRED_TEAM_COUNT) return { teams, state: "too-few" };
  if (teams.length > REQUIRED_TEAM_COUNT) return { teams, state: "too-many" };
  return { teams, state: "ready" };
}

function numericScore(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  const parsed = Number(text.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseMatches(csv) {
  const table = locateTable(parseCsv(csv), "matches");
  if (!table) return { matches: [], state: "missing-header" };
  const headers = table.headers;
  const team1Index = columnIndex(headers, TEAM_ONE_HEADERS);
  const team2Index = columnIndex(headers, ["tim 2", "team 2", "team b", "tim b"]);
  const score1Index = columnIndex(headers, ["skor 1", "score 1", "skor tim 1", "score team 1", "skor a"]);
  const score2Index = columnIndex(headers, ["skor 2", "score 2", "skor tim 2", "score team 2", "skor b"]);
  const winnerIndex = columnIndex(headers, ["pemenang", "winner"]);
  const statusIndex = columnIndex(headers, ["status", "status pertandingan", "match status"]);
  const matchIdIndex = columnIndex(headers, MATCH_ID_HEADERS);
  const matches = [];

  for (const row of table.data) {
    const team1 = String(row[team1Index] || "").trim();
    const team2 = String(row[team2Index] || "").trim();
    if (!team1 || !team2) continue;
    matches.push({
      matchId: matchIdIndex === -1 ? "" : String(row[matchIdIndex] || "").trim(),
      team1,
      team2,
      score1: score1Index === -1 ? null : numericScore(row[score1Index]),
      score2: score2Index === -1 ? null : numericScore(row[score2Index]),
      winner: winnerIndex === -1 ? "" : String(row[winnerIndex] || "").trim(),
      status: statusIndex === -1 ? "" : normalizeHeader(row[statusIndex])
    });
  }
  return { matches, state: matches.length ? "ready" : "empty" };
}

function normalizeName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

function matchKey(team1, team2) {
  return [normalizeName(team1), normalizeName(team2)].sort().join("::");
}

function normalizeMatchId(value) {
  return String(value || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function indexResults(resultRows) {
  const byId = new Map();
  const byPairGroups = new Map();
  for (const result of resultRows) {
    if (result.matchId) byId.set(normalizeMatchId(result.matchId), result);
    const key = matchKey(result.team1, result.team2);
    const group = byPairGroups.get(key) || [];
    group.push(result);
    byPairGroups.set(key, group);
  }
  const byPair = new Map();
  for (const [key, group] of byPairGroups) {
    if (group.length === 1 && !group[0].matchId) byPair.set(key, group[0]);
  }
  return { byId, byPair };
}

function resultFor(result, team1, team2) {
  if (!result) return { status: "upcoming", winner: "", loser: "", score1: null, score2: null };
  const reversed = normalizeName(result.team1) === normalizeName(team2);
  const score1 = reversed ? result.score2 : result.score1;
  const score2 = reversed ? result.score1 : result.score2;
  const explicitWinner = normalizeName(result.winner);
  const declaredWinner = explicitWinner === normalizeName(team1) ? team1
    : explicitWinner === normalizeName(team2) ? team2
      : score1 !== null && score2 !== null && score1 !== score2 ? (score1 > score2 ? team1 : team2)
        : "";
  const liveStatuses = new Set(["live", "berlangsung", "sedang berlangsung", "in progress"]);
  const completedStatuses = new Set(["selesai", "completed", "complete", "final"]);
  const status = liveStatuses.has(result.status) ? "live"
    : declaredWinner || completedStatuses.has(result.status) || (score1 !== null && score2 !== null) ? "completed"
      : "upcoming";
  const winner = status === "live" ? "" : declaredWinner;
  const loser = winner ? (winner === team1 ? team2 : team1) : "";
  return { status, winner, loser, score1, score2 };
}

function createMatch(id, number, team1, team2, results) {
  const match = { id, number, team1: team1 || "", team2: team2 || "" };
  if (!team1 || !team2) {
    return { ...match, status: "tbd", winner: "", loser: "", score1: null, score2: null };
  }
  const pair = matchKey(team1, team2);
  const idResult = results.byId.get(normalizeMatchId(id));
  const result = idResult && matchKey(idResult.team1, idResult.team2) === pair
    ? idResult
    : results.byPair.get(pair);
  return { ...match, ...resultFor(result, team1, team2) };
}

function createBye(id, number, team) {
  return team
    ? { id, number, team1: team, team2: "", status: "bye", winner: team, loser: "", score1: null, score2: null }
    : { id, number, team1: "", team2: "", status: "tbd", winner: "", loser: "", score1: null, score2: null };
}

function buildBracket(teams, resultRows = []) {
  if (teams.length !== REQUIRED_TEAM_COUNT) {
    return { winnersRounds: [], losersRounds: [], grandFinal: null, champion: "", state: "invalid-team-count" };
  }

  const results = indexResults(resultRows);
  const winnersRoundOne = [
    createBye("w1-1", 1, teams[0]),
    createMatch("w1-2", 2, teams[3], teams[4], results),
    createMatch("w1-3", 3, teams[2], teams[5], results),
    createBye("w1-4", 4, teams[1])
  ];
  const winnersSemifinals = [
    createMatch("w2-1", 1, winnersRoundOne[0].winner, winnersRoundOne[1].winner, results),
    createMatch("w2-2", 2, winnersRoundOne[2].winner, winnersRoundOne[3].winner, results)
  ];
  const winnersFinal = createMatch("wf-1", 1, winnersSemifinals[0].winner, winnersSemifinals[1].winner, results);

  const losersRoundOne = [
    createMatch("l1-1", 1, winnersRoundOne[1].loser, winnersRoundOne[2].loser, results)
  ];
  const semifinalLosers = winnersSemifinals.map((match) => match.loser).filter(Boolean);
  const seededSemifinalLosers = semifinalLosers.sort((teamA, teamB) => teams.indexOf(teamA) - teams.indexOf(teamB));
  const losersRoundTwo = [
    createMatch("l2-1", 1, losersRoundOne[0].winner, seededSemifinalLosers[1], results),
    createBye("l2-2", 2, seededSemifinalLosers[0])
  ];
  const losersRoundThree = [
    createMatch("l3-1", 1, losersRoundTwo[0].winner, losersRoundTwo[1].winner, results)
  ];
  const losersFinal = createMatch("lf-1", 1, losersRoundThree[0].winner, winnersFinal.loser, results);
  const grandFinal = createMatch("gf-1", 1, winnersFinal.winner, losersFinal.winner, results);

  return {
    winnersRounds: [
      { name: "Babak 1", matches: winnersRoundOne },
      { name: "Semifinal", matches: winnersSemifinals },
      { name: "Final Jalur Pemenang", matches: [winnersFinal] }
    ],
    losersRounds: [
      { name: "Babak 1", matches: losersRoundOne },
      { name: "Babak 2", matches: losersRoundTwo },
      { name: "Babak 3", matches: losersRoundThree },
      { name: "Final Jalur Pecundang", matches: [losersFinal] }
    ],
    grandFinal,
    champion: grandFinal.winner || "",
    state: "ready"
  };
}

function initApp() {
  const form = document.getElementById("source-form");
  const rosterInput = document.getElementById("roster-gid");
  const resultsInput = document.getElementById("results-gid");
  const refreshButton = document.getElementById("refresh-button");
  const connection = document.querySelector(".connection");
  const connectionLabel = document.getElementById("connection-label");
  const syncMessage = document.getElementById("sync-message");
  const syncMessageText = document.getElementById("sync-message-text");
  const bracketContent = document.getElementById("bracket-content");
  const championContent = document.getElementById("champion-content");
  const teamCount = document.getElementById("team-count");
  const teamCountDetail = document.getElementById("team-count-detail");
  const lastUpdated = document.getElementById("last-updated");
  let syncing = false;
  let rosterState = { state: "missing-gid", teams: [] };
  let resultRows = [];

  const query = new URLSearchParams(window.location.search);
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem("sidrap-arena-sheets") || "{}");
  } catch {
    saved = {};
  }
  rosterInput.value = query.get("rosterGid") || query.get("gid") || saved.rosterGid || DEFAULT_ROSTER_GID;
  resultsInput.value = query.get("resultsGid") || query.get("matchGid") || saved.resultsGid || "";

  function setMessage(message, type = "") {
    syncMessageText.textContent = message;
    syncMessage.classList.toggle("is-error", type === "error");
    syncMessage.classList.toggle("is-warning", type === "warning");
  }

  function setConnection(state, label) {
    connection.classList.toggle("is-online", state === "online");
    connection.classList.toggle("is-error", state === "error");
    connectionLabel.textContent = label;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = { rosterGid: rosterInput.value.trim(), resultsGid: resultsInput.value.trim() };
    try {
      localStorage.setItem("sidrap-arena-sheets", JSON.stringify(values));
    } catch {
      setMessage("Pengaturan hanya berlaku selama tab ini terbuka karena penyimpanan browser tidak tersedia.", "warning");
    }
    sync();
  });
  refreshButton.addEventListener("click", () => sync());

  async function fetchCsv(gid) {
    if (!/^\d+$/.test(gid)) throw new Error("GID harus berupa angka dari URL tab spreadsheet.");
    const urls = [
      `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${encodeURIComponent(gid)}`,
      `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(gid)}`
    ];
    let lastError;
    for (const url of urls) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15_000);
      try {
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error(`Google Sheets merespons HTTP ${response.status}.`);
        const text = await response.text();
        if (/^\s*<(?:!doctype|html)/i.test(text)) {
          throw new Error("Respons bukan CSV. Pastikan spreadsheet dapat dilihat oleh siapa saja dengan link.");
        }
        return text;
      } catch (error) {
        lastError = error.name === "AbortError" ? new Error("Koneksi ke Google Sheets melewati batas waktu.") : error;
      } finally {
        window.clearTimeout(timeout);
      }
    }
    throw new Error(lastError instanceof Error ? lastError.message : "Spreadsheet tidak dapat diakses.");
  }

  async function sync() {
    if (syncing) return;
    const rosterGid = rosterInput.value.trim();
    const resultsGid = resultsInput.value.trim();
    if (!rosterGid) {
      rosterState = { state: "missing-gid", teams: [] };
      setConnection("", "MENUNGGU TAB ROSTER");
      setMessage("Pilih GID tab roster untuk mulai membaca spreadsheet. Tab saat ini berisi panduan.");
      render();
      return;
    }
    syncing = true;
    refreshButton.disabled = true;
    refreshButton.innerHTML = '<span class="refresh-icon" aria-hidden="true">↻</span> MEMUAT…';
    setConnection("", "MENGAMBIL DATA");
    setMessage("Mengambil data roster dari Google Sheets…");
    try {
      const rosterCsv = await fetchCsv(rosterGid);
      rosterState = parseTeams(rosterCsv);
      let resultWarning = "";
      if (resultsGid) {
        try {
          const parsed = parseMatches(await fetchCsv(resultsGid));
          resultRows = parsed.matches;
          if (parsed.state !== "ready") resultWarning = " Tab hasil terbaca, tetapi belum memiliki pasangan tim yang lengkap.";
        } catch (error) {
          resultRows = [];
          resultWarning = ` Tab hasil belum dapat dibaca: ${error.message}`;
        }
      } else {
        resultRows = [];
      }
      lastUpdated.textContent = new Intl.DateTimeFormat("id-ID", {
        day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit"
      }).format(new Date());
      setConnection("online", "SUMBER TERHUBUNG");
      const count = rosterState.teams.length;
      if (rosterState.state === "ready") {
        setMessage(`${count} tim roster ditemukan. Data diperbarui otomatis setiap 30 detik.${resultWarning}`, resultWarning ? "warning" : "");
      } else if (rosterState.state === "missing-header") {
        setMessage(`Tab gid=${rosterGid} terbaca, tetapi tidak memiliki kolom roster yang dikenali. Tambahkan “Nama Tim” atau pilih GID tab roster.${resultWarning}`, "warning");
      } else if (rosterState.state === "empty") {
        setMessage(`Kolom roster terbaca pada gid=${rosterGid}, tetapi belum ada tim yang dapat dihitung.${resultWarning}`, "warning");
      } else if (rosterState.state === "too-few") {
        setMessage(`Baru ${count} tim valid ditemukan; bagan membutuhkan tepat 6 tim.${resultWarning}`, "warning");
      } else {
        setMessage(`${count} tim ditemukan; bagan membutuhkan tepat 6 tim.${resultWarning}`, "warning");
      }
    } catch (error) {
      setConnection("error", "SUMBER TIDAK TERJANGKAU");
      setMessage(`${error.message} Periksa koneksi, akses publik, dan GID tab roster.`, "error");
    } finally {
      syncing = false;
      refreshButton.disabled = false;
      refreshButton.innerHTML = '<span class="refresh-icon" aria-hidden="true">↻</span> SINKRONKAN';
      render();
    }
  }

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function emptyState() {
    const messages = {
      loading: ["MENGAMBIL DATA", "MENGHUBUNGKAN<br>KE ARENA", "Sedang membaca roster dari Google Sheets…"],
      "missing-gid": ["GID TAB DIBUTUHKAN", "PILIH TAB<br>ROSTER TERLEBIH DAHULU", "Tab spreadsheet yang tersedia saat ini berisi panduan, bukan roster. Masukkan GID tab roster saat daftar tim sudah tersedia."],
      "missing-header": ["TAB ROSTER BELUM SIAP", "TUNGGU DAFTAR<br>PARA PENANTANG", "Tab yang dipilih belum memuat header roster. Pilih tab roster atau tambahkan kolom Nama Tim."],
      "too-few": ["PESERTA BELUM CUKUP", "BUTUH TEPAT<br>6 PENANTANG", `Saat ini baru ${rosterState.teams.length} tim valid terdaftar. Tambahkan tim hingga roster berisi tepat 6 tim.`],
      "too-many": ["JUMLAH TIM BERLEBIH", "BUTUH TEPAT<br>6 PENANTANG", `Ditemukan ${rosterState.teams.length} tim. Sesuaikan roster hingga tepat 6 tim untuk membentuk bagan.`],
      empty: ["ROSTER BELUM TERSEDIA", "ARENA MENUNGGU<br>PARA PENANTANG", "Belum ada data tim pada tab roster. Bagan akan terbentuk otomatis setelah tepat 6 tim terdaftar."]
    };
    const copy = messages[rosterState.state] || messages.empty;
    const wrapper = node("div", "empty-state");
    const emblem = node("div", "empty-emblem", "?");
    emblem.setAttribute("aria-hidden", "true");
    const eyebrow = node("p", "eyebrow compact");
    eyebrow.append(node("i"), document.createTextNode(copy[0]));
    const heading = node("h3");
    const headingLines = copy[1].split("<br>");
    heading.append(document.createTextNode(headingLines[0]), document.createElement("br"));
    heading.append(node("em", "", headingLines[1]));
    const description = node("p", "", copy[2]);
    const note = node("div", "empty-note");
    note.append(node("i", "", "i"));
    const noteText = node("span");
    noteText.append(document.createTextNode("Roster harus berisi tepat 6 tim. Format kolom: "), node("b", "", "Nama Tim"), document.createTextNode(" + satu tim per baris."));
    note.append(noteText);
    wrapper.append(emblem, eyebrow, heading, description, note);
    return wrapper;
  }

  function renderMatch(match) {
    const card = node("article", "match-card");
    const topline = node("div", "match-topline");
    topline.append(node("span", "", `ID ${match.id.toUpperCase()}`));
    const labels = { upcoming: "TERJADWAL", live: "LIVE", completed: "SELESAI", bye: "BYE", tbd: "MENUNGGU" };
    topline.append(node("span", `match-status status-${match.status}`, labels[match.status] || "MENUNGGU"));
    card.append(topline);
    [match.team1, match.team2].forEach((team, index) => {
      const row = node("div", "match-team");
      if (!team) row.classList.add("is-empty");
      if (team && match.winner === team) row.classList.add("is-winner");
      row.append(node("span", "team-name", team || (match.status === "bye" ? "BYE" : "TBD")));
      const score = match.status === "bye" ? null : index === 0 ? match.score1 : match.score2;
      row.append(node("span", "team-score", score === null || score === undefined ? "" : String(score)));
      card.append(row);
    });
    return card;
  }

  function renderBracketPath(title, rounds, className) {
    const path = node("section", `bracket-path ${className}`);
    path.append(node("h3", "bracket-path-title", title));
    const board = node("div", "bracket-board");
    rounds.forEach((round) => {
      const column = node("section", "bracket-round");
      column.setAttribute("aria-label", round.name);
      column.append(node("h4", "round-title", round.name));
      const matches = node("div", "round-matches");
      round.matches.forEach((match) => matches.append(renderMatch(match)));
      column.append(matches);
      board.append(column);
    });
    path.append(board);
    return path;
  }

  function render() {
    const valid = rosterState.state === "ready";
    teamCount.innerHTML = valid ? `${rosterState.teams.length}<small> / 6</small>` : `—<small> / 6</small>`;
    teamCountDetail.textContent = valid ? "PESERTA DALAM BAGAN" : "MENUNGGU DATA ROSTER";
    bracketContent.replaceChildren();
    championContent.replaceChildren();
    if (!valid) {
      bracketContent.append(emptyState());
      return;
    }
    const bracket = buildBracket(rosterState.teams, resultRows);
    bracketContent.append(
      renderBracketPath("JALUR PEMENANG", bracket.winnersRounds, "winners-path"),
      renderBracketPath("JALUR PECUNDANG", bracket.losersRounds, "losers-path")
    );
    const finalSection = node("section", "grand-final-section");
    finalSection.append(node("h3", "bracket-path-title", "GRAND FINAL · TANPA RESET"));
    finalSection.append(renderMatch(bracket.grandFinal));
    bracketContent.append(finalSection);
    if (bracket.champion) {
      const banner = node("div", "champion-banner");
      banner.append(node("span", "champion-crown", "♛"), node("span", "champion-label", "JUARA TURNAMEN"), node("strong", "champion-name", bracket.champion));
      championContent.append(banner);
    }
  }

  render();
  sync();
  window.setInterval(sync, POLL_INTERVAL_MS);
}

if (typeof document !== "undefined") initApp();
if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseCsv, parseTeams, parseMatches, buildBracket };
}
