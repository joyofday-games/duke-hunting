import * as THREE from 'three';
import { LEVELS, GAME_CONFIG } from './config.js';
import { SoundSystem } from './audio.js';
import { OneThumbController } from './input.js';
import { ForestWorld } from './world.js';
import { PreyAnimal } from './animal.js';
import { HunterPlayer } from './player.js';

// --- Инициализация Three.js ---
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

// Включаем мягкие тени для объёмной картинки
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 160);
scene.add(camera);

// --- Модули игры ---
const sound = new SoundSystem(camera);
const input = new OneThumbController(canvas);
const world = new ForestWorld(scene);
const player = new HunterPlayer(scene, camera, world, sound);
const animal = new PreyAnimal(scene, world, sound);

let currentLevel = LEVELS[0];
let isPlaying = false;


// --- UI Элементы ---
const screens = {
  menu: document.getElementById('screen-menu'),
  levels: document.getElementById('screen-levels'),
  map: document.getElementById('screen-map'),
  legend: document.getElementById('screen-legend'),
  merchant: document.getElementById('screen-merchant'),
  result: document.getElementById('screen-result')
};
const hud = document.getElementById('hud');
const hudNoise = document.getElementById('hud-noise');
const hudTarget = document.getElementById('hud-target');

function showScreen(name) {
  Object.values(screens).forEach((el) => el.classList.add('hidden'));
  hud.classList.add('hidden');
  isPlaying = false;
  if (name && screens[name]) {
    screens[name].classList.remove('hidden');
  }
}

// Заглушка: сразу генерируем мир 1-го уровня и запускаем охоту
function quickStartHunt() {
  sound.unlock();
  currentLevel = LEVELS[0];
  world.generate(currentLevel);

  player.reset(currentLevel.playerStart);
  animal.spawn(currentLevel.animal);
  hudTarget.textContent = `Цель: ${currentLevel.animal.type}`;
  showScreen(null);
  hud.classList.remove('hidden');
  isPlaying = true;
}

function endHunt(isWin, message) {
  isPlaying = false;
  document.getElementById('result-title').textContent = isWin ? '🏆 Славная добыча!' : '💨 Дичь ушла...';
  document.getElementById('result-text').textContent = message;
  showScreen('result');
}

// --- Кнопки меню (быстрый переход на поляну) ---
document.getElementById('btn-play').onclick = () => quickStartHunt();
document.getElementById('btn-legend').onclick = () => showScreen('legend');
document.getElementById('btn-merchant').onclick = () => showScreen('merchant');
document.getElementById('btn-back-menu').onclick = () => showScreen('menu');
document.getElementById('btn-exit-game').onclick = () => showScreen('menu');
document.getElementById('btn-retry').onclick = () => quickStartHunt();

const btnResultMenu = document.getElementById('btn-result-menu');
btnResultMenu.textContent = 'В меню';
btnResultMenu.onclick = () => showScreen('menu');

document.querySelectorAll('.btn-close-modal').forEach((btn) => {
  btn.onclick = () => showScreen('menu');
});

document.getElementById('btn-sound').onclick = (e) => {
  const on = sound.toggleSound();
  e.target.textContent = `🔊 Звук: ${on ? 'ВКЛ' : 'ВЫКЛ'}`;
};

document.getElementById('btn-music').onclick = (e) => {
  const on = sound.toggleMusic();
  e.target.textContent = `🎵 Музыка: ${on ? 'ВКЛ' : 'ВЫКЛ'}`;
};

// --- Главный игровой цикл ---
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (isPlaying) {
    player.update(dt, input);

    // Индикатор шума охотника
    if (player.inBush && player.noiseRadius > 0) {
      hudNoise.textContent = '🌿 Хруст кустов!';
    } else if (player.noiseRadius > 0) {
      hudNoise.textContent = '👣 Крадёмся';
    } else {
      hudNoise.textContent = 'Тишина';
    }

    // Выстрел
    if (input.consumeFire()) {
      const result = player.shootArrow(animal);
      if (result.hit) {
        endHunt(true, `Ты сразил ${currentLevel.animal.type.toLowerCase()}а одним точным выстрелом! Герцог будет доволен.`);
      } else {
        const distToShot = result.impactPoint.distanceTo(animal.mesh.position);
        if (distToShot < GAME_CONFIG.bow.shotScareRadius) {
          animal.scareFrom(result.impactPoint);
        }
      }
    }

    // Обновление дичи
    const animalStatus = animal.update(dt, player.position, player.noiseRadius);
    if (animalStatus === 'escaped') {
      endHunt(false, 'Зверь почуял опасность и скрылся в чаще. Охоту придётся начать заново.');
    }
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

requestAnimationFrame(animate);
