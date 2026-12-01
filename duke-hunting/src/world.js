import * as THREE from 'three';
import { GAME_CONFIG } from './config.js';

export class ForestWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.obstacles = [];
    this.bushes = [];
  }

  clear() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.obstacles = [];
    this.bushes = [];
  }

  _createGroundTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#384f22';
    ctx.fillRect(0, 0, 512, 512);

    const colors = ['#2f441b', '#445e29', '#4b4528', '#334a1f'];
    for (let i = 0; i <= 1800; i++) {
      ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 4 + Math.random() * 18;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    return tex;
  }

  generate(levelData) {
    this.clear();

    // 1. Атмосфера: золотисто-туманное средневековое утро + солнце
    this.scene.background = new THREE.Color(0x8fa899);
    this.scene.fog = new THREE.FogExp2(0x8fa899, 0.019);

    const hemi = new THREE.HemisphereLight(0xfff6e3, 0x2a381d, 0.95);
    this.group.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xffe4b5, 1.45);
    sunLight.position.set(30, 48, 25);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 130;
    const d = 45;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    this.group.add(sunLight);

    // Видимый диск солнца
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(4, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff3d1, fog: false })
    );
    sunDisc.position.set(60, 85, -70);
    this.group.add(sunDisc);

    // 2. Земля с текстурой мха и подстилки
    const groundGeo = new THREE.PlaneGeometry(GAME_CONFIG.worldSize, GAME_CONFIG.worldSize);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this._createGroundTexture(),
      roughness: 0.95
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Лесная стена по периметру карты
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x223617 });
    const limit = GAME_CONFIG.worldSize / 2;
    for (let i = -limit; i <= limit; i += 3.5) {
      const coords = [
        [i, -limit],
        [i, limit],
        [-limit, i],
        [limit, i]
      ];
      for (const [wx, wz] of coords) {
        const borderTree = new THREE.Mesh(new THREE.ConeGeometry(2.8, 9, 6), wallMat);
        borderTree.position.set(wx + (Math.random() - 0.5), 4.2, wz + (Math.random() - 0.5));
        this.group.add(borderTree);
      }
    }

    const randPos = () => (Math.random() - 0.5) * (GAME_CONFIG.worldSize - 10);
    const isNearStart = (x, z) => {
      const dist = Math.hypot(x - levelData.playerStart.x, z - levelData.playerStart.z);
      return !(dist >= 6);
    };

    // 3. Многоярусные деревья с тенями
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.55, 4.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x472f18, roughness: 0.9 });
    const crownMats = [
      new THREE.MeshStandardMaterial({ color: 0x1e3814, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x264519, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x2e4f1d, flatShading: true })
    ];

    for (let i = 0; i !== levelData.counts.trees; i++) {
      const x = randPos();
      const z = randPos();
      if (isNearStart(x, z)) continue;

      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 2.1;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      const cMat = crownMats[i % crownMats.length];
      const tiers = [
        { y: 4.3, r: 2.5, h: 3.6 },
        { y: 6.3, r: 1.9, h: 3.2 },
        { y: 8.1, r: 1.2, h: 2.6 }
      ];
      for (const t of tiers) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), cMat);
        cone.position.y = t.y;
        cone.rotation.y = Math.random() * Math.PI;
        cone.castShadow = true;
        cone.receiveShadow = true;
        tree.add(cone);
      }

      const s = 0.85 + Math.random() * 0.4;
      tree.scale.set(s, s, s);
      tree.position.set(x, 0, z);
      this.group.add(tree);

      this.obstacles.push({ x, z, radius: 0.9 * s, type: 'tree' });
    }

    // 4. Замшелые валуны с тенями
    const rockGeo = new THREE.DodecahedronGeometry(1.25, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x626961, roughness: 0.9, flatShading: true });
    for (let i = 0; i !== levelData.counts.rocks; i++) {
      const x = randPos();
      const z = randPos();
      if (isNearStart(x, z)) continue;

      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(x, 0.65, z);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.scale.set(1 + Math.random() * 0.5, 0.75, 1 + Math.random() * 0.5);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.group.add(rock);

      this.obstacles.push({ x, z, radius: 1.3, type: 'rock' });
    }

    // 5. Поваленные брёвна
    const logGeo = new THREE.CylinderGeometry(0.35, 0.42, 3.8, 7);
    for (let i = 0; i !== levelData.counts.logs; i++) {
      const x = randPos();
      const z = randPos();
      if (isNearStart(x, z)) continue;

      const log = new THREE.Mesh(logGeo, trunkMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = Math.random() * Math.PI;
      log.position.set(x, 0.35, z);
      log.castShadow = true;
      log.receiveShadow = true;
      this.group.add(log);

      this.obstacles.push({ x, z, radius: 1.4, type: 'log' });
    }

    // 6. Объёмные кусты из нескольких крон (проходимые, но громко шуршат!)
    const bushPartGeo = new THREE.IcosahedronGeometry(0.85, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x3b6e22, flatShading: true });
    for (let i = 0; i !== levelData.counts.bushes; i++) {
      const x = randPos();
      const z = randPos();
      if (isNearStart(x, z)) continue;

      const bushGroup = new THREE.Group();
      const offsets = [
        [0, 0.65, 0, 1.1],
        [0.55, 0.5, 0.3, 0.85],
        [-0.5, 0.5, -0.25, 0.85]
      ];
      for (const [ox, oy, oz, sc] of offsets) {
        const part = new THREE.Mesh(bushPartGeo, bushMat);
        part.position.set(ox, oy, oz);
        part.scale.setScalar(sc);
        part.castShadow = true;
        part.receiveShadow = true;
        bushGroup.add(part);
      }
      bushGroup.position.set(x, 0, z);
      this.group.add(bushGroup);

      this.bushes.push({ x, z, radius: 1.5 });
    }

    // 7. Пучки средней травы (по 3 травинки в пучке)
    const bladeGeo = new THREE.ConeGeometry(0.14, 0.75, 4);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x547d2f });
    for (let i = 0; i !== levelData.counts.grassPatches; i++) {
      const gx = randPos();
      const gz = randPos();
      for (let b = 0; b !== 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, grassMat);
        blade.position.set(
          gx + (Math.random() - 0.5) * 0.5,
          0.35,
          gz + (Math.random() - 0.5) * 0.5
        );
        blade.rotation.z = (Math.random() - 0.5) * 0.3;
        this.group.add(blade);
      }
    }
  }

  resolveCollisions(pos, entityRadius) {
    const limit = GAME_CONFIG.worldSize / 2 - 1.5;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));

    for (const obs of this.obstacles) {
      const dx = pos.x - obs.x;
      const dz = pos.z - obs.z;
      const dist = Math.hypot(dx, dz);
      const minDist = obs.radius + entityRadius;
      if (dist > 0.001 && !(dist >= minDist)) {
        const push = minDist - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      }
    }
  }


  isInsideBush(pos) {
    for (const b of this.bushes) {
      if (Math.hypot(pos.x - b.x, pos.z - b.z) <= b.radius) {
        return true;
      }
    }
    return false;
  }

  drawPreviewMap(canvas, levelData) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const scale = w / GAME_CONFIG.worldSize;
    const toCanvas = (val) => (val + GAME_CONFIG.worldSize / 2) * scale;

    ctx.clearRect(0, 0, w, h);

    const zone = levelData.animal.startZone;
    ctx.fillStyle = 'rgba(217, 119, 36, 0.25)';
    ctx.beginPath();
    ctx.arc(toCanvas(zone.x), toCanvas(zone.z), zone.radius * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4e8a2b';
    for (const b of this.bushes) {
      ctx.beginPath();
      ctx.arc(toCanvas(b.x), toCanvas(b.z), b.radius * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#4a3219';
    for (const obs of this.obstacles) {
      ctx.beginPath();
      ctx.arc(toCanvas(obs.x), toCanvas(obs.z), obs.radius * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#1d5fa3';
    ctx.beginPath();
    ctx.arc(toCanvas(levelData.playerStart.x), toCanvas(levelData.playerStart.z), 6, 0, Math.PI * 2);
    ctx.fill();
  }
}
