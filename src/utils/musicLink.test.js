// node src/utils/musicLink.test.js
import assert from "node:assert/strict";
import { isMusicLink, videoIdOfLink } from "./musicLink.js";

const V = "aaaaaaaaaaa";
assert.equal(isMusicLink(`https://music.youtube.com/watch?v=${V}&si=x`), true);
assert.equal(isMusicLink(`  https://music.youtube.com/playlist?list=OLAK5uy_x  `), true);
assert.equal(isMusicLink(`https://www.youtube.com/watch?v=${V}`), false);
assert.equal(isMusicLink(`https://youtu.be/${V}`), false);
assert.equal(isMusicLink("music.youtube.com/watch"), false);
assert.equal(isMusicLink(""), false);
assert.equal(videoIdOfLink(`https://music.youtube.com/watch?v=${V}&list=RDCLAK5uy_x`), V);
assert.equal(videoIdOfLink(`https://youtu.be/${V}?t=3`), V);
assert.equal(videoIdOfLink(`https://www.youtube.com/shorts/${V}`), V);
assert.equal(videoIdOfLink("https://www.youtube.com/playlist?list=PLx"), "");
assert.equal(videoIdOfLink("nope"), "");
console.log("music link ok");
