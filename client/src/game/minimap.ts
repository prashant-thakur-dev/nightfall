import { CELL, COLS, ROWS, SHUTTERS, cellCenter, roomAt, tileAt } from '../../../shared/src/map';
import type { RoundSim } from '../../../shared/src/round';
import type { RoomId } from '../../../shared/src/types';

const S = 16;
const LABELS: [RoomId, string, number, number][] = [
  ['storage', 'STORAGE', 4, 3.3], ['lab', 'LAB', 12, 3.3], ['power', 'ELECTRICAL', 20.5, 3.3], ['break', 'BREAK ROOM', 4, 10.3],
  ['hall', 'JUNCTION', 12, 10.3], ['signal', 'SIGNAL', 20.4, 10.3], ['entry', 'START', 12, 16.4], ['airlock', 'EXIT', 21.5, 16.4],
];

/**
 * The found map. It fills in as you walk: the room you are in is bright, rooms you have been in stay
 * faint, and everything else is blank. It never marks items, boxes, objectives or the creature.
 */
export class Minimap {
  private readonly base = document.createElement('canvas');
  private drawn = '';

  constructor(private readonly sim: RoundSim) {
    this.base.width = COLS * S;
    this.base.height = ROWS * S;
  }

  private redraw(here: RoomId): void {
    const { visited, closedShutter } = this.sim;
    const g = this.base.getContext('2d')!;
    g.fillStyle = '#0c1315';
    g.fillRect(0, 0, this.base.width, this.base.height);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (tileAt(r, c) === '#') continue;
        const room = roomAt(cellCenter(r, c));
        if (!visited.has(room)) continue;
        g.fillStyle = room === here ? '#86a5a2' : '#2f3f40';
        g.fillRect(c * S, r * S, S, S);
      }
    }
    const shut = SHUTTERS[closedShutter];
    if (visited.has(roomAt(cellCenter(shut.r, shut.c)))) {
      g.fillStyle = '#d9a23a';
      g.fillRect(shut.c * S + 5, shut.r * S, 6, S);
    }
    g.font = '700 15px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(10,18,20,.85)';
    for (const [room, text, c, r] of LABELS) {
      if (!visited.has(room)) continue;
      g.fillStyle = room === here ? '#fff' : '#8b9c9a';
      g.strokeText(text, c * S, r * S);
      g.fillText(text, c * S, r * S);
    }
  }

  draw(canvas: HTMLCanvasElement, yaw: number): void {
    const { player, visited } = this.sim;
    const here = roomAt(player.pos);
    const key = `${here}${visited.size}`;
    if (canvas.width !== this.base.width) {
      canvas.width = this.base.width;
      canvas.height = this.base.height;
    }
    if (key !== this.drawn) {
      this.drawn = key;
      this.redraw(here);
    }
    const g = canvas.getContext('2d')!;
    g.drawImage(this.base, 0, 0);
    g.save();
    g.translate((player.pos.x / CELL) * S, (player.pos.z / CELL) * S);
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
