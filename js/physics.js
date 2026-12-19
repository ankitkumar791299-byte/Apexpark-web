(function () {
  "use strict";

  const FIXED_DT = 1 / 120;
  const MAX_FRAME_DT = 0.05;

  const VEHICLE_SPEC = {
    mass: 1220, // kg
    wheelbase: 2.60, // m
    lf: 1.25, // m front axle from CG
    lr: 1.35, // m rear axle from CG
    trackWidth: 1.56, // m
    length: 4.36, // m bumper to bumper
    width: 1.84, // m
    wheelRadius: 0.33, // m
    maxFrontSteerRad: 0.61, // 35 deg
    maxWheelDeg: 450, // +/- 450 deg = 900 deg lock-to-lock
    maxUnwindDegPerSec: 460,
    topSpeedForward: 54.0, // m/s (~195 km/h)
    topSpeedReverse: 18.0, // m/s (~65 km/h)
    launchAccel: 18.5, // m/s^2 super-fast launch (0-50 km/h in ~0.75 s)
    launchPlateauSpeed: 22.0, // m/s (~80 km/h)
    reverseAccel: 11.5, // m/s^2
    throttleRampTime: 0.03, // s instant throttle response
    brakeDecel: 13.5, // m/s^2
    brakeRampTime: 0.04, // s
    engineBrake: 1.4, // m/s^2
    aeroDragCoeff: 0.00038,
    handbrakeDecel: 9.2, // m/s^2
    corneringStiffness: 11.5,
    oneEuroMinCutoffHz: 3.2,
    oneEuroBeta: 0.045,
    oneEuroDCutoffHz: 1.0,
    steerDeadzoneDeg: 1.5,
    frontServoRateRadPerSec: 14.0,
    maxLockCushionDeg: 4.0,
    tickIntervalDeg: 90,
    tickHysteresisDeg: 6
  };

  // Classic Dr. Driving Garage Car Presets
  const CAR_PRESETS = [
    {
      id: "sedan",
      name: "City Sedan",
      style: "sedan",
      color: 0x14b8a6,
      hex: "#14b8a6",
      cost: 0,
      accelMult: 1.15,
      topSpeedMult: 1.05,
      healthMax: 100,
      fuelEfficiency: 1.0,
      summary: "Ultra-fast launch & smooth parking"
    },
    {
      id: "taxi",
      name: "Metro Taxi",
      style: "taxi",
      color: 0xfacc15,
      hex: "#facc15",
      cost: 0,
      accelMult: 1.2,
      topSpeedMult: 1.08,
      healthMax: 105,
      fuelEfficiency: 1.08,
      summary: "Blistering launch & classic cab look"
    },
    {
      id: "coupe",
      name: "Apex Coupe",
      style: "coupe",
      color: 0xef4444,
      hex: "#ef4444",
      cost: 0,
      accelMult: 1.38,
      topSpeedMult: 1.2,
      healthMax: 95,
      fuelEfficiency: 0.88,
      summary: "Hyper launch & top highway speed"
    },
    {
      id: "suv",
      name: "Cruiser SUV",
      style: "suv",
      color: 0xf8fafc,
      hex: "#f8fafc",
      cost: 0,
      accelMult: 1.12,
      topSpeedMult: 1.04,
      healthMax: 140,
      fuelEfficiency: 1.15,
      summary: "Extra hull armor & rapid power"
    }
  ];

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function wrapAnglePi(rad) {
    let a = rad;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function smoothingFactor(dt, cutoffHz) {
    const r = 2.0 * Math.PI * cutoffHz * dt;
    return r / (r + 1.0);
  }

  // Continuous 1.5 deg center deadzone + progressive 900-degree steering curve
  function progressiveSteerCurve(wheelAngleDeg) {
    const u = clamp(wheelAngleDeg / VEHICLE_SPEC.maxWheelDeg, -1, 1);
    const absU = Math.abs(u);
    const dzU = VEHICLE_SPEC.steerDeadzoneDeg / VEHICLE_SPEC.maxWheelDeg;
    if (absU <= dzU) return 0;
    const rescaled = (absU - dzU) / (1.0 - dzU);
    return Math.sign(u) * (0.38 * rescaled + 0.62 * Math.pow(rescaled, 1.85));
  }

  class VehiclePhysics {
    constructor() {
      this.carPreset = CAR_PRESETS[0];
      this.reset(0, 0, 0);
    }

    setCarPreset(preset) {
      this.carPreset = preset || CAR_PRESETS[0];
    }

    reset(x, z, yaw) {
      this.x = x;
      this.z = z;
      this.yaw = yaw;

      this.vx = 0;
      this.vz = 0;
      this.signedSpeed = 0;
      this.lateralSpeed = 0;
      this.omega = 0;

      this.gear = "D";
      this.handbrake = false;
      this.throttleTarget = 0;
      this.brakeTarget = 0;
      this.throttleApplied = 0;
      this.brakeApplied = 0;

      // 900-degree steering wheel state
      this.steeringHeld = false;
      this.wheelAngleDeg = 0;
      this.wheelFilteredDeg = 0;
      this.wheelVelDegPerSec = 0;
      this._oneEuroPrevX = 0;
      this._oneEuroDxHat = 0;
      this.lastTickNotch = 0;
      this.lockOverdriveDeg = 0;
      this.lockCushionDeg = 0;
      this.lockArmed = true;
      this.atLockStop = false;

      // Outputs
      this.steerNorm = 0;
      this.effectiveSteerRad = 0;
      this.wheelSpinRad = 0;
      this.rearSpinRad = 0;
      this.bodyPitchRad = 0;
      this.bodyRollRad = 0;
      this.pitchVel = 0;
      this.rollVel = 0;
      this.brakeLightsOn = false;
      this.reverseLightsOn = false;
      this.slipRatio = 0;
      this.longAccel = 0;
      this.latAccel = 0;

      // Dr. Driving gameplay metrics
      this.healthMax = this.carPreset.healthMax;
      this.health = this.healthMax;
      this.fuel = 100; // 0..100 %
      this.distanceTraveled = 0; // meters
      this.collisionCount = 0;
      this.bumpCooldown = 0;
      this.lastBumpIntensity = 0;
      this.fuelBurnEnabled = false;
    }

    setSteeringDelta(deltaDeg, onTick, onLockStop) {
      const next = this.wheelAngleDeg + deltaDeg;
      const maxDeg = VEHICLE_SPEC.maxWheelDeg;
      const maxCush = VEHICLE_SPEC.maxLockCushionDeg;
      if (next >= maxDeg) {
        this.wheelAngleDeg = maxDeg;
        this.wheelVelDegPerSec = 0;
        this.atLockStop = true;
        this.lockOverdriveDeg = clamp(this.lockOverdriveDeg + Math.max(0, next - maxDeg), 0, 80);
        this.lockCushionDeg = maxCush * Math.tanh(this.lockOverdriveDeg / 24.0);
        if (this.lockArmed) {
          this.lockArmed = false;
          if (onLockStop) onLockStop();
        }
      } else if (next <= -maxDeg) {
        this.wheelAngleDeg = -maxDeg;
        this.wheelVelDegPerSec = 0;
        this.atLockStop = true;
        this.lockOverdriveDeg = clamp(this.lockOverdriveDeg + Math.min(0, next + maxDeg), -80, 0);
        this.lockCushionDeg = maxCush * Math.tanh(this.lockOverdriveDeg / 24.0);
        if (this.lockArmed) {
          this.lockArmed = false;
          if (onLockStop) onLockStop();
        }
      } else {
        this.wheelAngleDeg = next;
        this.lockOverdriveDeg = 0;
        this.atLockStop = false;
        if (Math.abs(next) < maxDeg - 10) {
          this.lockArmed = true;
        }
      }
      this._checkTickHysteresis(onTick);
    }

    _checkTickHysteresis(onTick) {
      const halfBand = VEHICLE_SPEC.tickHysteresisDeg * 0.5;
      const step = VEHICLE_SPEC.tickIntervalDeg;
      let fired = false;
      while (this.wheelAngleDeg >= (this.lastTickNotch + 1) * step + halfBand && this.lastTickNotch < 4) {
        this.lastTickNotch += 1;
        fired = true;
      }
      while (this.wheelAngleDeg <= (this.lastTickNotch - 1) * step - halfBand && this.lastTickNotch > -4) {
        this.lastTickNotch -= 1;
        fired = true;
      }
      if (fired && onTick) onTick();
    }

    step(dt, callbacks) {
      const onTick = callbacks && callbacks.onTick;

      if (this.bumpCooldown > 0) this.bumpCooldown -= dt;

      // 1. Authentic Dr. Driving self-centering (speed + slip-angle aligning torque, critically damped)
      const speedAbsNow = Math.abs(this.signedSpeed);
      if (!this.steeringHeld) {
        this.lockOverdriveDeg = 0;
        const speedNorm = clamp(speedAbsNow / 14.0, 0.0, 1.0);
        const revScale = this.gear === "R" ? 0.45 : 1.0;
        const absAng = Math.abs(this.wheelAngleDeg);

        let targetVelDeg = 0;
        if (absAng > 0.05) {
          if (speedAbsNow < 0.5) {
            // Parked or creeping: hold angle tightly (max 12 deg/s return)
            targetVelDeg = Math.sign(-this.wheelAngleDeg) * Math.min(12.0 * revScale, absAng * 0.45 * revScale);
          } else {
            const rawRate = Math.pow(absAng, 0.78) * (2.6 + 6.4 * speedNorm) * revScale;
            targetVelDeg = Math.sign(-this.wheelAngleDeg) * Math.min(VEHICLE_SPEC.maxUnwindDegPerSec, rawRate);
          }
        }

        // Critically damped velocity glide toward targetVelDeg with zero bounce or oscillation
        const velBlend = clamp(18.0 * dt, 0, 1);
        this.wheelVelDegPerSec += (targetVelDeg - this.wheelVelDegPerSec) * velBlend;
        this.wheelVelDegPerSec = clamp(
          this.wheelVelDegPerSec,
          -VEHICLE_SPEC.maxUnwindDegPerSec,
          VEHICLE_SPEC.maxUnwindDegPerSec
        );

        const prevAngle = this.wheelAngleDeg;
        const nextAngle = prevAngle + this.wheelVelDegPerSec * dt;
        if ((prevAngle !== 0 && Math.sign(nextAngle) !== Math.sign(prevAngle)) || (Math.abs(nextAngle) < 0.08 && speedAbsNow >= 0.5)) {
          this.wheelAngleDeg = 0;
          this.wheelVelDegPerSec = 0;
        } else {
          this.wheelAngleDeg = clamp(nextAngle, -VEHICLE_SPEC.maxWheelDeg, VEHICLE_SPEC.maxWheelDeg);
        }

        if (Math.abs(this.wheelAngleDeg) < VEHICLE_SPEC.maxWheelDeg - 10) {
          this.lockArmed = true;
          this.atLockStop = false;
        }
        this._checkTickHysteresis(onTick);
      } else {
        this.wheelVelDegPerSec *= 0.6;
      }

      // Snap elastic 4-deg rim cushion back cleanly to +/-450 deg on release (or relax inside lock)
      if (!this.steeringHeld || !this.atLockStop) {
        this.lockCushionDeg *= Math.pow(0.0005, dt);
        if (Math.abs(this.lockCushionDeg) < 0.02) this.lockCushionDeg = 0;
      }

      // 2. Adaptive One-Euro filter (minCutoff = 3.2 Hz steady, beta = 0.045 fast spins)
      const aD = smoothingFactor(dt, VEHICLE_SPEC.oneEuroDCutoffHz);
      const rawDx = (this.wheelAngleDeg - this._oneEuroPrevX) / dt;
      this._oneEuroDxHat += aD * (rawDx - this._oneEuroDxHat);
      const adaptiveCutoff = VEHICLE_SPEC.oneEuroMinCutoffHz + VEHICLE_SPEC.oneEuroBeta * Math.abs(this._oneEuroDxHat);
      const aX = smoothingFactor(dt, adaptiveCutoff);
      this.wheelFilteredDeg += aX * (this.wheelAngleDeg - this.wheelFilteredDeg);
      this._oneEuroPrevX = this.wheelAngleDeg;

      // 3. Progressive curve + 14 rad/s front-wheel steering servo
      this.steerNorm = progressiveSteerCurve(this.wheelFilteredDeg);
      const speedAbs = speedAbsNow;
      const speedSteerScale = 1.0 / (1.0 + 0.018 * speedAbs * speedAbs);
      const targetSteerRad = this.steerNorm * VEHICLE_SPEC.maxFrontSteerRad * speedSteerScale;
      const prevSteerRad = this.effectiveSteerRad;
      const maxServoStep = VEHICLE_SPEC.frontServoRateRadPerSec * dt;
      this.effectiveSteerRad += clamp(targetSteerRad - this.effectiveSteerRad, -maxServoStep, maxServoStep);
      const frontSteerRate = (this.effectiveSteerRad - prevSteerRad) / dt;

      // 4. Instant throttle (0.06s) & brake (0.04s) ramp
      const tRate = dt / VEHICLE_SPEC.throttleRampTime;
      const bRate = dt / VEHICLE_SPEC.brakeRampTime;
      const effectiveThrottleTarget = this.fuel > 0.05 ? this.throttleTarget : 0;
      if (this.throttleApplied < effectiveThrottleTarget) {
        this.throttleApplied = Math.min(effectiveThrottleTarget, this.throttleApplied + tRate);
      } else {
        this.throttleApplied = Math.max(effectiveThrottleTarget, this.throttleApplied - tRate * 1.4);
      }
      if (this.brakeApplied < this.brakeTarget) {
        this.brakeApplied = Math.min(this.brakeTarget, this.brakeApplied + bRate);
      } else {
        this.brakeApplied = Math.max(this.brakeTarget, this.brakeApplied - bRate * 1.5);
      }

      // No petrol loss: fuel stays full at 100%
      this.fuel = 100;

      // 5. Longitudinal acceleration, engine brake, aero drag, ABS braking
      const topFwd = VEHICLE_SPEC.topSpeedForward * this.carPreset.topSpeedMult;
      const launchAccel = VEHICLE_SPEC.launchAccel * this.carPreset.accelMult;
      const revAccel = VEHICLE_SPEC.reverseAccel * this.carPreset.accelMult;

      let driveAccel = 0;
      if (this.throttleApplied > 0.001 && !this.handbrake) {
        if (this.gear === "D") {
          if (this.signedSpeed < -0.25) {
            driveAccel = VEHICLE_SPEC.brakeDecel * 0.85 * this.throttleApplied;
          } else {
            const v = Math.max(0, this.signedSpeed);
            if (v <= VEHICLE_SPEC.launchPlateauSpeed) {
              driveAccel = launchAccel * this.throttleApplied;
            } else {
              const ratio = clamp(
                (v - VEHICLE_SPEC.launchPlateauSpeed) / (topFwd - VEHICLE_SPEC.launchPlateauSpeed),
                0,
                1
              );
              driveAccel = launchAccel * Math.pow(1.0 - ratio, 0.82) * this.throttleApplied;
            }
          }
        } else {
          if (this.signedSpeed > 0.25) {
            driveAccel = -VEHICLE_SPEC.brakeDecel * 0.85 * this.throttleApplied;
          } else {
            const vRev = Math.max(0, -this.signedSpeed);
            const ratio = clamp(vRev / VEHICLE_SPEC.topSpeedReverse, 0, 1);
            driveAccel = -revAccel * Math.pow(1.0 - ratio, 0.72) * this.throttleApplied;
          }
        }
      }

      let resistAccel = 0;
      let brakingActive = false;

      if (this.brakeApplied > 0.01) {
        brakingActive = true;
        if (Math.abs(this.signedSpeed) > 0.04) {
          resistAccel = -Math.sign(this.signedSpeed) * VEHICLE_SPEC.brakeDecel * this.brakeApplied;
        }
      } else if (this.handbrake) {
        brakingActive = true;
        if (Math.abs(this.signedSpeed) > 0.04) {
          resistAccel = -Math.sign(this.signedSpeed) * VEHICLE_SPEC.handbrakeDecel;
        }
      } else if (this.throttleApplied < 0.02) {
        if (Math.abs(this.signedSpeed) > 0.04) {
          const drag = VEHICLE_SPEC.engineBrake + VEHICLE_SPEC.aeroDragCoeff * this.signedSpeed * this.signedSpeed;
          resistAccel = -Math.sign(this.signedSpeed) * drag;
        }
      } else {
        resistAccel = -Math.sign(this.signedSpeed) * VEHICLE_SPEC.aeroDragCoeff * this.signedSpeed * this.signedSpeed;
      }

      const prevSpeed = this.signedSpeed;
      let nextSpeed = prevSpeed + (driveAccel + resistAccel) * dt;

      if (this.throttleApplied < 0.02 || this.brakeApplied > 0.05 || this.handbrake) {
        if (prevSpeed !== 0 && Math.sign(nextSpeed) !== Math.sign(prevSpeed) && Math.abs(driveAccel) < 0.1) {
          nextSpeed = 0;
        }
      }
      if (this.brakeApplied > 0.05 && Math.abs(nextSpeed) < 0.08 && Math.abs(driveAccel) < 0.5) nextSpeed = 0;
      if (this.handbrake && Math.abs(nextSpeed) < 0.12) nextSpeed = 0;

      nextSpeed = clamp(nextSpeed, -VEHICLE_SPEC.topSpeedReverse, topFwd);
      this.longAccel = (nextSpeed - prevSpeed) / dt;
      this.signedSpeed = nextSpeed;

      // 6. Ackermann bicycle kinematics with slight front-bite turn-in lead & lateral tire grip
      const absActiveSpeed = Math.abs(this.signedSpeed);
      const turnInLead = clamp(frontSteerRate * 0.045, -0.09, 0.09) * clamp(absActiveSpeed / 6.0, 0.0, 1.0);
      const steeredAngle = clamp(this.effectiveSteerRad + turnInLead, -VEHICLE_SPEC.maxFrontSteerRad, VEHICLE_SPEC.maxFrontSteerRad);
      const omegaTarget = (this.signedSpeed / VEHICLE_SPEC.wheelbase) * Math.tan(steeredAngle);
      const gripScale = this.handbrake ? 1.18 : brakingActive ? 0.92 : 1.0;
      const yawBlend = clamp(VEHICLE_SPEC.corneringStiffness * gripScale * dt, 0, 1);

      if (absActiveSpeed < 3.5) {
        this.omega = omegaTarget * (this.handbrake ? 1.15 : 1.0);
      } else {
        this.omega += (omegaTarget - this.omega) * yawBlend;
      }

      this.yaw -= this.omega * dt;

      const targetLatAccel = this.signedSpeed * this.omega;
      this.latAccel = targetLatAccel;
      const slipGain = this.handbrake ? 0.095 : clamp((absActiveSpeed - 5.0) / 36.0, 0, 0.045);
      const targetLatVel = -targetLatAccel * slipGain;
      this.lateralSpeed += (targetLatVel - this.lateralSpeed) * clamp(8.0 * dt, 0, 1);
      if (absActiveSpeed < 0.4) this.lateralSpeed *= 0.85;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      this.vx = sinY * this.signedSpeed - cosY * this.lateralSpeed;
      this.vz = cosY * this.signedSpeed + sinY * this.lateralSpeed;

      const dx = this.vx * dt;
      const dz = this.vz * dt;
      this.x += dx;
      this.z += dz;
      this.distanceTraveled += Math.hypot(dx, dz);

      const brakeScrub = this.brakeApplied > 0.5 && absActiveSpeed > 4.5 ? 0.55 : 0;
      const hbScrub = this.handbrake && absActiveSpeed > 2.2 ? 0.85 : 0;
      const latScrub = clamp((Math.abs(targetLatAccel) - 6.0) / 9.0, 0, 0.85);
      this.slipRatio = Math.max(brakeScrub, hbScrub, latScrub);

      // 7. Wheel rotation & lamp states
      const spinDelta = (this.signedSpeed / VEHICLE_SPEC.wheelRadius) * dt;
      this.wheelSpinRad += spinDelta;
      this.rearSpinRad += this.handbrake && absActiveSpeed > 0.2 ? 0 : spinDelta;
      this.brakeLightsOn = this.brakeApplied > 0.06 || this.handbrake;
      this.reverseLightsOn = this.gear === "R";

      // 8. Suspension pitch & roll (verified right-handed Three.js signs)
      const targetPitch = clamp(this.longAccel * 0.0046, -0.055, 0.036);
      const targetRoll = clamp(-targetLatAccel * 0.0048, -0.052, 0.052);
      this.pitchVel += ((-targetPitch - this.bodyPitchRad) * 88.0 - this.pitchVel * 13.5) * dt;
      this.bodyPitchRad += this.pitchVel * dt;
      this.rollVel += ((targetRoll - this.bodyRollRad) * 74.0 - this.rollVel * 12.0) * dt;
      this.bodyRollRad += this.rollVel * dt;
    }

    getOBB() {
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      return {
        x: this.x,
        z: this.z,
        halfW: VEHICLE_SPEC.width * 0.5,
        halfL: VEHICLE_SPEC.length * 0.5,
        ux: -cosY,
        uz: sinY,
        vx: sinY,
        vz: cosY
      };
    }

    applyBumpResponse(nx, nz, depth, isCone) {
      this.x += nx * depth;
      this.z += nz * depth;

      const vn = this.vx * nx + this.vz * nz;
      const impactSpeed = vn < 0 ? -vn : Math.abs(this.signedSpeed) * 0.2;

      if (vn < 0) {
        const restitution = isCone ? 0.05 : 0.25;
        const dv = -(1 + restitution) * vn;
        this.vx += nx * dv;
        this.vz += nz * dv;

        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        this.signedSpeed = this.vx * sinY + this.vz * cosY;
        this.lateralSpeed = -this.vx * cosY + this.vz * sinY;
        if (!isCone) {
          this.signedSpeed *= 0.62;
          this.omega *= 0.4;
        }
      }

      if (this.bumpCooldown <= 0 && impactSpeed > 0.45) {
        const dmg = isCone ? clamp(impactSpeed * 0.4, 1, 3) : clamp(impactSpeed * 2.5, 4, 28);
        this.health = Math.max(0, this.health - dmg);
        this.collisionCount += 1;
        this.bumpCooldown = 0.26;
        this.lastBumpIntensity = clamp(impactSpeed / 10.0, 0.22, 1.0);
        return this.lastBumpIntensity;
      }
      return 0;
    }
  }

  function testOBB(a, b) {
    const axes = [
      [a.ux, a.uz],
      [a.vx, a.vz],
      [b.ux, b.uz],
      [b.vx, b.vz]
    ];
    const dx = b.x - a.x;
    const dz = b.z - a.z;

    let minOverlap = Infinity;
    let bestAx = 0;
    let bestAz = 0;

    for (let i = 0; i < 4; i++) {
      const ax = axes[i][0];
      const az = axes[i][1];
      const ra = a.halfW * Math.abs(ax * a.ux + az * a.uz) + a.halfL * Math.abs(ax * a.vx + az * a.vz);
      const rb = b.halfW * Math.abs(ax * b.ux + az * b.uz) + b.halfL * Math.abs(ax * b.vx + az * b.vz);
      const dist = Math.abs(dx * ax + dz * az);
      const overlap = ra + rb - dist;
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        const sign = dx * ax + dz * az > 0 ? -1 : 1;
        bestAx = ax * sign;
        bestAz = az * sign;
      }
    }
    return { nx: bestAx, nz: bestAz, depth: minOverlap };
  }

  function makeStaticOBB(x, z, width, length, yaw, tag) {
    const sinY = Math.sin(yaw || 0);
    const cosY = Math.cos(yaw || 0);
    return {
      x,
      z,
      halfW: width * 0.5,
      halfL: length * 0.5,
      ux: -cosY,
      uz: sinY,
      vx: sinY,
      vz: cosY,
      tag: tag || "solid"
    };
  }

  window.ApexPhysics = {
    FIXED_DT,
    MAX_FRAME_DT,
    VEHICLE_SPEC,
    CAR_PRESETS,
    VehiclePhysics,
    clamp,
    wrapAnglePi,
    progressiveSteerCurve,
    testOBB,
    makeStaticOBB
  };
})();
