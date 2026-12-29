window.DQ = window.DQ || {};

/**
 * Central configuration for Dynamo Quadrupole.
 * Adjust geometry, physics, pacing, and palette values here.
 */
DQ.CONFIG = Object.freeze({
  WORLD_WIDTH: 900,
  WORLD_HEIGHT: 700,
  CENTER_X: 450,
  CENTER_Y: 365,

  // Containment ring & core geometry
  RING_RADIUS: 245,
  POLE_RADIUS: 30,
  POLE_COUNT: 4, // Quadrupole: alternating N / S poles every 90 deg
  CORE_RADIUS: 42,
  SPAWN_RADIUS: 350,

  // Player quadrupole control
  ROTATE_SPEED: 2.9, // radians / sec with keyboard
  FLIP_COOLDOWN: 0.14,

  // Main player character (VOLT-4 magnetic containment rig)
  PLAYER_RADIUS: 18,
  PLAYER_ORBIT_RADIUS: 138,
  PLAYER_MIN_ORBIT: 98,     // inner limit near Dynamo Core
  PLAYER_MAX_ORBIT: 184,    // outer limit inside quadrupole poles
  PLAYER_RADIAL_SPEED: 165, // units / sec with W/S or Up/Down
  PLAYER_ACCEL: 19.0,       // angular acceleration (rad/s^2)
  PLAYER_DAMPING: 7.5,      // smooth stopping friction
  PLAYER_POINTER_STIFFNESS: 12.5,
  PLAYER_TRAIL_LENGTH: 14,

  // Magnetic orb physics
  ORB_RADIUS: 13,
  BASE_SPAWN_INTERVAL: 1.45,
  MIN_SPAWN_INTERVAL: 0.52,
  SPAWN_ACCEL_PER_SEC: 0.012,
  BASE_ORB_SPEED: 92,
  MAX_ORB_SPEED: 210,
  SPEED_RAMP_PER_SEC: 1.9,
  POLE_FORCE_RANGE: 175,
  POLE_FORCE_STRENGTH: 420,

  // Rules & scoring
  MAX_STABILITY: 100,
  CORE_MATCH_SCORE: 100,
  POLE_MATCH_SCORE: 50,
  QUAD_LOCK_SCORE: 250,
  MISMATCH_DAMAGE: 18,
  ESCAPE_DAMAGE: 10,
  STABILITY_HEAL: 4,
  MAX_COMBO: 12,

  // Flywheel-Coil Quadrupole central system
  FLYWHEEL: {
    MAX_RPM: 100,
    DECAY_PER_SEC: 4.6,        // gentle mechanical load drag
    COIL_MATCH_TORQUE: 16,     // RPM gained from matching coil capture
    CORE_SURGE_TORQUE: 22,     // RPM gained from core surge entry
    QUAD_LOCK_TORQUE: 18,      // RPM burst when all 4 coils charge simultaneously
    MISMATCH_BRAKE: 20,        // RPM lost on short-circuit fault
    MOVE_COUPLING: 2.2,        // slight RPM trickle when VOLT-4 moves actively
    COIL_DECAY_PER_SEC: 0.045, // slow charge bleed per coil
    COIL_MATCH_CHARGE: 0.52,   // charge added to struck coil
    QUAD_LOCK_THRESHOLD: 0.35, // min charge on all 4 coils to trigger Quad-Lock
    FLUX_PULSE_MIN_RPM: 55,    // RPM required for polarity flip to emit a Flux Pulse
    FLUX_PULSE_RADIUS: 295     // world radius of high-RPM Flip Flux Pulse
  },

  // Four-pole magnetic guiding for drifting icos/icons
  ICO_GUIDE: {
    CAPTURE_RANGE: 138,   // pole distance to pull an ico free from the winding tube
    FORCE_RANGE: 205,     // distance over which each of P1-P4 pushes/pulls guided icos
    ATTRACT_FORCE: 340,   // pull acceleration toward matching pole
    REPEL_FORCE: 290,     // push acceleration away from mismatched pole
    CORE_PULL: 95,        // gentle central gravity so guided icons can be curved into Core
    DAMPING: 1.85,        // smooth fluid drag in the turbine chamber
    MAX_SPEED: 290,
    POLE_SCORE: 75,
    CORE_SCORE: 200,
    GOLD_MULTIPLIER: 2
  },

  // Periodic turbine chamber wind gusts affecting lightweight tokens
  WIND: {
    INTERVAL_MIN: 7.5,
    INTERVAL_MAX: 12.0,
    WARN_DURATION: 0.9,
    GUST_DURATION: 3.4,
    FORCE_ORB: 145,
    FORCE_ICO: 125
  },

  // Visual palette (Hydroelectric Turbine & Dynamo Quadrupole)
  COLORS: {
    bg: "#071019",
    grid: "rgba(56, 189, 248, 0.045)",
    ring: "rgba(148, 179, 204, 0.34)",
    north: "#38bdf8",      // +1 polarity (Cyan / N)
    northGlow: "rgba(56, 189, 248, 0.48)",
    south: "#fb7185",      // -1 polarity (Coral / S)
    southGlow: "rgba(251, 113, 133, 0.48)",
    core: "#e2e8f0",
    gold: "#facc15",
    danger: "#f43f5e",
    ok: "#34d399",
    concrete: "#1d2a38",
    concreteLight: "#2c3d50",
    steel: "#33475b",
    steelDark: "#141f2b",
    copper: "#c27d3c",
    hazard: "#f59e0b",
    waterDeep: "#082738",
    waterMid: "#0e4f68",
    waterFoam: "#7dd3fc"
  },

  STORAGE_KEY: "dynamo_quadrupole_best_score",
  SETTINGS_KEY: "dynamo_quadrupole_settings"
});
