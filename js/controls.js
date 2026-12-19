(function () {
  "use strict";

  const { wrapAnglePi } = window.ApexPhysics;

  class DrivingControls {
    constructor(options) {
      this.physics = options.physics;
      this.haptics = options.haptics;
      this.audio = options.audio;
      this.onGearChange = options.onGearChange;
      this.onHandbrakeChange = options.onHandbrakeChange;
      this.onCameraCycle = options.onCameraCycle;
      this.onBlinkerChange = options.onBlinkerChange;
      this.onFirstInteraction = options.onFirstInteraction;

      this.wheelHit = document.getElementById("wheel-hit-zone");
      this.wheelVisual = document.getElementById("wheel-visual");
      this.degreeBadge = document.getElementById("degree-badge");
      this.degreeToggle = document.getElementById("degree-toggle");
      this.turnArcLeft = document.getElementById("turn-arc-left");
      this.turnArcRight = document.getElementById("turn-arc-right");

      this.gasPedal = document.getElementById("pedal-gas");
      this.brakePedal = document.getElementById("pedal-brake");
      this.btnD = document.getElementById("gear-btn-d");
      this.btnR = document.getElementById("gear-btn-r");
      this.btnHB = document.getElementById("btn-handbrake");
      this.btnBlinkL = document.getElementById("btn-blink-l");
      this.btnBlinkR = document.getElementById("btn-blink-r");

      this.wheelPointerId = null;
      this.prevPointerAngle = 0;
      this.wheelCenterX = 0;
      this.wheelCenterY = 0;
      this.gasPointers = new Set();
      this.brakePointers = new Set();
      this.badgeVisible = true;
      this.blinkerMode = null; // null | "L" | "R"
      this.keys = new Set();

      this._restoreBadgePreference();
      this._bindSteeringWheel();
      this._bindPedals();
      this._bindGearAndHandbrake();
      this._bindBlinkers();
      this._bindKeyboard();
    }

    _restoreBadgePreference() {
      try {
        if (localStorage.getItem("apex_show_deg") === "0") {
          this.badgeVisible = false;
          this.degreeBadge.classList.add("hidden");
        }
      } catch (_) {}
    }

    _notifyFirstGesture() {
      if (this.onFirstInteraction) this.onFirstInteraction();
      if (this.audio) this.audio.unlock();
    }

    _updateWheelCenter() {
      const rect = this.wheelHit.getBoundingClientRect();
      this.wheelCenterX = rect.left + rect.width * 0.5;
      this.wheelCenterY = rect.top + rect.height * 0.5;
    }

    _bindSteeringWheel() {
      this.degreeToggle.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        this._notifyFirstGesture();
        this.badgeVisible = !this.badgeVisible;
        this.degreeBadge.classList.toggle("hidden", !this.badgeVisible);
        try { localStorage.setItem("apex_show_deg", this.badgeVisible ? "1" : "0"); } catch (_) {}
        if (this.haptics) this.haptics.gearShift();
      });

      this.wheelHit.addEventListener("pointerdown", (e) => {
        if (this.wheelPointerId !== null) return;
        this._notifyFirstGesture();
        this.wheelPointerId = e.pointerId;
        this.wheelHit.setPointerCapture(e.pointerId);
        this._updateWheelCenter();
        this.prevPointerAngle = Math.atan2(e.clientY - this.wheelCenterY, e.clientX - this.wheelCenterX);
        this.physics.steeringHeld = true;
        this.physics.wheelVelDegPerSec = 0;
        this.physics.lockOverdriveDeg = 0;
        e.preventDefault();
      });

      this.wheelHit.addEventListener("pointermove", (e) => {
        if (e.pointerId !== this.wheelPointerId) return;
        const dx = e.clientX - this.wheelCenterX;
        const dy = e.clientY - this.wheelCenterY;
        const r = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const rawDeltaDeg = wrapAnglePi(angle - this.prevPointerAngle) * (180 / Math.PI);
        // Always update prevPointerAngle so leaving the hub dead-radius never spikes
        this.prevPointerAngle = angle;

        // Dead-radius protection: ignore below 24 px, smoothstep blend 24..46 px
        let weight = 1.0;
        if (r < 24) {
          weight = 0.0;
        } else if (r < 46) {
          const t = (r - 24) / (46 - 24);
          weight = t * t * (3 - 2 * t);
        }

        if (weight > 0) {
          this.physics.setSteeringDelta(
            rawDeltaDeg * weight,
            () => { if (this.haptics) this.haptics.tick(); },
            () => {
              if (this.haptics) this.haptics.lockStop();
              if (this.audio) this.audio.playLockThud();
            }
          );
        }
        e.preventDefault();
      });

      const releaseWheel = (e) => {
        if (e.pointerId !== this.wheelPointerId) return;
        try { this.wheelHit.releasePointerCapture(e.pointerId); } catch (_) {}
        this.wheelPointerId = null;
        this.physics.steeringHeld = false;
        this.physics.lockOverdriveDeg = 0;
      };
      this.wheelHit.addEventListener("pointerup", releaseWheel);
      this.wheelHit.addEventListener("pointercancel", releaseWheel);
      this.wheelHit.addEventListener("lostpointercapture", releaseWheel);
    }

    _bindPedals() {
      const bindHold = (el, setObj, onChange) => {
        el.addEventListener("pointerdown", (e) => {
          this._notifyFirstGesture();
          setObj.add(e.pointerId);
          el.setPointerCapture(e.pointerId);
          el.classList.add("pressed");
          onChange(1);
          e.preventDefault();
        });
        const release = (e) => {
          if (!setObj.has(e.pointerId)) return;
          setObj.delete(e.pointerId);
          try { el.releasePointerCapture(e.pointerId); } catch (_) {}
          if (setObj.size === 0) {
            el.classList.remove("pressed");
            onChange(0);
          }
        };
        el.addEventListener("pointerup", release);
        el.addEventListener("pointercancel", release);
        el.addEventListener("lostpointercapture", release);
      };

      bindHold(this.gasPedal, this.gasPointers, (v) => { this.physics.throttleTarget = v; });
      bindHold(this.brakePedal, this.brakePointers, (v) => { this.physics.brakeTarget = v; });
    }

    _bindGearAndHandbrake() {
      const setGear = (g) => {
        this._notifyFirstGesture();
        if (this.physics.gear === g) return;
        this.physics.gear = g;
        this.syncGearUI();
        if (this.haptics) this.haptics.gearShift();
        if (this.audio) this.audio.playShift();
        if (this.onGearChange) this.onGearChange(g);
      };

      this.btnD.addEventListener("pointerdown", (e) => { e.preventDefault(); setGear("D"); });
      this.btnR.addEventListener("pointerdown", (e) => { e.preventDefault(); setGear("R"); });
      this.btnHB.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this._notifyFirstGesture();
        this.physics.handbrake = !this.physics.handbrake;
        this.syncHandbrakeUI();
        if (this.haptics) this.haptics.gearShift();
        if (this.audio) this.audio.playShift();
        if (this.onHandbrakeChange) this.onHandbrakeChange(this.physics.handbrake);
      });
    }

    _bindBlinkers() {
      const toggle = (side) => {
        this._notifyFirstGesture();
        this.blinkerMode = this.blinkerMode === side ? null : side;
        this.syncBlinkerUI();
        if (this.haptics) this.haptics.gearShift();
        if (this.onBlinkerChange) this.onBlinkerChange(this.blinkerMode);
      };
      this.btnBlinkL.addEventListener("pointerdown", (e) => { e.preventDefault(); toggle("L"); });
      this.btnBlinkR.addEventListener("pointerdown", (e) => { e.preventDefault(); toggle("R"); });
    }

    _bindKeyboard() {
      window.addEventListener("keydown", (e) => {
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
        const k = e.key.toLowerCase();
        this.keys.add(k);
        if (k === "r") {
          this.physics.gear = this.physics.gear === "D" ? "R" : "D";
          this.syncGearUI();
        } else if (k === " ") {
          this.physics.handbrake = !this.physics.handbrake;
          this.syncHandbrakeUI();
        } else if (k === "c" && this.onCameraCycle) {
          this.onCameraCycle();
        } else if (k === "q") {
          this.blinkerMode = this.blinkerMode === "L" ? null : "L";
          this.syncBlinkerUI();
        } else if (k === "e") {
          this.blinkerMode = this.blinkerMode === "R" ? null : "R";
          this.syncBlinkerUI();
        }
      });
      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.key.toLowerCase());
      });
    }

    applyKeyboardStep(dt) {
      if (this.gasPointers.size === 0) {
        const up = this.keys.has("w") || this.keys.has("arrowup");
        this.physics.throttleTarget = up ? 1 : 0;
        this.gasPedal.classList.toggle("pressed", up);
      }
      if (this.brakePointers.size === 0) {
        const dn = this.keys.has("s") || this.keys.has("arrowdown");
        this.physics.brakeTarget = dn ? 1 : 0;
        this.brakePedal.classList.toggle("pressed", dn);
      }
      if (this.wheelPointerId === null) {
        const left = this.keys.has("a") || this.keys.has("arrowleft");
        const right = this.keys.has("d") || this.keys.has("arrowright");
        if (left || right) {
          this.physics.steeringHeld = true;
          const dir = (right ? 1 : 0) - (left ? 1 : 0);
          this.physics.setSteeringDelta(
            dir * 420 * dt,
            () => { if (this.haptics) this.haptics.tick(); },
            () => { if (this.haptics) this.haptics.lockStop(); }
          );
        } else {
          this.physics.steeringHeld = false;
        }
      }
    }

    releaseAll() {
      this.wheelPointerId = null;
      this.gasPointers.clear();
      this.brakePointers.clear();
      this.keys.clear();
      this.physics.steeringHeld = false;
      this.physics.throttleTarget = 0;
      this.physics.brakeTarget = 0;
      this.gasPedal.classList.remove("pressed");
      this.brakePedal.classList.remove("pressed");
    }

    syncGearUI() {
      const isD = this.physics.gear === "D";
      this.btnD.classList.toggle("active-d", isD);
      this.btnR.classList.toggle("active-r", !isD);
    }

    syncHandbrakeUI() { this.btnHB.classList.toggle("active", this.physics.handbrake); }

    syncBlinkerUI() {
      this.btnBlinkL.classList.toggle("active", this.blinkerMode === "L");
      this.btnBlinkR.classList.toggle("active", this.blinkerMode === "R");
    }

    renderWheelUI() {
      // Lock steering wheel graphic 1:1 to wheelAngleDeg (+ soft 4 deg elastic cushion at lock stop)
      const visualDeg = this.physics.wheelAngleDeg + this.physics.lockCushionDeg;
      this.wheelVisual.style.transform = `rotate(${visualDeg.toFixed(2)}deg)`;

      const degInt = Math.round(this.physics.wheelAngleDeg);
      this.degreeBadge.textContent = `${degInt > 0 ? "+" : ""}${degInt}°`;
      this.degreeBadge.classList.toggle("lock", Math.abs(this.physics.wheelAngleDeg) >= 448);

      const norm = Math.max(-1, Math.min(1, this.physics.wheelAngleDeg / 450));
      const arcMax = 240;
      if (this.turnArcRight && this.turnArcLeft) {
        this.turnArcRight.setAttribute("stroke-dasharray", `${(norm > 0 ? norm * arcMax : 0).toFixed(1)} 600`);
        this.turnArcLeft.setAttribute("stroke-dasharray", `${(norm < 0 ? -norm * arcMax : 0).toFixed(1)} 600`);
      }
    }
  }

  window.ApexControls = { DrivingControls };
})();
