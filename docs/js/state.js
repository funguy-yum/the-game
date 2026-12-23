"use strict";

const entry = document.getElementById("entry");
const username = document.getElementById("username");
const game = document.getElementById("game");
const player = document.getElementById("player");
const position = document.getElementById("position");
const map = document.getElementById("map");
const ctx = map.getContext("2d");
let x, y, left, topRow;
let others = [];
let poll;
const message = document.getElementById("message");
const password = document.getElementById("password");
let accessToken;
let expiry;
const saveStatus = document.getElementById("saveStatus");
const logoutButton = document.getElementById("logout");
let revision, saved, timer, life;
