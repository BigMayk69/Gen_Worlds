/**
 * AAA-Inspired Interactive 3D World Renderer
 * Built on Three.js PBR, Preetham Atmospheric Sky, Custom GLSL Water Shader,
 * FBM Vertex-Colored Terrain, and UnrealBloom Post-Processing.
 */

const SKY_PRESETS = {
  clear_day: {
    elevation: 36,
    azimuth: 155,
    turbidity: 2.8,
    rayleigh: 1.4,
    mieCoeff: 0.004,
    mieDirG: 0.82,
    fogColor: 0xbadcf2,
    fogDensity: 0.0038,
    sunColor: 0xfff4dc,
    sunInt: 2.3,
    hemiSky: 0x9bd4ff,
    hemiGround: 0x455933,
    hemiInt: 0.9,
    night: false,
    bloomStrength: 0.25,
  },
  golden_sunset: {
    elevation: 3.2,
    azimuth: 180,
    turbidity: 9.5,
    rayleigh: 3.4,
    mieCoeff: 0.012,
    mieDirG: 0.9,
    fogColor: 0xe89564,
    fogDensity: 0.0048,
    sunColor: 0xff9a44,
    sunInt: 2.6,
    hemiSky: 0xffaa6b,
    hemiGround: 0x3b2a22,
    hemiInt: 0.72,
    night: false,
    bloomStrength: 0.48,
  },
  neon_night: {
    elevation: -4,
    azimuth: 180,
    turbidity: 4.0,
    rayleigh: 0.3,
    mieCoeff: 0.005,
    mieDirG: 0.8,
    fogColor: 0x0b0e24,
    fogDensity: 0.0075,
    sunColor: 0x7a9cff,
    sunInt: 0.7,
    hemiSky: 0x222c5c,
    hemiGround: 0x0b0c14,
    hemiInt: 0.45,
    night: true,
    bloomStrength: 0.72,
  },
  twilight_aurora: {
    elevation: 1.2,
    azimuth: 165,
    turbidity: 5.5,
    rayleigh: 2.2,
    mieCoeff: 0.008,
    mieDirG: 0.85,
    fogColor: 0x1a3047,
    fogDensity: 0.0062,
    sunColor: 0x7ef7d4,
    sunInt: 1.05,
    hemiSky: 0x396e87,
    hemiGround: 0x162922,
    hemiInt: 0.62,
    night: true,
    bloomStrength: 0.58,
  },
  crisp_winter: {
    elevation: 26,
    azimuth: 145,
    turbidity: 1.8,
    rayleigh: 0.9,
    mieCoeff: 0.003,
    mieDirG: 0.78,
    fogColor: 0xcbe0f2,
    fogDensity: 0.0046,
    sunColor: 0xf4faff,
    sunInt: 2.0,
    hemiSky: 0xd6ecff,
    hemiGround: 0x6f8496,
    hemiInt: 1.05,
    night: false,
    bloomStrength: 0.22,
  },
  ember_dusk: {
    elevation: 4.5,
    azimuth: 175,
    turbidity: 12.0,
    rayleigh: 3.9,
    mieCoeff: 0.018,
    mieDirG: 0.88,
    fogColor: 0x3d1914,
    fogDensity: 0.0072,
    sunColor: 0xff5a26,
    sunInt: 1.8,
    hemiSky: 0x7a2b1a,
    hemiGround: 0x1c1210,
    hemiInt: 0.55,
    night: true,
    bloomStrength: 0.65,
  },
  celestial_dawn: {
    elevation: 16,
    azimuth: 165,
    turbidity: 4.2,
    rayleigh: 1.8,
    mieCoeff: 0.006,
    mieDirG: 0.84,
    fogColor: 0xd6ecff,
    fogDensity: 0.0034,
    sunColor: 0xffe9b5,
    sunInt: 2.1,
    hemiSky: 0xc7e7ff,
    hemiGround: 0x4f7854,
    hemiInt: 0.95,
    night: false,
    bloomStrength: 0.35,
  },
};

const WATER_COLORS = {
  river: { deep: 0x0d4f73, shallow: 0x2ea5c9, foam: 0xe6f9ff, isLava: false },
  canal: { deep: 0x0a2538, shallow: 0x165e7a, foam: 0x7ef2ff, isLava: false },
  lake: { deep: 0x0d5078, shallow: 0x2692bf, foam: 0xdcf6ff, isLava: false },
  oasis_pond: { deep: 0x096662, shallow: 0x27c9b6, foam: 0xe2fffb, isLava: false },
  ocean_bay: { deep: 0x083b66, shallow: 0x1ea3bd, foam: 0xf5fbff, isLava: false },
  lava_river: { deep: 0x8c1100, shallow: 0xff6a00, foam: 0xffe066, isLava: true },
  frozen_river: { deep: 0x6ba7cf, shallow: 0xccebff, foam: 0xffffff, isLava: false },
  pond: { deep: 0x115880, shallow: 0x34a8d1, foam: 0xe8f9ff, isLava: false },
};

// Deterministic multi-octave FBM noise for terrain & mountain displacement
function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 4) {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

// Procedural multi-harmonic organic boundary & coastline functions
// Eliminates artificial square plane borders and creates natural curved islands & valley basins
function organicCoastRadius(theta, seed = 1.4) {
  return 74.0
    + Math.sin(theta * 3.0 + seed) * 14.5
    + Math.cos(theta * 5.0 - seed * 0.8) * 8.2
    + Math.sin(theta * 7.0 + 1.2) * 5.0
    + Math.cos(theta * 11.0) * 2.4;
}

function organicBasinRadius(theta, seed = 0.8) {
  return 66.0
    + Math.sin(theta * 3.0 + seed) * 9.5
    + Math.cos(theta * 5.0 - seed * 0.6) * 6.2
    + Math.sin(theta * 7.0 + 1.1) * 3.8;
}

export class WorldRenderer {
  constructor(containerEl, fallbackCanvasEl, onModeBadge) {
    this.container = containerEl;
    this.fallbackCanvas = fallbackCanvasEl;
    this.onModeBadge = onModeBadge;

    this.THREE = null;
    this.SkyClass = null;
    this.composer = null;
    this.bloomPass = null;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.worldGroup = null;

    this.animatedItems = [];
    this.waterUniforms = null;
    this.particles = null;
    this.clouds = null;
    this.currentSceneData = null;
    this.autoSpin = false;
    this.keys = new Set();
    this.useFallback = false;
    this.fallbackState = { angle: 0.65, dragging: false, lastX: 0 };
  }

  async init() {
    try {
      if (window.THREE && window.THREE.OrbitControls) {
        this.THREE = window.THREE;
        const OrbitControls = window.THREE.OrbitControls;
        this._initThree(this.THREE, OrbitControls, null);
        this.onModeBadge?.("WebGL 3D (Three.js PBR Engine)");
      } else {
        const THREE = await import("three");
        const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
        this.THREE = THREE;

        let postFX = null;
        let SkyClass = null;
        try {
          const [{ Sky }, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
            import("three/addons/objects/Sky.js"),
            import("three/addons/postprocessing/EffectComposer.js"),
            import("three/addons/postprocessing/RenderPass.js"),
            import("three/addons/postprocessing/UnrealBloomPass.js"),
            import("three/addons/postprocessing/OutputPass.js"),
          ]);
          SkyClass = Sky;
          postFX = { EffectComposer, RenderPass, UnrealBloomPass, OutputPass };
        } catch (fxErr) {
          console.warn("Optional Three.js addons unavailable, continuing with core PBR:", fxErr);
        }

        this.SkyClass = SkyClass;
        this._initThree(THREE, OrbitControls, postFX);
        this.onModeBadge?.(postFX ? "WebGL PBR + Bloom + Sky Shader" : "WebGL 3D (Three.js PBR)");
      }
    } catch (err) {
      console.warn("Three.js unavailable, switching to Canvas 2.5D fallback:", err);
      this.useFallback = true;
      this.fallbackCanvas.classList.remove("hidden");
      this._initFallbackCanvas();
      this.onModeBadge?.("Canvas 2.5D Fallback (Offline)");
    }

    window.addEventListener("keydown", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("resize", () => this.resize());
  }

  _initThree(THREE, OrbitControls, postFX) {
    const w = this.container.clientWidth || 900;
    const h = this.container.clientHeight || 600;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.5, 650);
    this.camera.position.set(0, 14, 42);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    if (postFX) {
      this.composer = new postFX.EffectComposer(this.renderer);
      this.composer.addPass(new postFX.RenderPass(this.scene, this.camera));
      this.bloomPass = new postFX.UnrealBloomPass(new THREE.Vector2(w, h), 0.38, 0.55, 0.84);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new postFX.OutputPass());
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.maxPolarAngle = Math.PI * 0.488;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 145;

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    const clock = new THREE.Clock();
    const animate = () => {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.06);
      const elapsed = clock.getElapsedTime();

      this._handleKeyboardMove(dt);
      if (this.controls) {
        this.controls.autoRotate = this.autoSpin;
        this.controls.autoRotateSpeed = 0.7;
        this.controls.update();
      }

      if (this.waterUniforms) {
        this.waterUniforms.uTime.value = elapsed;
      }

      for (const item of this.animatedItems) {
        if (item.kind === "spin") item.mesh.rotation.z += dt * 1.15;
        if (item.kind === "beacon") item.mesh.rotation.y += dt * 1.35;
        if (item.kind === "bob") {
          item.mesh.position.y = item.baseY + Math.sin(elapsed * 1.8 + item.phase) * 0.22;
          item.mesh.rotation.z = Math.sin(elapsed * 1.4 + item.phase) * 0.04;
        }
        if (item.kind === "sway") {
          item.mesh.rotation.z = Math.sin(elapsed * 1.5 + item.phase) * 0.032;
          item.mesh.rotation.x = Math.cos(elapsed * 1.2 + item.phase) * 0.02;
        }
        if (item.kind === "flicker") {
          const f = 1.0 + Math.sin(elapsed * 14 + item.phase) * 0.16 + Math.cos(elapsed * 23) * 0.08;
          item.mesh.scale.set(f, f * 1.08, f);
          if (item.light) item.light.intensity = item.baseInt * (0.85 + Math.sin(elapsed * 15) * 0.2);
        }
        if (item.kind === "pulse") {
          const s = 1 + Math.sin(elapsed * 2.4 + item.phase) * 0.08;
          item.mesh.scale.set(s, s, s);
        }

        // --- UPGRADED REALISTIC CHARACTER PHYSICS & WAYPOINT STEERING ---
        if (item.kind === "character_nav") {
          const target = item.waypoints[item.currentWp] || { x: item.x, z: item.z };
          const dx = target.x - item.x;
          const dz = target.z - item.z;
          const dist = Math.hypot(dx, dz);

          if (item.state === "WALK") {
            if (dist < 1.35) {
              // Arrived at waypoint -> pause to rest, breathe, glance or sniff
              item.state = item.entityType === "dog" ? "SNIFF" : "IDLE";
              item.stateTimer = item.entityType === "dog" ? (2.2 + Math.random() * 2.5) : (2.5 + Math.random() * 3.2);
              item.currentWp = (item.currentWp + 1) % item.waypoints.length;
            } else {
              // Smooth angular steering towards target waypoint
              const targetHeading = Math.atan2(dx, dz);
              let diff = (targetHeading - item.heading) % (Math.PI * 2);
              if (diff > Math.PI) diff -= Math.PI * 2;
              if (diff < -Math.PI) diff += Math.PI * 2;
              item.heading += Math.sign(diff) * Math.min(Math.abs(diff), item.turnSpeed * dt);

              // Decelerate slightly during sharp turns
              const speedFactor = Math.max(0.35, Math.cos(diff));
              const currentSpeed = item.walkSpeed * speedFactor;
              item.x += Math.sin(item.heading) * currentSpeed * dt;
              item.z += Math.cos(item.heading) * currentSpeed * dt;

              // Stride accumulator synchronized with speed (zero foot sliding)
              item.walkCycle += dt * (item.entityType === "dog" ? 11.5 : item.entityType === "knight" ? 6.2 : 7.2) * (currentSpeed / item.walkSpeed);
            }
          } else {
            // IDLE or SNIFF state
            item.stateTimer -= dt;
            if (item.stateTimer <= 0) {
              item.state = "WALK";
            }
          }

          // Ground clamping & slope pitch adaptation
          const groundY = this._terrainHeight(item.x, item.z, this.currentSceneData);
          const fwdX = Math.sin(item.heading) * 0.55;
          const fwdZ = Math.cos(item.heading) * 0.55;
          const hFront = this._terrainHeight(item.x + fwdX, item.z + fwdZ, this.currentSceneData);
          const hBack = this._terrainHeight(item.x - fwdX, item.z - fwdZ, this.currentSceneData);
          const slopePitch = Math.max(-0.32, Math.min(0.32, (hBack - hFront) * 0.65));

          item.mesh.position.set(item.x, groundY, item.z);
          item.mesh.rotation.y = item.heading;
          item.mesh.rotation.x = slopePitch;

          // Limb and posture kinematics
          if (item.entityType === "villager" || item.entityType === "knight") {
            const limbs = item.limbs;
            if (item.state === "WALK") {
              const legAngle = Math.sin(item.walkCycle) * (item.entityType === "knight" ? 0.48 : 0.56);
              limbs.legL.rotation.x = legAngle;
              limbs.legR.rotation.x = -legAngle;
              limbs.armL.rotation.x = -legAngle * 0.85;
              limbs.armR.rotation.x = legAngle * 0.85;
              limbs.body.position.y = limbs.baseBodyY + Math.abs(Math.sin(item.walkCycle * 2)) * 0.07;
              limbs.body.rotation.y = 0;
            } else {
              // Idle posture: legs return to upright, gentle breathing & head glance
              limbs.legL.rotation.x *= 0.85;
              limbs.legR.rotation.x *= 0.85;
              limbs.armL.rotation.x *= 0.85;
              limbs.armR.rotation.x *= 0.85;
              limbs.body.position.y = limbs.baseBodyY + Math.sin(elapsed * 2.2 + item.phase) * 0.02;
              limbs.body.rotation.y = Math.sin(elapsed * 0.85 + item.phase) * 0.24;
            }
          } else if (item.entityType === "dog") {
            const legs = item.legs;
            if (item.state === "WALK") {
              const trot = Math.sin(item.walkCycle) * 0.65;
              legs.fl.rotation.x = trot;
              legs.br.rotation.x = trot;
              legs.fr.rotation.x = -trot;
              legs.bl.rotation.x = -trot;
              if (item.head) {
                item.head.position.y = item.baseHeadY;
                item.head.rotation.x = 0;
              }
              if (item.tail) item.tail.rotation.y = Math.sin(elapsed * 16.0) * 0.42;
            } else {
              // Sniffing idle state
              legs.fl.rotation.x *= 0.8;
              legs.fr.rotation.x *= 0.8;
              legs.bl.rotation.x *= 0.8;
              legs.br.rotation.x *= 0.8;
              if (item.head) {
                item.head.position.y = item.baseHeadY - 0.2;
                item.head.rotation.x = 0.42;
              }
              if (item.tail) item.tail.rotation.y = Math.sin(elapsed * 24.0) * 0.55;
            }
          }
        }

        // Backward-compatible fallback for simple 1D walks
        if (item.kind === "character_walk") {
          const cycle = (elapsed * item.speed + item.phase) % (Math.PI * 2);
          const tPos = Math.sin(cycle);
          const forward = Math.cos(cycle);
          item.mesh.position.x = item.originX + item.dirX * tPos * item.range;
          item.mesh.position.z = item.originZ + item.dirZ * tPos * item.range;
          item.mesh.rotation.y = item.baseRotY + (forward >= 0 ? 0 : Math.PI);
          item.mesh.position.y = this._terrainHeight(item.mesh.position.x, item.mesh.position.z, this.currentSceneData);
          const walkFreq = elapsed * item.walkFreq + item.phase;
          if (item.limbs) {
            item.limbs.legL.rotation.x = Math.sin(walkFreq) * 0.58;
            item.limbs.legR.rotation.x = -Math.sin(walkFreq) * 0.58;
            item.limbs.armL.rotation.x = -Math.sin(walkFreq) * 0.48;
            item.limbs.armR.rotation.x = Math.sin(walkFreq) * 0.48;
            item.limbs.body.position.y = item.limbs.baseBodyY + Math.abs(Math.sin(walkFreq * 2)) * 0.08;
          }
        }

        if (item.kind === "quadruped_run") {
          const cycle = (elapsed * item.speed + item.phase) % (Math.PI * 2);
          const tPos = Math.sin(cycle);
          const forward = Math.cos(cycle);
          item.mesh.position.x = item.originX + item.dirX * tPos * item.range;
          item.mesh.position.z = item.originZ + item.dirZ * tPos * item.range;
          item.mesh.rotation.y = item.baseRotY + (forward >= 0 ? 0 : Math.PI);
          item.mesh.position.y = this._terrainHeight(item.mesh.position.x, item.mesh.position.z, this.currentSceneData);
          const trot = elapsed * item.trotFreq + item.phase;
          if (item.legs) {
            item.legs.fl.rotation.x = Math.sin(trot) * 0.6;
            item.legs.fr.rotation.x = -Math.sin(trot) * 0.6;
            item.legs.bl.rotation.x = -Math.sin(trot) * 0.6;
            item.legs.br.rotation.x = Math.sin(trot) * 0.6;
          }
          if (item.tail) item.tail.rotation.y = Math.sin(elapsed * 15) * 0.45;
        }

        // --- UPGRADED SEAGULL AERODYNAMICS (FLAP & GLIDE + ROLL BANKING) ---
        if (item.kind === "bird_fly") {
          item.flightAngle = (item.flightAngle || 0) + dt * item.speed * 0.38;
          item.mesh.position.x = item.centerX + Math.cos(item.flightAngle) * item.radius;
          item.mesh.position.z = item.centerZ + Math.sin(item.flightAngle) * (item.radius * 0.88);

          // Tangent yaw heading
          const vx = -Math.sin(item.flightAngle);
          const vz = Math.cos(item.flightAngle) * 0.88;
          item.mesh.rotation.y = Math.atan2(vx, vz);
          item.mesh.rotation.z = -0.26; // bank inward into the turn

          item.phaseTimer = (item.phaseTimer || 0) + dt;
          const cycleInPhase = item.phaseTimer % 6.8;
          const isFlapping = cycleInPhase < 2.4;

          if (isFlapping) {
            // Active flap phase with lift climb
            const flap = Math.sin(cycleInPhase * 13.5) * 0.48;
            if (item.wings) {
              item.wings.left.rotation.z = flap;
              item.wings.right.rotation.z = -flap;
            }
            item.mesh.position.y = item.baseY + Math.sin(cycleInPhase * 1.3) * 1.6;
            item.mesh.rotation.x = 0.08;
          } else {
            // Thermal soaring glide phase (wings flat, steady altitude)
            if (item.wings) {
              item.wings.left.rotation.z = 0.03;
              item.wings.right.rotation.z = -0.03;
            }
            const glideProgress = (cycleInPhase - 2.4) / 4.4;
            item.mesh.position.y = item.baseY + 1.6 - glideProgress * 1.2;
            item.mesh.rotation.x = -0.04;
          }
        }

        // --- UPGRADED DOLPHIN BALLISTIC LEAP & HYDRODYNAMICS ---
        if (item.kind === "dolphin_swim") {
          const orbitRate = item.speed * 0.42;
          item.orbitAngle = (item.orbitAngle || 0) + dt * orbitRate;
          item.mesh.position.x = item.centerX + Math.cos(item.orbitAngle) * item.radiusX;
          item.mesh.position.z = item.centerZ + Math.sin(item.orbitAngle) * item.radiusZ;

          const vx = -Math.sin(item.orbitAngle) * item.radiusX;
          const vz = Math.cos(item.orbitAngle) * item.radiusZ;
          item.mesh.rotation.y = Math.atan2(vx, vz);

          item.cycleTimer = (item.cycleTimer || 0) + dt;
          if (item.cycleTimer > 7.0) {
            item.cycleTimer = 0;
            item.isLeaping = true;
            item.leapT = 0;
          }

          if (item.isLeaping) {
            item.leapT += dt;
            const leapDur = 1.45;
            const normT = item.leapT / leapDur;
            if (normT >= 1.0) {
              item.isLeaping = false;
              item.mesh.position.y = -0.3;
              item.mesh.rotation.x = 0;
            } else {
              // True parabolic jump trajectory (apex at 2.6m)
              const leapH = Math.sin(normT * Math.PI) * 2.7 - 0.3;
              item.mesh.position.y = leapH;
              // Pitch follows trajectory tangent: upward at launch, downward at dive entry
              item.mesh.rotation.x = -Math.cos(normT * Math.PI) * 0.72;
            }
          } else {
            // Underwater cruising with vertical fluke undulation
            item.mesh.position.y = -0.32 + Math.sin(item.cycleTimer * 3.4) * 0.12;
            item.mesh.rotation.x = Math.cos(item.cycleTimer * 3.4) * 0.08;
            if (item.tail) item.tail.rotation.x = Math.sin(item.cycleTimer * 7.5) * 0.32;
          }
        }

        // --- UPGRADED SAILBOAT OCEAN WAVE BUOYANCY ---
        if (item.kind === "sailboat_buoyancy") {
          const bx = item.mesh.position.x;
          const bz = item.mesh.position.z;
          const w1 = Math.sin(bx * 0.25 + elapsed * 1.9) * 0.11;
          const w2 = Math.cos(bz * 0.35 - elapsed * 1.5) * 0.09;
          item.mesh.position.y = item.baseY + w1 + w2;
          const slopeZ = -Math.sin(bz * 0.35 - elapsed * 1.5) * 0.35 * 0.09;
          const slopeX = Math.cos(bx * 0.25 + elapsed * 1.9) * 0.25 * 0.11;
          item.mesh.rotation.x = slopeZ * 0.85;
          item.mesh.rotation.z = -slopeX * 0.85;
        }

        // --- UPGRADED AIRSHIP BUOYANCY DRIFT & WIND INERTIA ---
        if (item.kind === "airship_patrol") {
          const a = elapsed * item.speed + item.phase;
          item.mesh.position.x = Math.cos(a) * 46;
          item.mesh.position.z = Math.sin(a) * 38;
          item.mesh.position.y = item.baseY + Math.sin(a * 2.2) * 1.4;
          item.mesh.rotation.y = -a + Math.PI / 2;
          item.mesh.rotation.z = Math.cos(elapsed * 0.5 + item.phase) * 0.035;
          if (item.props) {
            item.props.forEach((p) => (p.rotation.z += dt * 18));
          }
        }
      }

      if (this.clouds) {
        this.clouds.position.x = Math.sin(elapsed * 0.02) * 18;
      }
      if (this.particles) {
        this.particles.rotation.y += dt * 0.025;
      }

      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    };
    animate();
  }

  _handleKeyboardMove(dt) {
    if (!this.camera || !this.controls || this.useFallback) return;
    const speed = 28 * dt;
    const forward = new this.THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() > 0) forward.normalize();
    const right = new this.THREE.Vector3().crossVectors(forward, this.camera.up).normalize();

    const move = new this.THREE.Vector3();
    if (this.keys.has("w") || this.keys.has("arrowup")) move.add(forward);
    if (this.keys.has("s") || this.keys.has("arrowdown")) move.sub(forward);
    if (this.keys.has("d") || this.keys.has("arrowright")) move.add(right);
    if (this.keys.has("a") || this.keys.has("arrowleft")) move.sub(right);

    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(speed);
      this.camera.position.add(move);
      this.controls.target.add(move);
    }
  }

  resize() {
    if (this.useFallback) {
      this._drawFallback();
      return;
    }
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || 900;
    const h = this.container.clientHeight || 600;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(w, h);
  }

  resetCamera() {
    this.setCameraView("default");
  }

  setCameraView(mode = "default") {
    if (this.useFallback) {
      this.fallbackState.angle = 0.65;
      this._drawFallback();
      return;
    }
    const isOcean = this.currentSceneData?.water?.kind === "ocean_bay";

    if (mode === "shore") {
      this.camera.position.set(-4, 5.5, 32);
      this.controls.target.set(0, 3.0, -18);
    } else if (mode === "aerial") {
      this.camera.position.set(0, 58, 62);
      this.controls.target.set(0, 2.0, 0);
    } else {
      if (isOcean) {
        this.camera.position.set(0, 12.5, 42);
        this.controls.target.set(0, 3.2, -12);
      } else {
        const spawn = this.currentSceneData?.player_spawn || { x: 0, y: 15, z: 42, look_at: [0, 3, 0] };
        this.camera.position.set(spawn.x || 0, Math.max(13, (spawn.y || 4) + 10), (spawn.z || 34) + 10);
        const la = spawn.look_at || [0, 3, 0];
        this.controls.target.set(la[0], la[1], la[2]);
      }
    }
    this.controls.update();
  }

  takeScreenshot() {
    if (this.useFallback) {
      return this.fallbackCanvas.toDataURL("image/png");
    }
    if (this.renderer && this.scene && this.camera) {
      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      return this.renderer.domElement.toDataURL("image/png");
    }
    return null;
  }

  toggleAutoSpin() {
    this.autoSpin = !this.autoSpin;
    return this.autoSpin;
  }

  _createWaypoints(spawnX, spawnZ, radius, count, sceneData) {
    const isOcean = sceneData?.water?.kind === "ocean_bay";
    const waypoints = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const r = radius * (0.65 + Math.random() * 0.55);
      let wx = spawnX + Math.cos(angle) * r;
      let wz = spawnZ + Math.sin(angle) * r;

      if (isOcean) {
        // Keep character on dry land (island), prevent walking deep into sea
        const dx = wx;
        const dz = wz - 18.0;
        const dist = Math.hypot(dx, dz);
        const theta = Math.atan2(dz, dx);
        const rCoast = organicCoastRadius(theta, 1.4);
        if (dist > rCoast - 6.0) {
          const clampedR = rCoast - 8.0;
          wx = Math.cos(theta) * clampedR;
          wz = 18.0 + Math.sin(theta) * clampedR;
        }
      }
      waypoints.push({ x: wx, z: wz });
    }
    return waypoints;
  }

  _terrainHeight(x, z, sceneData) {
    if (!sceneData) return 0;
    const waterOn = sceneData.water?.enabled && sceneData.water.kind !== "none";
    const wKind = sceneData.water?.kind || "none";
    const zc = sceneData.water?.z_center || 0;
    const hw = (sceneData.water?.width || 10.5) / 2;
    const isOcean = wKind === "ocean_bay" && waterOn;

    if (isOcean) {
      // 1. NON-SQUARE ORGANIC ISLAND & COASTLINE GEOMETRY
      // Island landmass center is positioned at (0, 18)
      const dx = x;
      const dz = z - 18.0;
      const r = Math.hypot(dx, dz);
      const theta = Math.atan2(dz, dx);
      const rCoast = organicCoastRadius(theta, 1.4);

      if (r < rCoast) {
        // We are on dry land (the island)
        const dunes = fbm(x * 0.035, z * 0.035, 3) * 1.35;
        const margin = 16.0;
        let beachT = 1.0;
        if (r > rCoast - margin) {
          beachT = Math.max(0.0, (rCoast - r) / margin);
        }
        const baseH = 0.2 + beachT * 2.8 + dunes * (0.3 + 0.7 * beachT);
        return Math.max(0.05, baseH);
      } else {
        // Outside the organic coastline: shelving seabed deep underwater
        const shelfDist = r - rCoast;
        const seabed = -0.35 - shelfDist * 0.22 - Math.pow(Math.min(shelfDist / 14.0, 3.5), 1.6);
        return Math.max(-12.0, seabed);
      }
    }

    // 2. INLAND BIOMES (Medieval, Forest, Desert, Alpine, Cyberpunk, Volcanic)
    // Non-square border: organic perimeter mountain amphitheater
    const r = Math.hypot(x, z);
    const theta = Math.atan2(z, x);
    const rBasin = organicBasinRadius(theta, 0.9);

    let h = fbm(x * 0.028, z * 0.028, 4) * 1.45;
    if (sceneData.biome === "cyberpunk_city") h *= 0.15;

    // Flatten central walkable village/path corridor
    const pathMask = Math.min(1, Math.abs(x) / 9.0);
    h *= 0.3 + 0.7 * pathMask;

    if (waterOn) {
      if (["river", "canal", "lava_river", "frozen_river"].includes(wKind)) {
        // Organic meandering river channel (not a straight ruler line)
        const meanderZ = zc + Math.sin(x * 0.045) * 5.2 + Math.cos(x * 0.08) * 2.4;
        const dist = Math.abs(z - meanderZ);
        if (dist < hw + 3.2) {
          const t = Math.max(0, 1 - dist / (hw + 3.2));
          h = h * (1 - t) - 1.75 * t;
        }
      } else if (["lake", "oasis_pond", "pond"].includes(wKind)) {
        const dist = Math.hypot(x, z - zc);
        if (dist < hw + 3.0) {
          const t = Math.max(0, 1 - dist / (hw + 3.0));
          h = h * (1 - t) - 1.8 * t;
        }
      }
    }

    // Organic perimeter mountain ridge enclosing the valley
    if (r > rBasin - 12.0) {
      const ridgeT = Math.min(1.0, Math.max(0.0, (r - (rBasin - 12.0)) / 22.0));
      const ridgeNoise = Math.abs(fbm(x * 0.045, z * 0.045, 3)) * 16.0;
      const ridgeHeight = ridgeT * (26.0 + ridgeNoise);
      h += ridgeHeight;

      // Outer falloff behind the peaks into distant horizon fog (r > 92m)
      if (r > 92.0) {
        const outerDrop = (r - 92.0) * 1.6;
        h = Math.max(-10.0, h - outerDrop);
      }
    }

    return h;
  }

  renderScene(sceneData) {
    this.currentSceneData = sceneData;
    if (this.useFallback) {
      this._drawFallback();
      return;
    }

    const THREE = this.THREE;
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.animatedItems = [];
    this.waterUniforms = null;
    this.particles = null;
    this.clouds = null;

    const skyKey = sceneData.sky_preset || "clear_day";
    const preset = SKY_PRESETS[skyKey] || SKY_PRESETS.clear_day;

    this.scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);
    if (this.bloomPass) {
      this.bloomPass.strength = preset.bloomStrength;
    }

    // Sun vector from elevation & azimuth
    const phi = THREE.MathUtils.degToRad(90 - preset.elevation);
    const theta = THREE.MathUtils.degToRad(preset.azimuth);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);

    // Atmospheric Sky Shader
    if (this.SkyClass && !preset.night) {
      const sky = new this.SkyClass();
      sky.scale.setScalar(900);
      const u = sky.material.uniforms;
      u.turbidity.value = preset.turbidity;
      u.rayleigh.value = preset.rayleigh;
      u.mieCoefficient.value = preset.mieCoeff;
      u.mieDirectionalG.value = preset.mieDirG;
      u.sunPosition.value.copy(sunDir);
      this.worldGroup.add(sky);
      this.scene.background = new THREE.Color(preset.fogColor);
    } else {
      this.scene.background = new THREE.Color(preset.fogColor);
      this._buildStarfield(skyKey);
    }

    // Glowing Sun / Moon Disc on horizon
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(preset.night ? 7 : 10, 28, 28),
      new THREE.MeshBasicMaterial({
        color: preset.night ? 0xdbeafe : skyKey === "golden_sunset" ? 0xffb347 : 0xfff5cc,
      })
    );
    sunDisc.position.copy(sunDir).multiplyScalar(260);
    this.worldGroup.add(sunDisc);

    // Three-Point / Hemisphere + Directional Shadow Lighting
    const hemi = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, preset.hemiInt);
    this.worldGroup.add(hemi);

    const sun = new THREE.DirectionalLight(preset.sunColor, preset.sunInt);
    sun.position.copy(sunDir).multiplyScalar(95);
    sun.position.y = Math.max(14, sun.position.y);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    const d = 82;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.worldGroup.add(sun);

    // Soft clouds
    if (skyKey !== "neon_night") {
      this._buildClouds(skyKey === "golden_sunset" ? 0xffcaa6 : 0xffffff);
    }

    // Build Terrain, Water, Rocks, Mountains, Entities & Particles
    this._buildTerrain(sceneData);
    if (sceneData.water?.enabled && sceneData.water.kind !== "none") {
      this._buildShaderWater(sceneData.water, sunDir, preset.sunColor);
    }
    this._buildShorelineRocksAndFoliage(sceneData);
    if (sceneData.mountains?.enabled) {
      this._buildMountains(sceneData.mountains, sceneData.biome);
    }

    for (const ent of sceneData.entities || []) {
      const isFlying = ent.type === "seagull" || ent.type === "airship";
      const isAquatic = ent.type === "dolphin" || ent.type === "sailboat";
      let y = 0;
      if (isFlying) {
        y = ent.type === "airship" ? 34.0 : 20.0 + Math.random() * 6.0;
      } else if (isAquatic) {
        y = ent.type === "sailboat" ? 0.05 : -0.2;
      } else {
        y = this._terrainHeight(ent.x || 0, ent.z || 0, sceneData);
      }
      const mesh = this._buildEntityMesh(ent, sceneData);
      mesh.position.set(ent.x || 0, y, ent.z || 0);
      mesh.rotation.y = ent.rotation_y || 0;
      const sc = ent.scale || 1;
      mesh.scale.set(sc, sc, sc);
      this.worldGroup.add(mesh);
    }

    if (sceneData.ambient_particles && sceneData.ambient_particles !== "none") {
      this._buildParticles(sceneData.ambient_particles);
    }

    this.resetCamera();
  }

  _buildStarfield(skyKey) {
    const THREE = this.THREE;
    const count = 750;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      const r = 240;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) + 12;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: skyKey === "twilight_aurora" ? 0xa5f3fc : 0xffffff,
      size: 1.15,
      transparent: true,
      opacity: 0.85,
    });
    this.worldGroup.add(new THREE.Points(geo, mat));
  }

  _buildClouds(tintHex) {
    const THREE = this.THREE;
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: tintHex,
      roughness: 1.0,
      transparent: true,
      opacity: 0.72,
      flatShading: true,
    });
    for (let c = 0; c < 11; c++) {
      const cluster = new THREE.Group();
      const cx = (c - 5) * 28 + Math.sin(c * 2.1) * 9;
      const cy = 44 + (c % 3) * 7;
      const cz = -75 - (c % 4) * 22;
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(4.5 + (p % 2) * 2.2, 1), mat);
        puff.position.set((p - 1.5) * 4.2, (p % 2) * 1.4, (p % 3) * 1.6);
        puff.scale.set(1.5, 0.72, 1.1);
        cluster.add(puff);
      }
      cluster.position.set(cx, cy, cz);
      group.add(cluster);
    }
    this.clouds = group;
    this.worldGroup.add(group);
  }

  _buildTerrain(sceneData) {
    const THREE = this.THREE;
    const size = 230;
    const segs = 144;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const biome = sceneData.biome || "medieval_village";
    const wKind = sceneData.water?.kind || "none";

    const baseCol = new THREE.Color(sceneData.terrain?.ground_color || "#4f7738");
    const secCol = new THREE.Color(sceneData.terrain?.secondary_color || "#6d8b4e");
    const deepShelfCol = new THREE.Color(0x0c374d); // submerged turquoise ocean shelf
    const wetSand = new THREE.Color(0x9e8152);
    const drySand = new THREE.Color(0xe6cb8f);
    const grassCol = new THREE.Color(0x4b7d39);
    const rockCol = new THREE.Color(0x59626c);
    const snowCol = new THREE.Color(0xf1f5f9);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this._terrainHeight(x, z, sceneData);
      pos.setY(i, y);

      if (wKind === "ocean_bay") {
        if (y < -0.35) {
          tmp.copy(deepShelfCol);
        } else if (y < 0.22) {
          tmp.copy(wetSand);
        } else if (y < 1.35) {
          tmp.copy(wetSand).lerp(drySand, (y - 0.22) / 1.13);
        } else if (y < 2.6) {
          tmp.copy(drySand).lerp(grassCol, (y - 1.35) / 1.25);
        } else {
          tmp.copy(grassCol);
        }
      } else {
        const n = fbm(x * 0.05 + 10, z * 0.05 + 10, 2) * 0.5 + 0.5;
        tmp.copy(baseCol).lerp(secCol, n);
        if (y < -0.35 && biome !== "cyberpunk_city") tmp.lerp(wetSand, 0.55);
        if (y > 2.5) tmp.lerp(rockCol, Math.min(1.0, (y - 2.5) / 6.0));
        if (y > 18.0) tmp.lerp(snowCol, Math.min(1.0, (y - 18.0) / 10.0));
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: biome === "cyberpunk_city" ? 0.55 : 0.92,
      metalness: biome === "cyberpunk_city" ? 0.2 : 0.02,
      flatShading: false,
    });
    const ground = new THREE.Mesh(geo, groundMat);
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Cobblestone / boardwalk path for non-ocean villages
    if (wKind !== "ocean_bay") {
      const pathGeo = new THREE.PlaneGeometry(5.2, 98, 8, 48);
      pathGeo.rotateX(-Math.PI / 2);
      const pPos = pathGeo.attributes.position;
      for (let i = 0; i < pPos.count; i++) {
        const px = pPos.getX(i);
        const pz = pPos.getZ(i);
        pPos.setY(i, Math.max(0.06, this._terrainHeight(px, pz, sceneData) + 0.08));
      }
      pathGeo.computeVertexNormals();
      const pathMat = new THREE.MeshStandardMaterial({
        color: biome === "cyberpunk_city" ? 0x222938 : 0x8e7d63,
        roughness: 0.9,
      });
      const path = new THREE.Mesh(pathGeo, pathMat);
      path.receiveShadow = true;
      this.worldGroup.add(path);
    }
  }

  _buildShaderWater(water, sunDir, sunColorHex) {
    const THREE = this.THREE;
    const wStyle = WATER_COLORS[water.kind] || WATER_COLORS.river;

    let geo;
    let posZ = water.z_center || 0;
    if (["lake", "oasis_pond", "pond"].includes(water.kind)) {
      geo = new THREE.CircleGeometry(water.width || 15, 64);
      geo.rotateX(-Math.PI / 2);
    } else if (water.kind === "ocean_bay") {
      // Vast circular ocean disc spanning 380m to the horizon, submerging all square borders
      geo = new THREE.CircleGeometry(380, 80);
      geo.rotateX(-Math.PI / 2);
      posZ = 0;
    } else {
      geo = new THREE.PlaneGeometry(240, water.width || 12.5, 96, 24);
      geo.rotateX(-Math.PI / 2);
    }

    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() },
      uSunColor: { value: new THREE.Color(sunColorHex) },
      uDeepColor: { value: new THREE.Color(wStyle.deep) },
      uShallowColor: { value: new THREE.Color(wStyle.shallow) },
      uFoamColor: { value: new THREE.Color(wStyle.foam) },
      uIsLava: { value: wStyle.isLava ? 1.0 : 0.0 },
      uIsOcean: { value: water.kind === "ocean_bay" ? 1.0 : 0.0 },
      uShoreZ: { value: water.kind === "ocean_bay" ? 2.5 : 999.0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      transparent: !wStyle.isLava,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          float w1 = sin(wp.x * 0.25 + uTime * 1.9) * 0.11;
          float w2 = cos(wp.z * 0.35 - uTime * 1.5) * 0.09;
          p.y += w1 + w2;
          wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFoamColor;
        uniform float uIsLava;
        uniform float uIsOcean;
        uniform float uShoreZ;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          float wave = sin(vWorldPos.x * 0.7 + uTime * 2.4) * cos(vWorldPos.z * 0.9 - uTime * 1.8);
          float ripple = sin(vWorldPos.x * 1.9 - vWorldPos.z * 1.3 + uTime * 3.1) * 0.5 + 0.5;
          vec3 N = normalize(vec3(wave * 0.14, 1.0, (ripple - 0.5) * 0.18));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

          vec3 baseCol = mix(uDeepColor, uShallowColor, 0.35 + 0.35 * ripple);

          // Shoreline surf foam: organic curved island contour vs linear river
          if (uIsOcean > 0.5) {
            vec2 d = vWorldPos.xz - vec2(0.0, 18.0);
            float r = length(d);
            float theta = atan(d.y, d.x);
            float rCoast = 74.0 + sin(theta * 3.0 + 1.4) * 14.5 + cos(theta * 5.0 - 1.12) * 8.2 + sin(theta * 7.0 + 1.2) * 5.0;
            float shoreDist = abs(r - rCoast);
            if (shoreDist < 5.8) {
              float surf = sin(shoreDist * 2.4 - uTime * 2.8) * 0.5 + 0.5;
              float foamMask = smoothstep(5.8, 0.2, shoreDist) * (0.45 + 0.55 * surf);
              baseCol = mix(baseCol, uFoamColor, foamMask * 0.82);
            }
          } else if (uShoreZ < 500.0) {
            float shoreDist = abs(uShoreZ - vWorldPos.z);
            if (shoreDist < 4.8) {
              float surf = sin(shoreDist * 2.2 - uTime * 2.6) * 0.5 + 0.5;
              float foamMask = smoothstep(4.8, 0.2, shoreDist) * (0.45 + 0.55 * surf);
              baseCol = mix(baseCol, uFoamColor, foamMask * 0.78);
            }
          }

          // Sun specular glitter path across water
          vec3 H = normalize(uSunDir + V);
          float spec = pow(max(dot(N, H), 0.0), 72.0) * (1.0 - uIsLava);
          vec3 col = baseCol + uSunColor * spec * 1.8 + uSunColor * fresnel * 0.28;

          if (uIsLava > 0.5) {
            col += vec3(1.0, 0.35, 0.0) * (0.25 + 0.35 * ripple);
          }
          gl_FragColor = vec4(col, uIsLava > 0.5 ? 0.98 : 0.87);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.0, posZ);
    this.worldGroup.add(mesh);
  }

  _buildShorelineRocksAndFoliage(sceneData) {
    const THREE = this.THREE;
    if (sceneData.biome === "cyberpunk_city") return;

    const rockMat = new THREE.MeshStandardMaterial({
      color: sceneData.biome === "desert_oasis" ? 0xb88b52 : 0x6f757d,
      roughness: 0.94,
      flatShading: true,
    });
    const isOcean = sceneData.water?.kind === "ocean_bay";

    for (let i = 0; i < 24; i++) {
      let rx, rz;
      if (isOcean) {
        // Place rocks and driftwood along the curved organic coastline
        const a = (i / 24) * Math.PI * 1.5 + 0.8;
        const rCoast = organicCoastRadius(a, 1.4);
        const r = rCoast + ((i % 5) - 2) * 1.8;
        rx = Math.cos(a) * r;
        rz = 18.0 + Math.sin(a) * r;
      } else {
        rx = -52 + ((i * 29) % 104);
        rz = (i % 2 === 0 ? 1 : -1) * (8.5 + (i % 6) * 6.5);
      }
      if (Math.abs(rx) < 4.5 && !isOcean) continue;
      const ry = this._terrainHeight(rx, rz, sceneData);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 + (i % 3) * 0.45, 0), rockMat);
      rock.position.set(rx, ry + 0.2, rz);
      rock.scale.set(1.3, 0.68, 1.1);
      rock.rotation.set(i * 0.4, i * 1.1, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.worldGroup.add(rock);
    }
  }

  _buildMountains(mountains, biome) {
    const THREE = this.THREE;
    const baseHeight = mountains.height || 34;
    const snow = Boolean(mountains.snow_caps) || biome === "alpine_outpost";
    const rockBase = new THREE.Color(biome === "volcanic_citadel" ? 0x261a1c : biome === "desert_oasis" ? 0xa87943 : 0x505966);
    const snowCol = new THREE.Color(0xf0f6fc);

    const count = mountains.position === "perimeter" ? 16 : 9;
    for (let i = 0; i < count; i++) {
      let mx, mz;
      if (mountains.position === "perimeter") {
        const a = (i / count) * Math.PI * 2;
        mx = Math.cos(a) * 86;
        mz = Math.sin(a) * 86;
      } else {
        mx = -82 + (i / (count - 1)) * 164;
        mz = -78 - (i % 2) * 10;
      }

      const h = baseHeight * (0.85 + ((i * 37) % 10) * 0.06);
      const r = h * 0.72;
      const geo = new THREE.ConeGeometry(r, h, 14, 6);
      const pos = geo.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      const tmp = new THREE.Color();

      for (let v = 0; v < pos.count; v++) {
        const vx = pos.getX(v);
        const vy = pos.getY(v);
        const vz = pos.getZ(v);
        const normH = (vy + h / 2) / h;
        const n = fbm((vx + mx) * 0.06, (vz + mz) * 0.06, 3) * 3.2 * (1 - normH * 0.5);
        pos.setX(v, vx + n);
        pos.setZ(v, vz + n);

        tmp.copy(rockBase);
        if (snow && normH > 0.66) {
          tmp.lerp(snowCol, Math.min(1, (normH - 0.66) * 3.5));
        }
        cols[v * 3] = tmp.r;
        cols[v * 3 + 1] = tmp.g;
        cols[v * 3 + 2] = tmp.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: true })
      );
      mesh.position.set(mx, h * 0.44, mz);
      mesh.castShadow = true;
      this.worldGroup.add(mesh);
    }
  }

  _buildEntityMesh(ent, sceneData) {
    const THREE = this.THREE;
    const g = new THREE.Group();
    const t = ent.type;
    const isCoastal = sceneData.biome === "coastal_harbor";

    const std = (hex, opts = {}) =>
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82, metalness: 0.04, ...opts });

    // Tropical Beach Hut vs Timber Cottage vs Stone House vs Log Cabin
    if (t === "cottage" && isCoastal) {
      // Wooden stilt deck & steps
      const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 5.4), std(0x7a502d));
      deck.position.y = 1.05;
      deck.castShadow = true;
      deck.receiveShadow = true;
      g.add(deck);
      for (const px of [-2.4, 2.4]) {
        for (const pz of [-2.3, 2.3]) {
          const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.4, 8), std(0x4f321a));
          stilt.position.set(px, 0.5, pz);
          stilt.castShadow = true;
          g.add(stilt);
        }
      }
      // Porch steps
      for (let s = 0; s < 3; s++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 0.45), std(0x7a502d));
        step.position.set(0, 0.25 + s * 0.26, 3.1 - s * 0.35);
        g.add(step);
      }
      // Woven bamboo hut cabin
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.9, 3.8), std(0xc9a873));
      body.position.set(0, 2.65, -0.3);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Layered thatched palm roof
      for (const [ry, rRad, rH] of [[4.75, 4.1, 2.0], [5.45, 3.0, 1.5]]) {
        const thatch = new THREE.Mesh(new THREE.ConeGeometry(rRad, rH, 4), std(0x9c7b38));
        thatch.position.set(0, ry, -0.2);
        thatch.rotation.y = Math.PI / 4;
        thatch.castShadow = true;
        g.add(thatch);
      }

      // Porch posts + glowing warm doorway & windows
      for (const px of [-2.1, 2.1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.9, 8), std(0x5a381d));
        post.position.set(px, 2.6, 2.3);
        g.add(post);
      }
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xffd584, emissive: 0xff9f2e, emissiveIntensity: 1.5 });
      const doorway = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.15), glowMat);
      doorway.position.set(0, 2.2, 1.62);
      g.add(doorway);
      for (const wx of [-1.45, 1.45]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.15), glowMat);
        win.position.set(wx, 2.75, 1.62);
        g.add(win);
      }
      const porchLight = new THREE.PointLight(0xffa94d, 4.5, 14, 1.8);
      porchLight.position.set(0, 3.4, 2.2);
      g.add(porchLight);
      return g;
    }

    if (t === "stone_house" || t === "cottage" || t === "wooden_cabin") {
      const wallCol = t === "stone_house" ? 0xa39c90 : t === "cottage" ? 0xdfd2b9 : 0x784d2c;
      const roofCol = t === "stone_house" ? 0x873828 : t === "cottage" ? 0x6b452a : 0xe8f1f8;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.6, 4.8), std(0x63605b));
      plinth.position.y = 0.3;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      g.add(plinth);

      const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 4.4), std(wallCol));
      body.position.y = 2.4;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Timber framing beams
      for (const bx of [-2.55, 0, 2.55]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.65, 4.5), std(0x4b2f19));
        beam.position.set(bx, 2.4, 0);
        g.add(beam);
      }

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.35, 2.9, 4), std(roofCol));
      roof.position.y = 5.6;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.2, 0.75), std(0x595652));
      chimney.position.set(1.4, 5.7, -0.9);
      chimney.castShadow = true;
      g.add(chimney);

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.9, 0.2), std(0x4a2c16));
      door.position.set(0, 1.55, 2.22);
      g.add(door);

      const winMat = new THREE.MeshStandardMaterial({ color: 0xffe094, emissive: 0xffa733, emissiveIntensity: 1.35 });
      for (const wx of [-1.45, 1.45]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.22), winMat);
        win.position.set(wx, 2.7, 2.22);
        g.add(win);
      }
      return g;
    }

    if (t === "wooden_bridge" || t === "stone_bridge" || t === "bridge_metal") {
      const deckCol = t === "wooden_bridge" ? 0x7c502b : t === "stone_bridge" ? 0x7a7875 : 0x2d3440;
      const railCol = t === "bridge_metal" ? 0x00f0ff : 0x4f3219;
      // Arched plank deck
      for (let s = -6; s <= 6; s++) {
        const pz = s * 1.12;
        const archY = 1.65 - (s * s) * 0.025;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 1.02), std(deckCol));
        plank.position.set(0, archY, pz);
        plank.castShadow = true;
        plank.receiveShadow = true;
        g.add(plank);
      }
      for (const side of [-2.25, 2.25]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.85, 14.2),
          t === "bridge_metal"
            ? new THREE.MeshStandardMaterial({ color: railCol, emissive: 0x00c8ff, emissiveIntensity: 1.2 })
            : std(railCol)
        );
        rail.position.set(side, 2.15, 0);
        rail.castShadow = true;
        g.add(rail);
      }
      for (const pz of [-5.8, 0, 5.8]) {
        for (const px of [-2.15, 2.15]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.8, 8), std(0x452b16));
          post.position.set(px, 1.35, pz);
          post.castShadow = true;
          g.add(post);
        }
      }
      return g;
    }

    if (t === "palm_tree") {
      // Segmented leaning palm trunk
      let px = 0;
      let py = 0;
      for (let seg = 0; seg < 6; seg++) {
        const rBot = 0.32 - seg * 0.03;
        const rTop = 0.28 - seg * 0.03;
        const piece = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 1.15, 8), std(0x825e3b));
        piece.position.set(px, py + 0.55, 0);
        piece.rotation.z = -0.05 - seg * 0.025;
        piece.castShadow = true;
        g.add(piece);
        px += 0.14 + seg * 0.04;
        py += 1.02;
      }
      // Crown of coconuts + 8 arched multi-segment fronds
      const crown = new THREE.Group();
      crown.position.set(px, py, 0);
      for (let c = 0; c < 3; c++) {
        const coco = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), std(0x4a311a));
        coco.position.set(Math.cos(c * 2.1) * 0.3, -0.15, Math.sin(c * 2.1) * 0.3);
        crown.add(coco);
      }
      for (let f = 0; f < 8; f++) {
        const arm = new THREE.Group();
        arm.rotation.y = (f / 8) * Math.PI * 2;
        const leaf1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.09, 0.72), std(0x3e8836));
        leaf1.position.set(1.05, 0.1, 0);
        leaf1.rotation.z = 0.16;
        leaf1.castShadow = true;
        const leaf2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.55), std(0x4ea143));
        leaf2.position.set(2.65, -0.2, 0);
        leaf2.rotation.z = -0.35;
        leaf2.castShadow = true;
        arm.add(leaf1, leaf2);
        crown.add(arm);
      }
      g.add(crown);
      this.animatedItems.push({ kind: "sway", mesh: g, phase: Math.random() * 5 });
      return g;
    }

    if (t === "oak_tree" || t === "willow_tree") {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 3.0, 8), std(0x593b22));
      trunk.position.y = 1.5;
      trunk.castShadow = true;
      g.add(trunk);

      const leafCol = t === "willow_tree" ? 0x2f7a62 : 0x3b7a36;
      for (const [cx, cy, cz, cr] of [
        [0, 3.8, 0, 1.85],
        [-1.0, 3.2, 0.7, 1.3],
        [1.0, 3.3, -0.6, 1.35],
        [0.3, 4.5, 0.4, 1.15],
      ]) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), std(leafCol, { flatShading: true }));
        crown.position.set(cx, cy, cz);
        crown.castShadow = true;
        g.add(crown);
      }
      this.animatedItems.push({ kind: "sway", mesh: g, phase: Math.random() * 5 });
      return g;
    }

    if (t === "pine_tree") {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.42, 2.5, 7), std(0x4a321e));
      trunk.position.y = 1.25;
      trunk.castShadow = true;
      g.add(trunk);
      for (const [cy, cr, ch] of [
        [2.9, 2.0, 2.5],
        [4.3, 1.55, 2.3],
        [5.6, 1.05, 2.0],
      ]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(cr, ch, 8), std(0x245737, { flatShading: true }));
        cone.position.y = cy;
        cone.castShadow = true;
        g.add(cone);
      }
      return g;
    }

    if (t === "castle_tower" || t === "obsidian_tower" || t === "lighthouse") {
      const bodyCol = t === "obsidian_tower" ? 0x1c1821 : t === "lighthouse" ? 0xf2eee4 : 0x7d8085;
      const topCol = t === "obsidian_tower" ? 0xff4500 : t === "lighthouse" ? 0xc93b2b : 0x3d4c73;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.7, 12.0, 12), std(bodyCol));
      cyl.position.y = 6.0;
      cyl.castShadow = true;
      g.add(cyl);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.4, 12), std(topCol));
      spire.position.y = 14.0;
      spire.castShadow = true;
      g.add(spire);

      if (t === "lighthouse") {
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.9, 14, 14),
          new THREE.MeshStandardMaterial({ color: 0xfff3a1, emissive: 0xffd24c, emissiveIntensity: 2.0 })
        );
        lamp.position.y = 12.1;
        g.add(lamp);
        this.animatedItems.push({ kind: "beacon", mesh: g });
      }
      return g;
    }

    if (t === "windmill") {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.5, 9.2, 10), std(0xd8ceb8));
      tower.position.y = 4.6;
      tower.castShadow = true;
      g.add(tower);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.6, 10), std(0x7d4b2a));
      roof.position.y = 10.4;
      g.add(roof);

      const hub = new THREE.Group();
      hub.position.set(0, 7.8, 1.95);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.4, 0.12), std(0xf2ead6));
        blade.position.y = 2.2;
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2;
        arm.add(blade);
        hub.add(arm);
      }
      g.add(hub);
      this.animatedItems.push({ kind: "spin", mesh: hub });
      return g;
    }

    if (t === "neon_skyscraper") {
      const h = 20 + Math.random() * 12;
      const box = new THREE.Mesh(new THREE.BoxGeometry(6.5, h, 6.5), std(0x161d2e, { metalness: 0.55, roughness: 0.3 }));
      box.position.y = h / 2;
      box.castShadow = true;
      g.add(box);
      const neonCol = Math.random() > 0.5 ? 0xff2e93 : 0x00f0ff;
      for (const sx of [-3.28, 3.28]) {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, h * 0.9, 0.38),
          new THREE.MeshStandardMaterial({ color: neonCol, emissive: neonCol, emissiveIntensity: 2.0 })
        );
        strip.position.set(sx, h / 2, 3.18);
        g.add(strip);
      }
      return g;
    }

    if (t === "holo_billboard") {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6, 8), std(0x283142));
      pole.position.y = 3;
      g.add(pole);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 2.3, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x00d9ff, emissiveIntensity: 1.8, transparent: true, opacity: 0.88 })
      );
      screen.position.y = 6.2;
      g.add(screen);
      return g;
    }

    if (t === "glowing_crystal") {
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.4, 0),
        new THREE.MeshStandardMaterial({ color: 0x4deeea, emissive: 0x7b2cbf, emissiveIntensity: 1.6, roughness: 0.18 })
      );
      shard.scale.set(0.75, 2.2, 0.75);
      shard.position.y = 2.0;
      g.add(shard);
      this.animatedItems.push({ kind: "pulse", mesh: shard, phase: Math.random() * 3 });
      return g;
    }

    if (t === "giant_mushroom") {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 2.6, 8), std(0xd9d0c1));
      stem.position.y = 1.3;
      g.add(stem);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(1.7, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x9b5de5, emissive: 0x6a1bb8, emissiveIntensity: 0.9 })
      );
      cap.position.y = 2.4;
      g.add(cap);
      return g;
    }

    if (t === "pyramid") {
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(10.0, 14.0, 4), std(0xd6ad60, { flatShading: true }));
      pyr.position.y = 7.0;
      pyr.rotation.y = Math.PI / 4;
      pyr.castShadow = true;
      g.add(pyr);
      return g;
    }

    if (t === "obelisk") {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 8.8, 4), std(0xb8965a));
      shaft.position.y = 4.4;
      shaft.castShadow = true;
      g.add(shaft);
      return g;
    }

    if (t === "ancient_ruin") {
      for (const px of [-1.9, 1.9]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 4.6, 10), std(0x9c9689));
        col.position.set(px, 2.3, 0);
        col.castShadow = true;
        g.add(col);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.75, 1.15), std(0x8b8579));
      lintel.position.y = 4.8;
      lintel.rotation.z = 0.05;
      g.add(lintel);
      return g;
    }

    if (t === "lantern" || t === "street_lamp") {
      const h = t === "street_lamp" ? 4.8 : 2.7;
      const glow = t === "street_lamp" ? 0x00f0ff : 0xffbd59;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, h, 8), std(0x2b2b30));
      post.position.y = h / 2;
      g.add(post);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 10),
        new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 2.2 })
      );
      bulb.position.y = h + 0.2;
      g.add(bulb);
      const pt = new THREE.PointLight(glow, 3.0, 12, 2);
      pt.position.y = h + 0.2;
      g.add(pt);
      return g;
    }

    if (t === "campfire") {
      for (let r = 0; r < 8; r++) {
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), std(0x63666a, { flatShading: true }));
        st.position.set(Math.cos((r / 8) * Math.PI * 2) * 0.95, 0.16, Math.sin((r / 8) * Math.PI * 2) * 0.95);
        g.add(st);
      }
      const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.35, 8), std(0x4f321c));
      logs.position.y = 0.2;
      g.add(logs);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.45, 7),
        new THREE.MeshStandardMaterial({ color: 0xff7b29, emissive: 0xff5500, emissiveIntensity: 2.4 })
      );
      flame.position.y = 0.92;
      g.add(flame);
      const fireLight = new THREE.PointLight(0xff7b29, 7.5, 18, 1.7);
      fireLight.position.y = 1.4;
      g.add(fireLight);
      this.animatedItems.push({ kind: "flicker", mesh: flame, light: fireLight, baseInt: 7.5, phase: 0.4 });
      return g;
    }

    if (t === "sailboat") {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.1, 5.8), std(0x694124));
      hull.position.y = 0.55;
      hull.castShadow = true;
      g.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.6, 8), std(0x4f3219));
      mast.position.y = 3.3;
      g.add(mast);
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.8, 2.8), std(0xf7f2e4));
      sail.position.set(0, 3.5, 0.4);
      sail.castShadow = true;
      g.add(sail);
      this.animatedItems.push({
        kind: "sailboat_buoyancy",
        mesh: g,
        baseY: 0.05,
        phase: Math.random() * Math.PI * 2,
      });
      return g;
    }

    if (t === "wooden_dock") {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 10.5), std(0x785333));
      plank.position.y = 0.95;
      plank.castShadow = true;
      g.add(plank);
      return g;
    }

    if (t === "villager") {
      const root = new THREE.Group();
      const bodyGrp = new THREE.Group();
      bodyGrp.position.y = 1.1;

      const tunicCol = isCoastal ? 0x0284c7 : 0xb45309;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.85, 0.42), std(tunicCol));
      torso.position.y = 0.42;
      torso.castShadow = true;
      bodyGrp.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), std(0xfcd34d));
      head.position.y = 1.05;
      head.castShadow = true;
      bodyGrp.add(head);

      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.22, 8), std(0xd4b982));
      hat.position.y = 1.25;
      bodyGrp.add(hat);

      const armL = new THREE.Group();
      armL.position.set(-0.48, 0.72, 0);
      const armMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.18), std(tunicCol));
      armMeshL.position.y = -0.28;
      armMeshL.castShadow = true;
      armL.add(armMeshL);

      const armR = new THREE.Group();
      armR.position.set(0.48, 0.72, 0);
      const armMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.18), std(tunicCol));
      armMeshR.position.y = -0.28;
      armMeshR.castShadow = true;
      armR.add(armMeshR);
      bodyGrp.add(armL, armR);
      root.add(bodyGrp);

      const legL = new THREE.Group();
      legL.position.set(-0.22, 0.72, 0);
      const legMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), std(0x475569));
      legMeshL.position.y = -0.36;
      legMeshL.castShadow = true;
      legL.add(legMeshL);

      const legR = new THREE.Group();
      legR.position.set(0.22, 0.72, 0);
      const legMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), std(0x475569));
      legMeshR.position.y = -0.36;
      legMeshR.castShadow = true;
      legR.add(legMeshR);
      root.add(legL, legR);

      const waypoints = this._createWaypoints(ent.x || 0, ent.z || 0, 11.0, 4, sceneData);
      this.animatedItems.push({
        kind: "character_nav",
        entityType: "villager",
        mesh: g,
        waypoints,
        currentWp: 0,
        x: ent.x || 0,
        z: ent.z || 0,
        heading: ent.rotation_y || 0,
        state: "WALK",
        stateTimer: 0,
        walkSpeed: 1.75,
        turnSpeed: 3.2,
        walkCycle: Math.random() * Math.PI * 2,
        phase: Math.random() * Math.PI * 2,
        limbs: { legL, legR, armL, armR, body: bodyGrp, baseBodyY: 1.1 },
      });
      g.add(root);
      return g;
    }

    if (t === "knight") {
      const root = new THREE.Group();
      const bodyGrp = new THREE.Group();
      bodyGrp.position.y = 1.15;

      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.88, 0.46), std(0x94a3b8, { metalness: 0.65, roughness: 0.35 }));
      chest.position.y = 0.44;
      chest.castShadow = true;
      bodyGrp.add(chest);

      const helm = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.48), std(0x64748b, { metalness: 0.75, roughness: 0.3 }));
      helm.position.y = 1.1;
      helm.castShadow = true;
      const plume = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.42), std(0xdc2626));
      plume.position.set(0, 1.45, -0.05);
      bodyGrp.add(helm, plume);

      const armL = new THREE.Group();
      armL.position.set(-0.52, 0.75, 0);
      const armMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.65, 0.19), std(0x64748b));
      armMeshL.position.y = -0.28;
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.58), std(0xdc2626));
      shield.position.set(-0.16, -0.22, 0.15);
      shield.castShadow = true;
      armL.add(armMeshL, shield);

      const armR = new THREE.Group();
      armR.position.set(0.52, 0.75, 0);
      const armMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.65, 0.19), std(0x64748b));
      armMeshR.position.y = -0.28;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.18), std(0xe2e8f0, { metalness: 0.85 }));
      blade.position.set(0.12, -0.32, 0.35);
      blade.rotation.x = 0.55;
      blade.castShadow = true;
      armR.add(armMeshR, blade);
      bodyGrp.add(armL, armR);
      root.add(bodyGrp);

      const legL = new THREE.Group();
      legL.position.set(-0.24, 0.75, 0);
      const legMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 0.24), std(0x475569));
      legMeshL.position.y = -0.38;
      legL.add(legMeshL);

      const legR = new THREE.Group();
      legR.position.set(0.24, 0.75, 0);
      const legMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 0.24), std(0x475569));
      legMeshR.position.y = -0.38;
      legR.add(legMeshR);
      root.add(legL, legR);

      const waypoints = this._createWaypoints(ent.x || 0, ent.z || 0, 13.0, 5, sceneData);
      this.animatedItems.push({
        kind: "character_nav",
        entityType: "knight",
        mesh: g,
        waypoints,
        currentWp: 0,
        x: ent.x || 0,
        z: ent.z || 0,
        heading: ent.rotation_y || 0,
        state: "WALK",
        stateTimer: 0,
        walkSpeed: 1.35,
        turnSpeed: 2.8,
        walkCycle: Math.random() * Math.PI * 2,
        phase: Math.random() * Math.PI * 2,
        limbs: { legL, legR, armL, armR, body: bodyGrp, baseBodyY: 1.15 },
      });
      g.add(root);
      return g;
    }

    if (t === "seagull") {
      const bird = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 7), std(0xffffff));
      body.rotation.x = Math.PI / 2;
      body.castShadow = true;
      bird.add(body);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), std(0xffffff));
      head.position.set(0, 0.08, 0.52);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 5), std(0xf59e0b));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.04, 0.74);
      bird.add(head, beak);

      const wingL = new THREE.Group();
      wingL.position.set(-0.24, 0.06, 0.1);
      const wingMeshL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.05, 0.38), std(0xe2e8f0));
      wingMeshL.position.x = -0.52;
      wingL.add(wingMeshL);

      const wingR = new THREE.Group();
      wingR.position.set(0.24, 0.06, 0.1);
      const wingMeshR = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.05, 0.38), std(0xe2e8f0));
      wingMeshR.position.x = 0.52;
      wingR.add(wingMeshR);

      bird.add(wingL, wingR);
      g.add(bird);

      this.animatedItems.push({
        kind: "bird_fly",
        mesh: g,
        centerX: ent.x || 0,
        centerZ: ent.z || 0,
        baseY: 20.0 + Math.random() * 8.0,
        radius: 18.0 + Math.random() * 14.0,
        speed: 0.65 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
        flightAngle: Math.random() * Math.PI * 2,
        phaseTimer: Math.random() * 6.0,
        wings: { left: wingL, right: wingR },
      });
      return g;
    }

    if (t === "dolphin") {
      const dol = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.2, 8), std(0x38bdf8));
      body.rotation.x = Math.PI / 2;
      body.castShadow = true;
      dol.add(body);

      const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.38), std(0x0284c7));
      dorsal.position.set(0, 0.45, -0.15);
      dorsal.rotation.x = -0.35;
      dol.add(dorsal);

      const tail = new THREE.Group();
      tail.position.set(0, 0, -1.05);
      const fluke = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.32), std(0x0284c7));
      tail.add(fluke);
      dol.add(tail);
      g.add(dol);

      this.animatedItems.push({
        kind: "dolphin_swim",
        mesh: g,
        centerX: ent.x || 0,
        centerZ: ent.z || -22,
        radiusX: 22.0 + Math.random() * 10.0,
        radiusZ: 16.0 + Math.random() * 8.0,
        speed: 0.62,
        orbitAngle: Math.random() * Math.PI * 2,
        cycleTimer: Math.random() * 5.0,
        isLeaping: false,
        leapT: 0,
        tail,
      });
      return g;
    }

    if (t === "dog") {
      const pup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 1.05), std(0xb45309));
      body.position.y = 0.58;
      body.castShadow = true;
      pup.add(body);

      const head = new THREE.Group();
      head.position.set(0, 0.88, 0.52);
      const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.45), std(0x92400e));
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.28), std(0x451a03));
      snout.position.set(0, -0.06, 0.26);
      head.add(headMesh, snout);
      pup.add(head);

      const fl = new THREE.Group(); fl.position.set(-0.2, 0.42, 0.38);
      const flM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), std(0x78350f));
      flM.position.y = -0.22; fl.add(flM);

      const fr = new THREE.Group(); fr.position.set(0.2, 0.42, 0.38);
      const frM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), std(0x78350f));
      frM.position.y = -0.22; fr.add(frM);

      const bl = new THREE.Group(); bl.position.set(-0.2, 0.42, -0.38);
      const blM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), std(0x78350f));
      blM.position.y = -0.22; bl.add(blM);

      const br = new THREE.Group(); br.position.set(0.2, 0.42, -0.38);
      const brM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.14), std(0x78350f));
      brM.position.y = -0.22; br.add(brM);
      pup.add(fl, fr, bl, br);

      const tail = new THREE.Group();
      tail.position.set(0, 0.72, -0.52);
      const tailM = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), std(0x78350f));
      tailM.position.set(0, 0.15, -0.15);
      tailM.rotation.x = -0.45;
      tail.add(tailM);
      pup.add(tail);
      g.add(pup);

      const waypoints = this._createWaypoints(ent.x || 0, ent.z || 0, 14.0, 6, sceneData);
      this.animatedItems.push({
        kind: "character_nav",
        entityType: "dog",
        mesh: g,
        waypoints,
        currentWp: 0,
        x: ent.x || 0,
        z: ent.z || 0,
        heading: ent.rotation_y || 0,
        state: "WALK",
        stateTimer: 0,
        walkSpeed: 2.7,
        turnSpeed: 4.8,
        walkCycle: Math.random() * Math.PI * 2,
        phase: Math.random() * Math.PI * 2,
        legs: { fl, fr, bl, br },
        head,
        baseHeadY: 0.88,
        tail,
      });
      return g;
    }

    if (t === "airship") {
      const air = new THREE.Group();
      const balloon = new THREE.Mesh(new THREE.SphereGeometry(3.5, 16, 12), std(0xb45309, { roughness: 0.6 }));
      balloon.scale.set(1.0, 1.0, 2.4);
      balloon.castShadow = true;
      air.add(balloon);

      const gondola = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 4.2), std(0x573010));
      gondola.position.y = -3.8;
      gondola.castShadow = true;
      air.add(gondola);

      const props = [];
      for (const px of [-1.4, 1.4]) {
        const prop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.08), std(0xf59e0b, { metalness: 0.8 }));
        prop.position.set(px, -3.8, -2.2);
        air.add(prop);
        props.push(prop);
      }

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const bLeft = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), beaconMat);
      bLeft.position.set(-2.2, 0, 0);
      const bRight = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
      bRight.position.set(2.2, 0, 0);
      air.add(bLeft, bRight);
      g.add(air);

      this.animatedItems.push({
        kind: "airship_patrol",
        mesh: g,
        baseY: 34.0,
        speed: 0.22,
        phase: Math.random() * Math.PI * 2,
        props,
      });
      return g;
    }

    // Market stall / Cyber stall fallback
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.4, 2.0), std(0x7c5432));
    base.position.y = 0.7;
    g.add(base);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 2.5), std(t === "cyber_stall" ? 0x00ffaa : 0xc94a38));
    awning.position.y = 2.6;
    g.add(awning);
    return g;
  }

  _buildParticles(kind) {
    const THREE = this.THREE;
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 115;
      positions[i * 3 + 1] = 1.2 + Math.random() * 22;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 115;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const colorMap = {
      fireflies: 0xffe066,
      snow: 0xffffff,
      rain: 0x7dd3fc,
      embers: 0xff5722,
      dust: 0xf4d58d,
      leaves: 0xbef264,
    };
    const mat = new THREE.PointsMaterial({
      color: colorMap[kind] || 0xffffff,
      size: kind === "snow" || kind === "fireflies" ? 0.55 : 0.38,
      transparent: true,
      opacity: 0.75,
    });
    this.particles = new THREE.Points(geo, mat);
    this.worldGroup.add(this.particles);
  }

  // ------------------------------------------------------------------
  // Offline Canvas 2.5D Fallback (used only if Three.js cannot load)
  // ------------------------------------------------------------------
  _initFallbackCanvas() {
    this.fallbackCanvas.addEventListener("mousedown", (e) => {
      this.fallbackState.dragging = true;
      this.fallbackState.lastX = e.clientX;
    });
    window.addEventListener("mouseup", () => (this.fallbackState.dragging = false));
    window.addEventListener("mousemove", (e) => {
      if (!this.fallbackState.dragging) return;
      this.fallbackState.angle += (e.clientX - this.fallbackState.lastX) * 0.008;
      this.fallbackState.lastX = e.clientX;
      this._drawFallback();
    });
  }

  getTerrainIntersection(clientX, clientY) {
    if (!this.renderer || !this.camera || this.useFallback) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mouse = new this.THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new this.THREE.Raycaster();
    raycaster.setFromCamera(mouse, this.camera);
    const intersects = raycaster.intersectObjects(this.worldGroup.children, true);
    for (const hit of intersects) {
      if (hit.point) {
        return hit.point;
      }
    }
    return null;
  }

  addAnimatedEntity(type, options = {}) {
    if (!this.currentSceneData) return null;
    this.currentSceneData.entities = this.currentSceneData.entities || [];
    const count = Math.max(1, options.count || 1);
    const added = [];

    for (let i = 0; i < count; i++) {
      const isFlying = type === "seagull" || type === "airship";
      const isAquatic = type === "dolphin" || type === "sailboat";
      const idx = this.currentSceneData.entities.length + 1;
      const x = options.x !== undefined ? options.x + (i * 2.8) : (Math.random() - 0.5) * 26;
      let z;
      if (options.z !== undefined) {
        z = options.z + (i * 2.0);
      } else if (isAquatic) {
        z = this.currentSceneData.water?.kind === "ocean_bay" ? -16 - Math.random() * 12 : -4 + (Math.random() - 0.5) * 6;
      } else if (this.currentSceneData.water?.kind === "ocean_bay") {
        z = 12 + Math.random() * 10;
      } else {
        z = (Math.random() - 0.5) * 24;
      }

      let y = 0;
      if (isFlying) {
        y = type === "airship" ? 34.0 : 20.0 + Math.random() * 6.0;
      } else if (isAquatic) {
        y = type === "sailboat" ? 0.05 : -0.2;
      } else {
        y = this._terrainHeight(x, z, this.currentSceneData);
      }

      const ent = {
        id: `ent_anim_${Date.now()}_${i}`,
        type,
        label: `${type.charAt(0).toUpperCase() + type.slice(1)} #${idx}`,
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        rotation_y: Math.round((options.rotation_y !== undefined ? options.rotation_y : Math.random() * Math.PI * 2) * 100) / 100,
        scale: options.scale || 1.0,
        source_phrase: "Manual Entity Spawn",
      };

      this.currentSceneData.entities.push(ent);
      const mesh = this._buildEntityMesh(ent, this.currentSceneData);
      mesh.position.set(ent.x, y, ent.z);
      mesh.rotation.y = ent.rotation_y;
      mesh.scale.set(ent.scale, ent.scale, ent.scale);
      this.worldGroup.add(mesh);
      added.push(ent);
    }
    return added;
  }

  _drawFallback() {
    if (!this.currentSceneData) return;
    const c = this.fallbackCanvas;
    const w = (c.width = this.container.clientWidth || 800);
    const h = (c.height = this.container.clientHeight || 560);
    const ctx = c.getContext("2d");
    const data = this.currentSceneData;
    ctx.fillStyle = data.sky_preset === "golden_sunset" ? "#e88855" : "#8fd0f0";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = data.terrain?.ground_color || "#4f7738";
    ctx.fillRect(0, h * 0.42, w, h * 0.58);
  }
}
