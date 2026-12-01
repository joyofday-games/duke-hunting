import * as THREE from 'three';

export class PreyAnimal {
  constructor(scene, world, soundSystem) {
    this.scene = scene;
    this.world = world;
    this.sound = soundSystem;

    this.mesh = null;
    this.cfg = null;
    this.state = 'wander'; // 'wander' | 'alert' | 'flee'
    this.targetPos = new THREE.Vector3();
    this.timer = 0;
    this.stepSoundTimer = 0;
    this.hitRadius = 0.85;
  }

  spawn(animalCfg) {
    if (this.mesh) this.scene.remove(this.mesh);
    this.cfg = animalCfg;
    this.state = 'wander';

    // Собираем Low-Poly зайца из примитивов
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: animalCfg.color, flatShading: true });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 1.1), mat);
    body.position.y = 0.45;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.5), mat);
    head.position.set(0, 0.8, 0.55);

    const earGeo = new THREE.BoxGeometry(0.1, 0.45, 0.14);
    const earL = new THREE.Mesh(earGeo, mat);
    earL.position.set(-0.12, 1.15, 0.45);
    const earR = new THREE.Mesh(earGeo, mat);
    earR.position.set(0.12, 1.15, 0.45);

    group.add(body, head, earL, earR);
    group.scale.setScalar(animalCfg.scale);

    // Появление в случайной точке зоны обитания
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * animalCfg.startZone.radius;
    group.position.set(
      animalCfg.startZone.x + Math.cos(angle) * dist,
      0,
      animalCfg.startZone.z + Math.sin(angle) * dist
    );

    this.mesh = group;
    this.scene.add(this.mesh);
    this._pickNewWanderTarget();
  }

  _pickNewWanderTarget() {
    const angle = Math.random() * Math.PI * 2;
    const dist = 5 + Math.random() * 10;
    this.targetPos.set(
      this.mesh.position.x + Math.cos(angle) * dist,
      0,
      this.mesh.position.z + Math.sin(angle) * dist
    );
    this.timer = 1.5 + Math.random() * 2.5;
  }

  scareFrom(dangerPos) {
    if (this.state === 'flee') return;
    this.state = 'flee';
    // Бежим строго от источника опасности
    const away = new THREE.Vector3().subVectors(this.mesh.position, dangerPos).normalize();
    if (away.lengthSq() < 0.01) away.set(0, 0, -1);
    this.targetPos.copy(this.mesh.position).addScaledVector(away, 60);
    this.sound.playSpatialRustle(this.mesh, true);
  }

  update(dt, playerPos, playerNoiseRadius) {
    if (!this.mesh) return null;

    const distToPlayer = this.mesh.position.distanceTo(playerPos);

    // 1. Проверка слуха: услышал ли зверь игрока
    if (this.state !== 'flee' && playerNoiseRadius > 0 && distToPlayer < playerNoiseRadius) {
      if (this.state === 'wander') {
        this.state = 'alert';
        this.timer = this.cfg.alertTime;
        this.sound.playSpatialRustle(this.mesh, false);
      } else if (this.state === 'alert' && this.timer < this.cfg.alertTime * 0.5) {
        // Если игрок продолжает шуметь — срываемся в бегство
        this.scareFrom(playerPos);
      }
    }

    // 2. Поведение по состояниям
    if (this.state === 'alert') {
      this.timer -= dt;
      // Поворачиваем уши в сторону игрока
      this.mesh.lookAt(playerPos.x, 0, playerPos.z);
      if (this.timer <= 0) {
        this.state = 'wander';
        this._pickNewWanderTarget();
      }
      return null;
    }

    const speed = this.state === 'flee' ? this.cfg.fleeSpeed : this.cfg.walkSpeed;
    const dir = new THREE.Vector3().subVectors(this.targetPos, this.mesh.position);
    dir.y = 0;

    if (dir.length() < 1.0 && this.state === 'wander') {
      this.timer -= dt;
      if (this.timer <= 0) this._pickNewWanderTarget();
    } else {
      dir.normalize();
      this.mesh.position.addScaledVector(dir, speed * dt);
      this.mesh.lookAt(this.mesh.position.x + dir.x, 0, this.mesh.position.z + dir.z);

      // Звук движения дичи (тихо по траве, громко в кустах)
      this.stepSoundTimer -= dt * (this.state === 'flee' ? 2.5 : 1);
      if (this.stepSoundTimer <= 0) {
        const inBush = this.world.isInsideBush(this.mesh.position);
        this.sound.playSpatialRustle(this.mesh, inBush);
        this.stepSoundTimer = inBush ? 0.6 : 1.8;
      }
    }

    // Обход препятствий (если убегает — разрешаем выбежать за край карты для проигрыша)
    if (this.state !== 'flee') {
      this.world.resolveCollisions(this.mesh.position, 0.5);
    } else if (distToPlayer > 42) {
      return 'escaped'; // Зверь сбежал -> проигрыш
    }

    return null;
  }
}
