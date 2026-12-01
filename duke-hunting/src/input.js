export class OneThumbController {
  constructor(domElement) {
    this.el = domElement;
    this.active = false;
    this.startX = 0;
    this.startY = 0;
    this.aimStartX = 0;
    this.aimStartY = 0;

    // Состояния для игрока
    this.moveForward = 0; // 0 или 1 (при ходьбе)
    this.walkTurnDir = 0; // -1, 0 или 1 (поворот при ходьбе)
    this.isAiming = false;
    this.aimDeltaX = 0;   // смещение пальца в пикселях от точки входа в прицеливание
    this.aimDeltaY = 0;   // смещение пальца в пикселях от точки входа в прицеливание
    this.fireRequested = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.el.addEventListener('pointerdown', (e) => {
      this.active = true;
      this.startX = e.clientX;
      this.startY = e.clientY;
      this.isAiming = false;
      this.moveForward = 0;
      this.walkTurnDir = 0;
      this.aimDeltaX = 0;
      this.aimDeltaY = 0;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active) return;

      const dx = e.clientX - this.startX;
      const dy = e.clientY - this.startY; // отрицательный = вверх, положительный = вниз

      // Если мы уже в режиме прицеливания — свободно водим прицелом перед собой
      if (this.isAiming) {
        this.moveForward = 0;
        this.walkTurnDir = 0;
        this.aimDeltaX = e.clientX - this.aimStartX;
        this.aimDeltaY = e.clientY - this.aimStartY;
        return;
      }

      // Потянул палец ВНИЗ (> 48px) и это именно вертикальный сдвиг, а не поворот вбок
      const aimThreshold = 48;
      if (dy > aimThreshold && dy > Math.abs(dx) * 1.3) {
        this.isAiming = true;
        this.aimStartX = e.clientX;
        this.aimStartY = e.clientY;
        this.aimDeltaX = 0;
        this.aimDeltaY = 0;
        this.moveForward = 0;
        this.walkTurnDir = 0;
        return;
      }

      // Обычный режим ходьбы / поворота на месте
      const turnDeadzone = 18;
      if (Math.abs(dx) > turnDeadzone) {
        this.walkTurnDir = -Math.sign(dx);
      } else {
        this.walkTurnDir = 0;
      }

      if (dy < -22) {
        this.moveForward = 1;
      } else {
        this.moveForward = 0;
      }
    });

    const endTouch = () => {
      if (!this.active) return;
      if (this.isAiming) {
        this.fireRequested = true;
      }
      this.active = false;
      this.moveForward = 0;
      this.walkTurnDir = 0;
      this.isAiming = false;
      this.aimDeltaX = 0;
      this.aimDeltaY = 0;
    };

    window.addEventListener('pointerup', endTouch);
    window.addEventListener('pointercancel', endTouch);
  }

  consumeFire() {
    if (this.fireRequested) {
      this.fireRequested = false;
      return true;
    }
    return false;
  }
}
