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
  const roster = parseTeams("Nama Tim,Status\nAlpha,Terdaftar\nBravo,Aktif\nCharlie,\nDelta,\nEcho,\nFoxtrot,\nAlpha,Terdaftar\nGhost,Dibatalkan\n");
  assert.equal(roster.state, "ready");
  assert.deepEqual(roster.teams, ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"]);
});

test("builds six-team winners and losers brackets with seeded byes", () => {
  const bracket = buildBracket(["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"]);
  assert.equal(bracket.state, "ready");
  assert.deepEqual(bracket.winnersRounds.map((round) => round.matches.length), [4, 2, 1]);
  assert.deepEqual(bracket.losersRounds.map((round) => round.matches.length), [1, 2, 1, 1]);
  assert.deepEqual(
    bracket.winnersRounds[0].matches.filter((match) => match.status === "bye").map((match) => match.team1),
    ["Alpha", "Bravo"]
  );
  assert.equal(bracket.winnersRounds[0].matches[1].team1, "Delta");
  assert.equal(bracket.winnersRounds[0].matches[1].team2, "Echo");
  assert.equal(bracket.winnersRounds[0].matches[2].team1, "Charlie");
  assert.equal(bracket.winnersRounds[0].matches[2].team2, "Foxtrot");
  assert.equal(bracket.grandFinal.status, "tbd");
});

test("advances results through both paths and awards the single Grand Final", () => {
  const parsed = parseMatches([
    "ID Match,Tim 1,Skor 1,Tim 2,Skor 2,Pemenang,Status",
    "w1-2,Delta,2,Echo,1,,Selesai",
    "w1-3,Charlie,0,Foxtrot,2,,Selesai",
    "w2-1,Alpha,1,Delta,2,,Selesai",
    "w2-2,Foxtrot,0,Bravo,2,,Selesai",
    "l1-1,Echo,2,Charlie,1,,Selesai",
    "l2-1,Echo,2,Foxtrot,0,,Selesai",
    "wf-1,Delta,1,Bravo,2,,Selesai",
    "l3-1,Echo,2,Alpha,1,,Selesai",
    "lf-1,Delta,2,Echo,1,,Selesai",
    "gf-1,Bravo,1,Delta,2,,Selesai"
  ].join("\n"));
  const bracket = buildBracket(["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"], parsed.matches);
  assert.equal(bracket.winnersRounds[1].matches[0].team1, "Alpha");
  assert.equal(bracket.winnersRounds[1].matches[0].team2, "Delta");
  assert.equal(bracket.losersRounds[0].matches[0].team1, "Echo");
  assert.equal(bracket.losersRounds[0].matches[0].team2, "Charlie");
  assert.equal(bracket.losersRounds[1].matches[0].team1, "Echo");
  assert.equal(bracket.losersRounds[1].matches[0].team2, "Foxtrot");
  assert.equal(bracket.losersRounds[1].matches[1].team1, "Alpha");
  assert.equal(bracket.winnersRounds[0].matches[1].winner, "Delta");
  assert.equal(bracket.winnersRounds[2].matches[0].winner, "Bravo");
  assert.equal(bracket.grandFinal.team1, "Bravo");
  assert.equal(bracket.grandFinal.team2, "Delta");
  assert.equal(bracket.champion, "Delta");
});

test("reads reversed fixtures and does not advance a live result", () => {
  const teams = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"];
  const completed = parseMatches("Tim 1,Skor 1,Tim 2,Skor 2,Pemenang,Status\nEcho,1,Delta,2,,Selesai\n");
  assert.equal(buildBracket(teams, completed.matches).winnersRounds[1].matches[0].team2, "Delta");
  const live = parseMatches("Tim 1,Skor 1,Tim 2,Skor 2,Pemenang,Status\nDelta,2,Echo,1,Delta,Berlangsung\n");
  assert.equal(buildBracket(teams, live.matches).winnersRounds[1].matches[0].team2, "");
});

test("requires exactly six teams and rejects missing headers", () => {
  assert.equal(parseTeams("Team\nA\nB\nC\nD\nE\n").state, "too-few");
  assert.equal(parseTeams("Team\nA\nB\nC\nD\nE\nF\nG\n").state, "too-many");
  assert.equal(buildBracket(["A", "B", "C", "D", "E"]).state, "invalid-team-count");
  assert.equal(parseTeams("Panduan\nCara mendaftar\nIsi nama tim\n").state, "missing-header");
});
