import * as THREE from 'three';

export class SoundSystem {
  constructor(camera) {
    this.soundEnabled = true;
    this.musicEnabled = true;
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);
    this.ctx = this.listener.context;
  }

  unlock() {
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    return this.soundEnabled;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    return this.musicEnabled;
  }

  // Генератор короткого шумового буфера (для веток, шагов, тетивы)
  _createNoiseBuffer(duration = 0.2) {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.4));
    }
    return buffer;
  }

  // Звук игрока (2D)
  playPlayerStep(inBush = false) {
    if (!this.soundEnabled) return;
    this.unlock();

    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(inBush ? 0.28 : 0.12);

    const filter = this.ctx.createBiquadFilter();
    filter.type = inBush ? 'bandpass' : 'lowpass';
    filter.frequency.value = inBush ? 1800 : 450;

    const gain = this.ctx.createGain();
    gain.gain.value = inBush ? 0.35 : 0.08;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  playBowRelease() {
    if (!this.soundEnabled) return;
    this.unlock();

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(55, this.ctx.currentTime + 0.18);

    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.2);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.2);
  }

  // Позиционный 3D-звук от зверя (слышно в левом/правом наушнике)
  playSpatialRustle(mesh, inBush = false) {
    if (!this.soundEnabled || !mesh) return;
    this.unlock();

    const sound = new THREE.PositionalAudio(this.listener);
    sound.setBuffer(this._createNoiseBuffer(inBush ? 0.35 : 0.18));
    sound.setRefDistance(5);
    sound.setMaxDistance(45);
    sound.setVolume(inBush ? 0.9 : 0.35);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = inBush ? 2100 : 800;
    sound.setFilter(filter);

    mesh.add(sound);
    sound.play();
    sound.onEnded = () => {
      mesh.remove(sound);
    };
  }
}
