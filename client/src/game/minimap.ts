import {
  BREAKER_POS, CELL, COLS, CONSOLE_POS, EXIT_POS, FUSEBOX_POS, LOCKERS, ROWS, SHUTTERS, cellCenter, tileAt,
} from '../../../shared/src/map';
import type { RoundSim } from '../../../shared/src/round';
import type { Vec2 } from '../../../shared/src/types';

const S = 16;
const LABELS: [string, number, number][] = [
  ['STORAGE', 4, 5], ['LAB', 12, 5], ['ELECTRICAL', 20.5, 3], ['BREAK ROOM', 4, 10.9], ['JUNCTION', 12, 10], ['SIGNAL', 20.4, 9.9],
  ['START', 12, 16.8], ['EXIT', 21.5, 16.8],
];

/** Draws the found map: rooms, lockers, objectives and you. Never the creature or loose items. */
export class Minimap {
  private readonly base = document.createElement('canvas');

  constructor(sim: RoundSim) {
    this.base.width = COLS * S;
    this.base.height = ROWS * S;
    const g = this.base.getContext('2d')!;
    g.fillStyle = '#1d2a2c';
    g.fillRect(0, 0, this.base.width, this.base.height);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = tileAt(r, c);
        if (t === '#') continue;
        g.fillStyle = t === 'X' ? '#2f7a48' : '.%E'.includes(t) ? '#6f8583' : '#566967';
        g.fillRect(c * S, r * S, S, S);
      }
    }
    const shut = SHUTTERS[sim.closedShutter];
    g.fillStyle = '#d9a23a';
    g.fillRect(shut.c * S + 5, shut.r * S, 6, S);
    g.fillStyle = '#8fe0e6';
    for (const l of LOCKERS) g.fillRect((l.x / CELL) * S - 4, (l.z / CELL) * S - 10, 8, 8);
    g.font = '700 15px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(10,18,20,.85)';
    g.fillStyle = '#f2f6f4';
    for (const [text, c, r] of LABELS) {
      g.strokeText(text, c * S, r * S);
      g.fillText(text, c * S, r * S);
    }
  }

  draw(canvas: HTMLCanvasElement, sim: RoundSim, yaw: number, clock: number): void {
    if (canvas.width !== this.base.width) {
      canvas.width = this.base.width;
      canvas.height = this.base.height;
    }
    const g = canvas.getContext('2d')!;
    g.drawImage(this.base, 0, 0);
    const dot = (p: Vec2, color: string, pulse: boolean) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc((p.x / CELL) * S, (p.z / CELL) * S, pulse ? 7 + Math.sin(clock * 5) * 2.5 : 5, 0, 7);
      g.fill();
    };
    if (!sim.lightsOn) dot(FUSEBOX_POS, '#ffd35a', sim.hasFuse);
    if (!sim.powered) dot(BREAKER_POS, '#ff7a5a', sim.phase === 'BREAKER');
    dot(CONSOLE_POS, '#55e6f5', sim.phase === 'SIGNAL');
    dot(sim.exitOpen ? cellCenter(15, 21) : EXIT_POS, '#7df09a', sim.phase === 'ESCAPE');

    g.save();
    g.translate((sim.player.pos.x / CELL) * S, (sim.player.pos.z / CELL) * S);
    g.rotate(-yaw);
    g.beginPath();
    g.moveTo(0, -12);
    g.lineTo(8, 9);
    g.lineTo(0, 4);
    g.lineTo(-8, 9);
    g.closePath();
    g.fillStyle = '#fff';
    g.strokeStyle = '#0a1214';
    g.lineWidth = 2.5;
    g.fill();
    g.stroke();
    g.restore();
  }
}
