/**
 * 8086 Industrial Sorting Core — Package Queue
 * Manages active conveyor inventory, package order, collision spacing,
 * and garbage collection of completed packages.
 */

import { SIM_CONFIG } from '../utils/constants.js';

export class PackageQueue {
  constructor() {
    this.packages = [];
  }

  get length() {
    return this.packages.length;
  }

  reset() {
    this.packages = [];
  }

  add(pkg) {
    this.packages.push(pkg);
  }

  /**
   * Remove package by ID.
   * @param {string} id
   * @returns {Package|null}
   */
  remove(id) {
    const idx = this.packages.findIndex(p => p.id === id);
    if (idx !== -1) {
      return this.packages.splice(idx, 1)[0];
    }
    return null;
  }

  /**
   * Clean up and return all packages marked COMPLETED.
   * @returns {Array<Package>}
   */
  purgeCompleted() {
    const completed = [];
    for (let i = this.packages.length - 1; i >= 0; i--) {
      if (this.packages[i].isCompleted) {
        completed.push(this.packages.splice(i, 1)[0]);
      }
    }
    return completed;
  }

  /**
   * Enforce conveyor safety spacing so a package behind does not overlap
   * an actively delayed/diverting package ahead.
   */
  enforceSpacing() {
    const minSpacing = SIM_CONFIG.SAFE_ZONE_DELTA; // 0.12 normalized progress

    // Sort active belt packages by progress (furthest ahead first)
    const onBelt = this.packages
      .filter(p => !p.isDiverted && !p.isCompleted)
      .sort((a, b) => b.progress - a.progress);

    for (let i = 1; i < onBelt.length; i++) {
      const leader = onBelt[i - 1];
      const follower = onBelt[i];
      if (follower.progress > leader.progress - minSpacing) {
        follower.progress = Math.max(0.0, leader.progress - minSpacing);
      }
    }
  }

  getAll() {
    return this.packages;
  }
}
