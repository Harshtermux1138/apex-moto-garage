import test from "node:test";
import assert from "node:assert/strict";
import {getSkyPaletteByHour,getSunPosition,shouldUseHeadlights} from "../game/day-night.mjs";
test("day and night palettes follow local clock boundaries",()=>{assert.equal(getSkyPaletteByHour(12).isNight,false);assert.equal(getSkyPaletteByHour(7).isNight,false);assert.equal(getSkyPaletteByHour(18).isNight,true);assert.equal(getSkyPaletteByHour(23).isNight,true);assert.equal(getSkyPaletteByHour(30).isNight,false);});
test("sun height is highest at noon and near horizon at sunrise and sunset",()=>{const n=getSunPosition(12),a=getSunPosition(6),b=getSunPosition(18);assert.ok(n.y>a.y);assert.ok(n.y>b.y);assert.ok(Math.abs(a.y-b.y)<1e-9);});
test("headlights respond to manual switch, night and rain",()=>{assert.equal(shouldUseHeadlights({manual:true,map:"winter",isNight:false}),false);assert.equal(shouldUseHeadlights({manual:true,map:"winter",isNight:true}),true);assert.equal(shouldUseHeadlights({manual:true,map:"winter",isRaining:true}),true);assert.equal(shouldUseHeadlights({manual:true,map:"city"}),true);assert.equal(shouldUseHeadlights({manual:false,map:"city",isNight:true}),false);});
