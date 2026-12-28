import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeSaveData } from "../game/save-sanitizer.mjs";

const defaults = { cash:1000,xp:0,eng:1,dmp:1,brk:1,ecu:1,exhaust:1,weight:1,bestKmh:0,bike:0,owned:[0],color:0x0ea5e9,paint:null,dna:"apex",steerMode:"buttons",muted:false,engineMode:"recorded",map:"winter",tyreCompound:"street",fuel:18,records:{},quests:{},usedCodes:[],giftDay:"",streak:0 };
const options = { bikeCount:5,tyreCompounds:["street","sport","rain","winter"],dnaProfiles:["apex","torque","stunt","enduro"],fuelCapacity:18 };

test("valid progression and owned bikes survive sanitization", () => {
  const s=sanitizeSaveData({cash:4500,xp:1250,bike:2,owned:[0,2],eng:4,tyreCompound:"rain",fuel:7.5,records:{highway:{time:12.4,medal:"gold"}},quests:{distance:{tier:3,progress:200}},usedCodes:["WELCOME"]},defaults,options);
  assert.equal(s.cash,4500); assert.equal(s.xp,1250); assert.equal(s.bike,2); assert.deepEqual(s.owned,[0,2]);
  assert.equal(s.eng,4); assert.equal(s.tyreCompound,"rain"); assert.equal(s.fuel,7.5);
  assert.deepEqual(s.records.highway,{time:12.4,medal:"gold"}); assert.deepEqual(s.quests.distance,{tier:3,progress:200});
  assert.deepEqual(s.usedCodes,["WELCOME"]);
});

test("malformed values are clamped or replaced safely", () => {
  const s=sanitizeSaveData({cash:"NaN",xp:-500,eng:99,bike:99,owned:"all bikes",fuel:99,tyreCompound:"bad",dna:"bad",map:"bad",steerMode:"teleport",engineMode:"bad",muted:"yes",records:"bad",quests:[],usedCodes:"bad",streak:Infinity},defaults,options);
  assert.equal(s.cash,1000); assert.equal(s.xp,0); assert.equal(s.eng,10); assert.equal(s.bike,4); assert.deepEqual(s.owned,[0,4]);
  assert.equal(s.fuel,18); assert.equal(s.tyreCompound,"street"); assert.equal(s.dna,"apex"); assert.equal(s.map,"winter");
  assert.equal(s.steerMode,"buttons"); assert.equal(s.engineMode,"recorded"); assert.equal(s.muted,false);
  assert.deepEqual(s.records,{}); assert.deepEqual(s.quests,{}); assert.deepEqual(s.usedCodes,[]); assert.equal(s.streak,0);
});

test("invalid race records are discarded without losing valid records", () => {
  const s=sanitizeSaveData({records:{valid:{time:22.1,medal:"SILVER"},negative:{time:-1,medal:"gold"},huge:{time:9000,medal:"gold"},invalid:{time:"NaN",medal:"bronze"},primitive:123}},defaults,options);
  assert.deepEqual(s.records,{valid:{time:22.1,medal:"silver"}});
});

test("invalid top-level save data never throws or mutates its input", () => {
  const raw=["not","a","save"], copy=[...raw], s=sanitizeSaveData(raw,defaults,options);
  assert.equal(s.cash,1000); assert.deepEqual(raw,copy);
});
