import * as THREE from 'three';
import { GAME_CONFIG, CONTROLS_TUNING } from './config.js';

export class HunterPlayer {
  constructor(scene, camera, world, soundSystem) {
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.sound = soundSystem;

    this.position = new THREE.Vector3();
    this.bodyYaw = 0;
    this.aimAnchorYaw = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.wasAiming = false;

    this.noiseRadius = 0;
    this.inBush = false;
    this.stepTimer = 0;
    this.swayPhase = 0;
    this.flyingArrows = [];

    this._buildBowRig();
  }

  _buildBowRig() {
    this.bowGroup = new THREE.Group();

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4220, roughness: 0.85 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x4e5e32, roughness: 0.95 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x265c5a, roughness: 0.9 });
    const stringMat = new THREE.MeshStandardMaterial({ color: 0xd8ceb8 });

    // Изогнутая деревянная дуга лука
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.46, 0.14),
      new THREE.Vector3(0, -0.22, 0.03),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.22, 0.03),
      new THREE.Vector3(0, 0.46, 0.14)
    ]);
    const bowWood = new THREE.Mesh(
      new THREE.TubeGeometry(bowCurve, 20, 0.016, 7, false),
      woodMat
    );

    // Верёвочная обмотка рукояти
    const gripWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.11, 8),
      ropeMat
    );

    // Рука охотника в перчатке
    const handMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.085, 0.09),
      gloveMat
    );
    handMesh.position.set(-0.015, -0.01, 0.02);

    // Тетива
    const stringGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.47, 4);
    this.upperString = new THREE.Mesh(stringGeo, stringMat);
    this.lowerString = new THREE.Mesh(stringGeo, stringMat);
    this.bowGroup.add(this.upperString, this.lowerString);

    // Стрела на полочке СПРАВА от рукояти
    this.arrowMesh = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.68, 6),
      new THREE.MeshStandardMaterial({ color: 0xc9a368 })
    );
    shaft.rotation.x = Math.PI / 2;

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.014, 0.075, 4),
      new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.4 })
    );
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.37;

    const fletch = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.002, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x8c2d19 })
    );
    fletch.position.z = 0.29;

    this.arrowMesh.add(shaft, tip, fletch);
    this.arrowMesh.position.set(0.022, 0.035, -0.04);

    this.bowGroup.add(bowWood, gripWrap, handMesh, this.arrowMesh);
    this.camera.add(this.bowGroup);

    this._updateBowString(0);
  }

  _updateBowString(pullBack) {
    const nockZ = 0.14 + pullBack;
    const nockY = 0.035;

    const topTip = new THREE.Vector3(0, 0.46, 0.14);
    const botTip = new THREE.Vector3(0, -0.46, 0.14);
    const nock = new THREE.Vector3(0.01, nockY, nockZ);

    this._alignCylinderBetween(this.upperString, topTip, nock);
    this._alignCylinderBetween(this.lowerString, botTip, nock);
  }

  _alignCylinderBetween(mesh, p1, p2) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    mesh.position.copy(p1).addScaledVector(dir, 0.5);
    mesh.scale.set(1, len / 0.47, 1);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  }

  reset(startPos) {
    this.position.set(startPos.x, GAME_CONFIG.player.eyeHeight, startPos.z);
    this.bodyYaw = 0;
    this.aimAnchorYaw = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.wasAiming = false;
    this.noiseRadius = 0;
    this.arrowMesh.visible = true;

    for (const a of this.flyingArrows) {
      this.scene.remove(a.mesh);
    }
    this.flyingArrows = [];

    this.camera.rotation.order = 'YXZ';
    this.camera.position.copy(this.position);
    this.camera.rotation.set(0, 0, 0);
    this.camera.fov = 65;
    this.camera.updateProjectionMatrix();
  }

  update(dt, input) {
    // --- РЕЖИМ 1: ПРИЦЕЛИВАНИЕ ---
    if (input.isAiming) {
      if (!this.wasAiming) {
        this.aimAnchorYaw = this.bodyYaw;
        this.wasAiming = true;
      }

      const offsetYaw = -input.aimDeltaX * CONTROLS_TUNING.aimYawSensitivity;
      const clampedOffsetYaw = Math.max(
        -CONTROLS_TUNING.aimMaxYawAngle,
        Math.min(CONTROLS_TUNING.aimMaxYawAngle, offsetYaw)
      );
      this.yaw = this.aimAnchorYaw + clampedOffsetYaw;

      const targetPitch = -input.aimDeltaY * CONTROLS_TUNING.aimPitchSensitivity;
      this.pitch = Math.max(
        CONTROLS_TUNING.aimMaxPitchDown,
        Math.min(CONTROLS_TUNING.aimMaxPitchUp, targetPitch)
      );
    }
    // --- РЕЖИМ 2: ХОДЬБА ИЛИ ПОКОЙ ---
    else {
      if (this.wasAiming) {
        this.bodyYaw = this.yaw;
        this.wasAiming = false;
      }

      this.bodyYaw += input.walkTurnDir * CONTROLS_TUNING.walkTurnSpeed * dt;
      this.yaw = this.bodyYaw;
      this.pitch += (0 - this.pitch) * Math.min(1, 10 * dt);

      if (input.moveForward > 0) {
        const forwardX = -Math.sin(this.bodyYaw);
        const forwardZ = -Math.cos(this.bodyYaw);
        this.position.x += forwardX * CONTROLS_TUNING.walkSpeed * dt;
        this.position.z += forwardZ * CONTROLS_TUNING.walkSpeed * dt;
        this.world.resolveCollisions(this.position, GAME_CONFIG.player.radius);
        this.swayPhase += dt * 7.0;
      }
    }

    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    // --- ШУМ ОТ ШАГОВ И КУСТОВ ---
    this.inBush = this.world.isInsideBush(this.position);
    if (this.inBush && input.moveForward > 0) {
      this.noiseRadius = GAME_CONFIG.player.noiseBush;
    } else if (input.moveForward > 0) {
      this.noiseRadius = GAME_CONFIG.player.noiseWalk;
    } else {
      this.noiseRadius = 0;
    }

    if (this.noiseRadius > 0) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.sound.playPlayerStep(this.inBush);
        this.stepTimer = 0.58;
      }
    }

    // --- ПЕРЕКЛЮЧЕНИЕ ПОЗ ЛУКА ---
    // Пока выпущенная стрела в полёте — лук остаётся опущенным и пустым
    const isArrowFlying = this.flyingArrows.length > 0;
    this.arrowMesh.visible = !isArrowFlying;

    const effectiveAiming = input.isAiming && !isArrowFlying;

    const targetFov = effectiveAiming ? 54 : 65;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 14 * dt);
    this.camera.updateProjectionMatrix();

    const swayY = Math.sin(this.swayPhase) * 0.012 * input.moveForward;

    const targetPos = effectiveAiming
      ? new THREE.Vector3(-0.02, -0.05, -0.44)
      : new THREE.Vector3(0.02, -0.22 + swayY, -0.48);

    const targetRotZ = effectiveAiming ? 0.78 : 0.22;
    const targetRotX = effectiveAiming ? 0.0 : 0.14;
    const targetPull = effectiveAiming ? 0.16 : 0.0;

    const alpha = Math.min(1, 18 * dt);
    this.bowGroup.position.lerp(targetPos, alpha);
    this.bowGroup.rotation.z += (targetRotZ - this.bowGroup.rotation.z) * alpha;
    this.bowGroup.rotation.x += (targetRotX - this.bowGroup.rotation.x) * alpha;

    this.arrowMesh.position.z = -0.04 + targetPull;
    this._updateBowString(targetPull);

    this.camera.position.set(this.position.x, this.position.y, this.position.z);

    // --- АНИМАЦИЯ ЛЕТЯЩЕЙ СТРЕЛЫ ---
    for (let i = this.flyingArrows.length - 1; i >= 0; i--) {
      const a = this.flyingArrows[i];
      a.life -= dt;
      a.vel.y -= GAME_CONFIG.bow.gravity * dt;
      a.mesh.position.addScaledVector(a.vel, dt);

      const lookTarget = a.mesh.position.clone().add(a.vel);
      a.mesh.lookAt(lookTarget);

      // Как только стрела долетела до земли или истекло время — удаляем её, и лук снова готов
      if (a.life <= 0 || a.mesh.position.y <= 0.05) {
        this.scene.remove(a.mesh);
        this.flyingArrows.splice(i, 1);
      }
    }
  }

  _spawnFlyingArrow(origin, vel) {
    this.arrowMesh.visible = false;

    const arrowVisual = this.arrowMesh.clone();
    arrowVisual.visible = true;
    arrowVisual.position.copy(origin);
    this.scene.add(arrowVisual);

    this.flyingArrows.push({
      mesh: arrowVisual,
      vel: vel.clone(),
      life: 1.5
    });
  }

  shootArrow(animal) {
    this.sound.playBowRelease();

    const origin = this.camera.position.clone();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const vel = dir.multiplyScalar(GAME_CONFIG.bow.arrowSpeed);

    this._spawnFlyingArrow(origin, vel);

    const pos = origin.clone();
    const stepDt = 0.015;
    let closestDistToAnimal = Infinity;
    let closestPoint = pos.clone();

    for (let t = 0; t < 2.5; t += stepDt) {
      vel.y -= GAME_CONFIG.bow.gravity * stepDt;
      pos.addScaledVector(vel, stepDt);

      for (const obs of this.world.obstacles) {
        if (Math.hypot(pos.x - obs.x, pos.z - obs.z) < obs.radius && pos.y < 3.5) {
          return { hit: false, impactPoint: pos };
        }
      }

      const animalCenter = animal.mesh.position.clone().add(new THREE.Vector3(0, 0.45, 0));
      const d = pos.distanceTo(animalCenter);
      if (d < closestDistToAnimal) {
        closestDistToAnimal = d;
        closestPoint.copy(pos);
      }

      if (d <= animal.hitRadius) {
        return { hit: true, impactPoint: pos };
      }

      if (pos.y <= 0) break;
    }

    return {
      hit: false,
      impactPoint: closestPoint,
      closestDist: closestDistToAnimal
    };
  }
}
