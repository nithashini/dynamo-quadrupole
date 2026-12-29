window.DQ = window.DQ || {};

/**
 * Points, Collected Tokens, Achievements, and Level Completion Score Breakdown.
 */
DQ.Progression = (function createProgressionModule() {
  const ACHIEVEMENTS_KEY = "dynamo_quadrupole_achievements";

  const ACHIEVEMENTS = Object.freeze([
    { id: "first_catch", title: "First Spark", desc: "Collect 5 energy tokens" },
    { id: "quad_lock", title: "Quad-Lock Master", desc: "Trigger a 4-coil Quad-Lock" },
    { id: "overdrive", title: "Overdrive Surge", desc: "Reach 90% Flywheel RPM" },
    { id: "core_guide", title: "Core Navigator", desc: "Guide a 3D icon into the Core" },
    { id: "sector_01", title: "Sector 01 Clear", desc: "Complete Guided Level 1" }
  ]);

  function loadUnlocked() {
    try {
      const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveUnlocked(list) {
    try {
      localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage errors.
    }
  }

  function create() {
    return {
      tokens: { orbs: 0, icos: 0, gold: 0, total: 0 },
      unlocked: loadUnlocked(),
      toastQueue: [],
      levelBonus: { stabilityBonus: 0, tokenBonus: 0, total: 0 }
    };
  }

  function unlock(prog, id) {
    if (!prog || prog.unlocked.includes(id)) return false;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return false;
    prog.unlocked.push(id);
    saveUnlocked(prog.unlocked);
    prog.toastQueue.push(def);
    return true;
  }

  function recordToken(prog, kind) {
    if (!prog) return;
    prog.tokens.total += 1;
    if (kind === "orb") prog.tokens.orbs += 1;
    else if (kind === "gold") prog.tokens.gold += 1;
    else prog.tokens.icos += 1;

    if (prog.tokens.total >= 5) {
      unlock(prog, "first_catch");
    }
  }

  function computeLevelCompletion(state) {
    const prog = state.progression;
    if (!prog) return { stabilityBonus: 0, tokenBonus: 0, total: 0 };
    const stabilityBonus = Math.round(state.stability * 5);
    const tokenBonus = prog.tokens.total * 25;
    const total = stabilityBonus + tokenBonus;
    prog.levelBonus = { stabilityBonus, tokenBonus, total };
    state.score += total;
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      DQ.saveBestScore(state.bestScore);
    }
    unlock(prog, "sector_01");
    return prog.levelBonus;
  }

  return {
    ACHIEVEMENTS,
    create,
    unlock,
    recordToken,
    computeLevelCompletion
  };
})();
