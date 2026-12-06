(function () {
  'use strict';

  var MOD_ID = 'invincible-flight';
  var existing = document.getElementById(MOD_ID + '-root');
  if (existing) existing.remove();

  var events = new AbortController();
  var closed = false;
  var enabled = false;
  var joystickPointer = null;
  var boostPointer = null;
  var boostHeld = false;
  var axis = { x: 0, y: 0 };
  var raf = 0;
  var lastFrameTime = 0;
  var flightVX = 0;
  var flightVY = 0;
  var flightWorldX = null;
  var flightWorldY = null;
  var hookedStage = null;
  var originalStageUpdate = null;
  var stageHadOwnUpdate = false;
  var hookedLogic = null;
  var originalMovePlayer = null;
  var FLIGHT_SPEED = 260;
  var BOOST_SPEED = 520;
  var ACCELERATION = 1800;
  var BRAKING = 1400;
  var DEADZONE = 0.12;

  var root = document.createElement('div');
  root.id = MOD_ID + '-root';
  root.innerHTML =
    '<button class="if-toggle" type="button" aria-pressed="false">FLIGHT: OFF</button>' +
    '<div class="if-stick" role="group" aria-label="Flight direction joystick">' +
      '<div class="if-stick-ring"><div class="if-stick-knob"></div></div>' +
      '<span class="if-stick-label">MOVE</span>' +
    '</div>' +
    '<button class="if-boost" type="button" aria-pressed="false">' +
      '<span class="if-boost-icon">✦</span><span>BOOST</span>' +
    '</button>' +
    '<div class="if-status" aria-live="polite">Flight controls ready</div>' +
    '<div class="if-trails" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>';

  var style = document.createElement('style');
  style.id = MOD_ID + '-style';
  style.textContent = `
    #${MOD_ID}-root{position:fixed;inset:0;z-index:2147483000;pointer-events:none;font-family:Arial,sans-serif;color:#fff;user-select:none;-webkit-user-select:none;touch-action:none}
    #${MOD_ID}-root *{box-sizing:border-box}
    #${MOD_ID}-root button{font:700 12px Arial,sans-serif;color:#fff;letter-spacing:1px;cursor:pointer;touch-action:none}
    #${MOD_ID}-root .if-toggle{pointer-events:auto;position:absolute;left:18px;bottom:214px;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:11px 15px;background:linear-gradient(135deg,#242c3e,#101827);box-shadow:0 5px 20px #0008}
    #${MOD_ID}-root .if-toggle[aria-pressed=true]{background:linear-gradient(135deg,#1688d8,#164e9b);box-shadow:0 0 22px #38bdf899}
    #${MOD_ID}-root .if-stick{pointer-events:auto;position:absolute;left:22px;bottom:24px;width:164px;height:164px;display:grid;place-items:center}
    #${MOD_ID}-root .if-stick-ring{width:150px;height:150px;border:2px solid #ffffff55;border-radius:50%;background:radial-gradient(circle,#ffffff18,#0b122b66 70%);box-shadow:inset 0 0 24px #60a5fa22,0 6px 22px #0007;display:grid;place-items:center}
    #${MOD_ID}-root .if-stick-knob{width:58px;height:58px;border:2px solid #dbeafeaa;border-radius:50%;background:linear-gradient(145deg,#60a5fa,#1d4ed8);box-shadow:0 4px 16px #0008,0 0 16px #38bdf866;transform:translate(0,0)}
    #${MOD_ID}-root .if-stick-label{position:absolute;bottom:3px;font-size:9px;letter-spacing:2px;color:#dbeafeaa;text-shadow:0 1px 3px #000}
    #${MOD_ID}-root .if-boost{pointer-events:auto;position:absolute;right:24px;bottom:42px;width:104px;height:104px;border:2px solid #fef08a99;border-radius:50%;background:radial-gradient(circle at 35% 25%,#fde68a,#f97316 60%,#9a3412);box-shadow:0 0 22px #fb923c77,inset 0 0 14px #fff6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
    #${MOD_ID}-root .if-boost .if-boost-icon{font-size:25px;line-height:1}
    #${MOD_ID}-root .if-boost[aria-pressed=true]{transform:scale(.94);filter:brightness(1.25);box-shadow:0 0 34px #facc15}
    #${MOD_ID}-root .if-status{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);font-size:10px;letter-spacing:1px;color:#dbeafecc;text-shadow:0 1px 4px #000;white-space:nowrap}
    #${MOD_ID}-root .if-trails{position:absolute;left:50%;top:50%;width:1px;height:1px;opacity:0;pointer-events:none}
    #${MOD_ID}-root .if-trails i{position:absolute;width:3px;height:50px;border-radius:9px;background:linear-gradient(transparent,#7dd3fc,transparent);transform:rotate(55deg);animation:if-wind .7s linear infinite}
    #${MOD_ID}-root .if-trails i:nth-child(1){left:-90px;top:-35px;animation-delay:0s}
    #${MOD_ID}-root .if-trails i:nth-child(2){left:-65px;top:15px;animation-delay:.2s}
    #${MOD_ID}-root .if-trails i:nth-child(3){left:65px;top:-50px;animation-delay:.1s}
    #${MOD_ID}-root .if-trails i:nth-child(4){left:90px;top:8px;animation-delay:.35s}
    #${MOD_ID}-root .if-trails i:nth-child(5){left:0;top:40px;animation-delay:.25s}
    #${MOD_ID}-root.if-active .if-trails{opacity:.65}
    #${MOD_ID}-root.if-boosting .if-trails{opacity:1;transform:scale(1.45)}
    @keyframes if-wind{from{translate:0 -22px;opacity:0}50%{opacity:.9}to{translate:0 22px;opacity:0}}
    @media(max-width:520px){
      #${MOD_ID}-root .if-stick{left:12px;bottom:18px;width:142px;height:142px}
      #${MOD_ID}-root .if-stick-ring{width:130px;height:130px}
      #${MOD_ID}-root .if-stick-knob{width:52px;height:52px}
      #${MOD_ID}-root .if-toggle{left:14px;bottom:174px}
      #${MOD_ID}-root .if-boost{right:16px;bottom:30px;width:90px;height:90px}
    }
  `;

  document.head.appendChild(style);
  document.body.appendChild(root);

  var toggle = root.querySelector('.if-toggle');
  var stick = root.querySelector('.if-stick');
  var ring = root.querySelector('.if-stick-ring');
  var knob = root.querySelector('.if-stick-knob');
  var boost = root.querySelector('.if-boost');
  var status = root.querySelector('.if-status');

  function setStatus(message) {
    status.textContent = message;
  }

  // Flight owns game input while enabled. Events originating from this mod's
  // controls are allowed through; normal page/game input is suppressed.
  var blockedInputEvents = [
    'keydown', 'keyup', 'keypress',
    'pointerdown', 'pointerup', 'pointermove', 'pointercancel',
    'mousedown', 'mouseup', 'mousemove',
    'touchstart', 'touchmove', 'touchend', 'touchcancel',
    'wheel', 'contextmenu'
  ];

  function blockGameInput(event) {
    if (!enabled || root.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }
  }

  blockedInputEvents.forEach(function (type) {
    window.addEventListener(type, blockGameInput, {
      capture: true,
      passive: false,
      signal: events.signal
    });
  });

  function getController() {
    var stage = window.__stageControl;
    var visual = stage && stage.myPlayer;
    var logic = stage && stage.broadcaster && stage.broadcaster.gameLogic;
    var me = logic && logic.players && visual && logic.players[visual.id];
    if (!stage || !stage.gameStarted || !visual || !logic || !me) return null;
    return { stage: stage, visual: visual, logic: logic, me: me, id: visual.id };
  }

  // The bundle has two player objects: gameLogic.players[id] is the simulation
  // record, while stage.myPlayer is the rendered player whose x/y setters move
  // the actual on-screen character. Keep server position snapshots from
  // snapping that rendered character back while flight owns movement.
  function restoreStageHook() {
    if (hookedStage && originalStageUpdate) {
      if (stageHadOwnUpdate) hookedStage.updatePlayerPosition = originalStageUpdate;
      else delete hookedStage.updatePlayerPosition;
    }
    hookedStage = null;
    originalStageUpdate = null;
    stageHadOwnUpdate = false;

    if (hookedLogic && originalMovePlayer) {
      hookedLogic._movePlayer = originalMovePlayer;
    }
    hookedLogic = null;
    originalMovePlayer = null;
  }

  function hookStagePositionUpdates(controller) {
    var stage = controller.stage;
    if (hookedStage === stage) return;
    restoreStageHook();
    if (typeof stage.updatePlayerPosition !== 'function') return;

    hookedStage = stage;
    stageHadOwnUpdate = Object.prototype.hasOwnProperty.call(stage, 'updatePlayerPosition');
    originalStageUpdate = stage.updatePlayerPosition;
    var original = originalStageUpdate;

    stage.updatePlayerPosition = function (state) {
      if (enabled && state && state.id === controller.id &&
          Number.isFinite(flightWorldX) && Number.isFinite(flightWorldY)) {
        var localState = Object.assign({}, state, {
          x: flightWorldX,
          y: flightWorldY,
          direction: controller.visual.direction,
          isMoving: true,
          isBoosting: false
        });
        var result = original.call(this, localState);
        var model = controller.logic.players && controller.logic.players[controller.id];
        if (model) {
          model.x = flightWorldX;
          model.y = flightWorldY;
        }
        return result;
      }
      return original.apply(this, arguments);
    };
  }

  function hookNativeMovement(controller) {
    var logic = controller.logic;
    if (hookedLogic === logic || typeof logic._movePlayer !== 'function') return;
    if (hookedLogic && originalMovePlayer) hookedLogic._movePlayer = originalMovePlayer;

    hookedLogic = logic;
    originalMovePlayer = logic._movePlayer;
    var original = originalMovePlayer;
    logic._movePlayer = function (player, dt) {
      if (enabled && player && player.id === controller.id &&
          Number.isFinite(flightWorldX) && Number.isFinite(flightWorldY)) {
        // Keep the game tick alive, but replace its local directional movement
        // with the position produced by the independent flight integrator.
        player.x = flightWorldX;
        player.y = flightWorldY;
        player.speed = 0;
        player.isMoving = true;
        player.isBoosting = false;
        return;
      }
      return original.apply(this, arguments);
    };
  }

  function moveToward(value, target, amount) {
    if (value < target) return Math.min(value + amount, target);
    if (value > target) return Math.max(value - amount, target);
    return target;
  }

  function stopNativeMovement(controller) {
    if (!controller) return;
    // Do not set isMoving=false: the bundle's _movePlayer() returns early in
    // that state. Keep the player animated and let our _movePlayer hook own
    // the local position update instead of native direction/speed movement.
    controller.me.isMoving = true;
    controller.me.isBoosting = false;
    controller.me.speed = 0;
    controller.visual.isMoving = true;
    controller.visual.isBoosting = false;
  }

  function resetVelocity() {
    flightVX = 0;
    flightVY = 0;
  }

  function updateFlight(controller, dt) {
    var me = controller.me;
    var visual = controller.visual;
    if (!Number.isFinite(flightWorldX) || !Number.isFinite(flightWorldY)) {
      flightWorldX = Number(visual.x) || 0;
      flightWorldY = Number(visual.y) || 0;
    }
    var boosting = boostHeld;
    var maxSpeed = boosting ? BOOST_SPEED : FLIGHT_SPEED;
    var targetVX = axis.x * maxSpeed;
    var targetVY = axis.y * maxSpeed;
    var rate = (axis.x || axis.y) ? ACCELERATION : BRAKING;
    var amount = rate * dt;

    // Match the mobile InvinciblePlayer physics: independent X/Y velocity,
    // acceleration toward the joystick vector, and braking when released.
    flightVX = moveToward(flightVX, targetVX, amount);
    flightVY = moveToward(flightVY, targetVY, amount);

    var roomW = Number(controller.logic.roomW) || Infinity;
    var roomH = Number(controller.logic.roomH) || Infinity;
    flightWorldX = Math.max(12, Math.min(roomW - 12, flightWorldX + flightVX * dt));
    flightWorldY = Math.max(12, Math.min(roomH - 12, flightWorldY + flightVY * dt));

    // Drive the rendered StageControl player, not just the hidden simulation
    // record. Do not rotate or lean the character with the flight vector.
    visual.x = flightWorldX;
    visual.y = flightWorldY;
    me.x = flightWorldX;
    me.y = flightWorldY;

    var speed = Math.hypot(flightVX, flightVY);

    // Prevent native simulation movement from adding another movement vector.
    me.isMoving = false;
    me.isBoosting = false;
    me.speed = 0;
    return { speed: speed, maxSpeed: maxSpeed };
  }

  function setAxisFromPointer(event) {
    var rect = ring.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var max = rect.width * 0.38;
    var dx = event.clientX - cx;
    var dy = event.clientY - cy;
    var length = Math.hypot(dx, dy);
    if (length > max) {
      dx = dx / length * max;
      dy = dy / length * max;
    }
    var rawX = dx / max;
    var rawY = dy / max;
    var magnitude = Math.hypot(rawX, rawY);
    if (magnitude > 1) {
      rawX /= magnitude;
      rawY /= magnitude;
      magnitude = 1;
    }
    var adjusted = Math.max(0, magnitude - DEADZONE) / (1 - DEADZONE);
    if (magnitude > 0) {
      axis.x = rawX / magnitude * adjusted;
      axis.y = rawY / magnitude * adjusted;
    } else {
      axis.x = 0;
      axis.y = 0;
    }
    knob.style.transform = 'translate(' + (axis.x * max) + 'px,' + (axis.y * max) + 'px)';
  }

  function resetStick() {
    joystickPointer = null;
    axis.x = 0;
    axis.y = 0;
    knob.style.transform = 'translate(0,0)';
  }

  function stopBoost() {
    boostHeld = false;
    boostPointer = null;
    boost.setAttribute('aria-pressed', 'false');
    root.classList.remove('if-boosting');
  }

  function setEnabled(value) {
    enabled = !!value;
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = enabled ? 'FLIGHT: ON' : 'FLIGHT: OFF';
    root.classList.toggle('if-active', enabled);
    if (!enabled) {
      resetStick();
      stopBoost();
      resetVelocity();
      var controller = getController();
      if (controller) stopNativeMovement(controller);
      restoreStageHook();
      flightWorldX = null;
      flightWorldY = null;
      setStatus('Flight controls paused');
    } else {
      resetVelocity();
      lastFrameTime = 0;
      var controller = getController();
      if (controller) {
        flightWorldX = Number(controller.visual.x) || 0;
        flightWorldY = Number(controller.visual.y) || 0;
        hookStagePositionUpdates(controller);
        hookNativeMovement(controller);
        stopNativeMovement(controller);
        setStatus('Flight controls active');
      } else {
        setStatus('Join a game to fly');
      }
    }
  }

  toggle.addEventListener('click', function () {
    setEnabled(!enabled);
  }, { signal: events.signal });

  stick.addEventListener('pointerdown', function (event) {
    if (!enabled || joystickPointer !== null) return;
    event.preventDefault();
    joystickPointer = event.pointerId;
    try { stick.setPointerCapture(event.pointerId); } catch (_) {}
    setAxisFromPointer(event);
  }, { signal: events.signal });

  stick.addEventListener('pointermove', function (event) {
    if (event.pointerId !== joystickPointer) return;
    event.preventDefault();
    setAxisFromPointer(event);
  }, { signal: events.signal });

  function releaseStick(event) {
    if (event.pointerId !== joystickPointer) return;
    resetStick();
  }
  stick.addEventListener('pointerup', releaseStick, { signal: events.signal });
  stick.addEventListener('pointercancel', releaseStick, { signal: events.signal });
  stick.addEventListener('lostpointercapture', releaseStick, { signal: events.signal });

  boost.addEventListener('pointerdown', function (event) {
    if (!enabled || boostHeld) return;
    event.preventDefault();
    boostPointer = event.pointerId;
    try { boost.setPointerCapture(event.pointerId); } catch (_) {}
    boostHeld = true;
    boost.setAttribute('aria-pressed', 'true');
    root.classList.add('if-boosting');
    setStatus('Boost engaged');
  }, { signal: events.signal });

  function releaseBoost(event) {
    if (boostPointer !== null && event.pointerId !== boostPointer) return;
    boostPointer = null;
    stopBoost();
  }
  boost.addEventListener('pointerup', releaseBoost, { signal: events.signal });
  boost.addEventListener('pointercancel', releaseBoost, { signal: events.signal });
  boost.addEventListener('lostpointercapture', releaseBoost, { signal: events.signal });

  window.addEventListener('blur', function () {
    resetStick();
    stopBoost();
  }, { signal: events.signal });

  function frame(now) {
    if (closed) return;
    if (enabled) {
      var controller = getController();
      if (controller) {
        var dt = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.05) : 0;
        lastFrameTime = now;
        hookStagePositionUpdates(controller);
        hookNativeMovement(controller);
        stopNativeMovement(controller);
        var result = updateFlight(controller, dt);
        setStatus('FLIGHT ACTIVE  ·  X ' + Math.round(controller.visual.x) +
          '  Y ' + Math.round(controller.visual.y) + '  SPEED ' + Math.round(result.speed) +
          (boostHeld ? '  BOOST' : ''));
      } else {
        lastFrameTime = now;
        resetVelocity();
        setStatus('Waiting for active player…');
      }
    } else {
      lastFrameTime = 0;
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  Mod.close = function () {
    if (closed) return;
    closed = true;
    setEnabled(false);
    restoreStageHook();
    events.abort();
    cancelAnimationFrame(raf);
    root.remove();
    style.remove();
    console.log('[Invincible Flight] cleaned up');
  };

  setStatus('Ready. Enable flight to begin.');
  console.log('[Invincible Flight] loaded');
})();
