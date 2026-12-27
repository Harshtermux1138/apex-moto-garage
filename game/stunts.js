const CODES = {
  APEX2X: { cash: 1000, boostSec: 120, label: "2X CASH BOOST (2m) +$1,000" },
  MOTO5K: { cash: 5000, boostSec: 0, label: "WELCOME PACK +$5,000" },
  REDLINE: { cash: 2500, boostSec: 60, label: "REDLINE 2X BOOST +$2,500" }
};

export function createStuntSystem({ onToast, onGrantCash }) {
  const saved = JSON.parse(localStorage.getItem("apex_stunts") || "{}");
  let usedCodes = Array.isArray(saved.usedCodes) ? saved.usedCodes : [];
  let boostRemaining = Number(saved.boostRemaining) || 0;

  let comboPoints = 0;
  let multiplier = 1;
  let comboTimer = 0;
  let activeType = "";
  let saveAccum = 0;

  function persist() {
    localStorage.setItem("apex_stunts", JSON.stringify({
      usedCodes,
      boostRemaining: Math.max(0, Math.round(boostRemaining))
    }));
  }

  function addStunt(type, basePoints, dt) {
    activeType = type;
    comboTimer = 3.2;
    comboPoints += basePoints * dt * 10;
    multiplier = Math.min(5, 1 + Math.floor(comboPoints / 160));
  }

  function registerNearMiss(baseCash = 150) {
    comboTimer = Math.max(comboTimer, 3.0);
    multiplier = Math.min(5, multiplier + 1);
    comboPoints += 90;
    const payout = Math.round(baseCash * multiplier * (boostRemaining > 0 ? 2 : 1));
    onGrantCash?.(payout);
    onToast?.(`NEAR MISS ${multiplier}x +$${payout}`, "#fde047");
  }

  function redeemCode(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) return { ok: false, msg: "Enter a code" };
    if (usedCodes.includes(code)) return { ok: false, msg: "Code already claimed" };
    const reward = CODES[code];
    if (!reward) return { ok: false, msg: "Invalid code" };

    usedCodes.push(code);
    if (reward.boostSec > 0) boostRemaining += reward.boostSec;
    if (reward.cash > 0) onGrantCash?.(reward.cash);
    persist();
    onToast?.(reward.label, "#4ade80");
    return { ok: true, msg: reward.label };
  }

  function update(dt, { pitch, speed, paused }) {
    if (paused) return { active: false, hudText: "", boostActive: boostRemaining > 0 };

    if (boostRemaining > 0) {
      boostRemaining = Math.max(0, boostRemaining - dt);
      saveAccum += dt;
      if (saveAccum >= 5) { saveAccum = 0; persist(); }
    }

    if (Math.abs(pitch) > 0.24 && Math.abs(speed) > 3) {
      addStunt(pitch > 0 ? "WHEELIE" : "STOPPIE", pitch > 0 ? 18 : 22, dt);
    }

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        const payout = Math.round((comboPoints * 0.45) * (boostRemaining > 0 ? 2 : 1));
        if (payout >= 25) {
          onGrantCash?.(payout);
          onToast?.(`${activeType || "COMBO"} ${multiplier}x +$${payout}`, "#38bdf8");
        }
        comboPoints = 0;
        multiplier = 1;
        activeType = "";
        persist();
      }
    }

    const boostTag = boostRemaining > 0 ? ` · 2X ${Math.ceil(boostRemaining)}s` : "";
    if (comboTimer > 0 && comboPoints > 5) {
      return {
        active: true,
        hudText: `${activeType || "STUNT"} ${multiplier}x · ${Math.round(comboPoints)} PTS${boostTag}`,
        boostActive: boostRemaining > 0
      };
    }
    return { active: false, hudText: "", boostActive: boostRemaining > 0 };
  }

  function getBoostMultiplier() {
    return boostRemaining > 0 ? 2 : 1;
  }

  return { update, registerNearMiss, redeemCode, getBoostMultiplier, getRemainingBoost: () => Math.ceil(boostRemaining) };
}
