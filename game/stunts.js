export function createStuntSystem({ onToast, onGrantCash, onEvent = () => {}, usedCodes = [] }) {
  let combo = 0;
  let comboTimer = 0;
  let wheelieTime = 0;
  let boostUntil = 0;

  const CODES = {
    APEX2X: 120,
    MOTO5K: 60
  };

  function registerNearMiss(amount = 150) {
    combo += 1;
    comboTimer = 3.2;
    const mult = getBoostMultiplier();
    const payout = Math.round((amount + combo * 35) * mult);
    onGrantCash(payout);
    onEvent("nearMiss", 1);
    onToast(`NEAR MISS x${combo} +$${payout}`, "#fde047");
  }

  function getBoostMultiplier() {
    return Date.now() < boostUntil ? 2 : 1;
  }

  function getRemainingBoost() {
    return Math.max(0, Math.ceil((boostUntil - Date.now()) / 1000));
  }

  function redeemCode(raw) {
    const code = String(raw || "").trim().toUpperCase();
    const sec = CODES[code];
    if (!sec) return { ok: false, msg: "Invalid code" };
    if (usedCodes.includes(code)) return { ok: false, msg: "Code already used" };
    usedCodes.push(code);
    boostUntil = Math.max(boostUntil, Date.now()) + sec * 1000;
    return { ok: true, msg: `2X Cash Boost active (+${sec}s)` };
  }

  function update(dt, { pitch, speed, paused }) {
    if (paused) {
      return { active: combo > 0, hudText: combo > 0 ? `COMBO x${combo}` : "" };
    }
    if (comboTimer > 0) {
      comboTimer = Math.max(0, comboTimer - dt);
      if (comboTimer === 0) combo = 0;
    }
    if (pitch > 0.26 && speed > 8) {
      wheelieTime += dt;
      onEvent("wheelie", dt);
      if (wheelieTime >= 1.5) {
        wheelieTime = 0;
        const pay = Math.round(90 * getBoostMultiplier());
        onGrantCash(pay);
        combo += 1;
        comboTimer = 2.8;
        onToast(`WHEELIE +$${pay}`, "#4ade80");
      }
    } else {
      wheelieTime = Math.max(0, wheelieTime - dt);
    }
    return {
      active: combo > 0,
      hudText: `COMBO x${combo} · ${getBoostMultiplier()}X`
    };
  }

  return { update, registerNearMiss, getBoostMultiplier, getRemainingBoost, redeemCode };
}
