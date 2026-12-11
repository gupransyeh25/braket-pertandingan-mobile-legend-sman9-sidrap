"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCsv, parseTeams, parseMatches, buildBracket } = require("../app.js");

test("parses quoted CSV cells, commas, and escaped quotes", () => {
  assert.deepEqual(parseCsv('Nama Tim,Catatan\r\n"Alpha, Prime","Baris ""satu"""\r\n'), [
    ["Nama Tim", "Catatan"],
    ["Alpha, Prime", 'Baris "satu"']
  ]);
});

test("recognizes team headers, removes duplicates and excludes canceled entries", () => {
  const roster = parseTeams("Nama Tim,Status\nAlpha,Terdaftar\nBravo,Aktif\nCharlie,\nDelta,\nAlpha,Terdaftar\nEcho,Dibatalkan\n");
  assert.equal(roster.state, "ready");
  assert.deepEqual(roster.teams, ["Alpha", "Bravo", "Charlie", "Delta"]);
});

test("supports a results tab and reversed fixture order", () => {
  const parsed = parseMatches("Tim 1,Skor 1,Tim 2,Skor 2,Pemenang,Status\nDelta,1,Alpha,2,Alpha,Selesai\n");
  const bracket = buildBracket(["Alpha", "Bravo", "Charlie", "Delta"], parsed.matches);
  assert.equal(bracket.rounds[0].matches[0].winner, "Alpha");
  assert.equal(bracket.rounds[1].matches[0].team1, "Alpha");
});

test("announces a champion only after both semifinal winners resolve the final", () => {
  const parsed = parseMatches("Tim 1,Skor 1,Tim 2,Skor 2,Pemenang,Status\nDelta,1,Alpha,2,Alpha,Selesai\nCharlie,0,Bravo,2,Bravo,Selesai\nAlpha,2,Bravo,0,Alpha,Selesai\n");
  assert.equal(buildBracket(["Alpha", "Bravo", "Charlie", "Delta"], parsed.matches).champion, "Alpha");
  assert.equal(buildBracket(["Alpha", "Bravo", "Charlie", "Delta"], parsed.matches.slice(0, 2)).champion, "");
});

test("builds correct rounds and automatic byes for 4–7 teams", () => {
  const expectedByes = new Map([[4, 0], [5, 3], [6, 2], [7, 1]]);
  for (let count = 4; count <= 7; count += 1) {
    const teams = Array.from({ length: count }, (_, index) => `Team ${index + 1}`);
    const bracket = buildBracket(teams);
    assert.equal(bracket.rounds[0].matches.filter((match) => match.status === "bye").length, expectedByes.get(count));
    assert.equal(bracket.rounds[bracket.rounds.length - 1].matches.length, 1);
    assert.equal(bracket.champion, "");
  }
  const fiveTeamBracket = buildBracket(["A", "B", "C", "D", "E"]);
  assert.equal(fiveTeamBracket.rounds[0].matches[0].team1, "A");
  assert.equal(fiveTeamBracket.rounds[0].matches[0].status, "bye");
  assert.equal(fiveTeamBracket.rounds[0].matches[1].team1, "D");
  assert.equal(fiveTeamBracket.rounds[0].matches[1].team2, "E");
});

test("rejects roster sizes outside the supported range and headers that are missing", () => {
  assert.equal(parseTeams("Team\nA\nB\nC\n").state, "too-few");
  assert.equal(parseTeams("Team\nA\nB\nC\nD\nE\nF\nG\nH\n").state, "too-many");
  assert.equal(parseTeams("Panduan\nCara mendaftar\nIsi nama tim\n").state, "missing-header");
});
