import type { ParticleStateId } from '../../contracts/ids';
import { createRng, type SeededRng } from '../../shared/rng';
import { PARTICLE_STATE_SPECS } from './states';

const TAU = Math.PI * 2;
const TARGET_STRIDE = 4;
const TARGET_SEED = 'noel:p1:targets:v2';
const HIDDEN_Z = 4;

/**
 * A stable per-particle seed shared by every state. It drives twinkle, colour
 * variation and the staggered morph, so particle identity survives transitions.
 */
export const particleSeed = (index: number): number => {
  let value = Math.imul(index + 1, 0x9e3779b1);
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 4_294_967_296;
};

const gaussian = (rng: SeededRng): number => {
  const u = Math.max(rng.next(), 1e-6);
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
};

const writeParticle = (
  data: Float32Array,
  index: number,
  x: number,
  y: number,
  z: number,
): void => {
  const offset = index * TARGET_STRIDE;
  data[offset] = x;
  data[offset + 1] = y;
  data[offset + 2] = z;
  data[offset + 3] = particleSeed(index);
};

const writeHidden = (data: Float32Array, count: number, from: number): void => {
  for (let index = from; index < count; index += 1) {
    writeParticle(data, index, 0, 0, HIDDEN_Z);
  }
};

const visibleCount = (state: ParticleStateId, count: number): number =>
  Math.min(count, PARTICLE_STATE_SPECS[state].visibleParticles);

const generateTree = (count: number, rng: SeededRng, data: Float32Array): void => {
  const visible = visibleCount('tree', count);
  const whorls = 14;
  const baseY = -0.8;
  const height = 1.52;
  const maxRadiusBase = 0.52;

  for (let index = 0; index < visible; index += 1) {
    const roll = rng.next();

    if (roll < 0.015) {
      const angle = rng.next() * TAU;
      const radius = 0.03 + rng.next() * 0.04;
      writeParticle(
        data,
        index,
        Math.cos(angle) * radius,
        -0.92 + rng.next() * 0.14,
        Math.sin(angle) * radius,
      );
      continue;
    }

    if (roll < 0.035) {
      const angle = rng.next() * TAU;
      const spike = Math.pow(Math.abs(Math.cos(2.5 * angle)), 1.6);
      const radius = 0.015 + spike * 0.15 * Math.sqrt(rng.next());
      writeParticle(
        data,
        index,
        Math.cos(angle) * radius,
        baseY + height + Math.sin(angle) * radius,
        (rng.next() - 0.5) * 0.03,
      );
      continue;
    }

    if (roll < 0.115) {
      const t = rng.next();
      const maxRadius = (1 - t) * maxRadiusBase;
      const angle = t * 38 + rng.range(-0.09, 0.09);
      const radius = maxRadius * 1.01;
      writeParticle(
        data,
        index,
        Math.cos(angle) * radius,
        baseY + t * height + rng.range(-0.008, 0.008),
        Math.sin(angle) * radius,
      );
      continue;
    }

    const whorl = Math.floor(rng.next() * whorls);
    const within = rng.next() * 0.82;
    const t = (whorl + within) / whorls;
    const maxRadius = (1 - t) * maxRadiusBase;
    const radius = maxRadius * (0.42 + 0.58 * Math.sqrt(rng.next()));
    const angle = rng.next() * TAU;
    const droop = maxRadius > 0.001 ? 0.05 * (radius / maxRadius) : 0;

    writeParticle(
      data,
      index,
      Math.cos(angle) * radius,
      baseY + t * height - droop + rng.range(-0.012, 0.012),
      Math.sin(angle) * radius,
    );
  }

  writeHidden(data, count, visible);
};

const generateExplosion = (count: number, rng: SeededRng, data: Float32Array): void => {
  const visible = visibleCount('explosion', count);
  const rays = 26;
  const hash = (value: number): number => {
    const raw = Math.sin(value * 12.9898) * 43758.5453;
    return raw - Math.floor(raw);
  };

  for (let index = 0; index < visible; index += 1) {
    const roll = rng.next();

    if (roll < 0.08) {
      const theta = rng.next() * TAU;
      const radius = Math.pow(rng.next(), 1.7) * 0.12;
      writeParticle(
        data,
        index,
        Math.cos(theta) * radius,
        Math.sin(theta) * radius,
        gaussian(rng) * 0.05,
      );
      continue;
    }

    if (roll < 0.26) {
      const theta = rng.next() * TAU;
      const radius = 0.44 + gaussian(rng) * 0.022 + Math.sin(theta * 5.0) * 0.02;
      writeParticle(
        data,
        index,
        Math.cos(theta) * radius,
        Math.sin(theta) * radius * 0.94,
        gaussian(rng) * 0.07,
      );
      continue;
    }

    if (roll < 0.94) {
      const ray = rng.int(0, rays);
      const length = 0.52 + hash(ray * 3.1 + 1) * 0.42;
      const rayAngle = (ray / rays) * TAU + (hash(ray * 11.7 + 3) - 0.5) * 0.07;
      const baseWidth = 0.008 + hash(ray * 7.3 + 2) * 0.016;
      const t = Math.pow(rng.next(), 0.7);
      const radius = 0.13 + t * length;
      const width = baseWidth * (1 - t) + 0.003;
      const offset = gaussian(rng) * width;
      const normalX = -Math.sin(rayAngle);
      const normalY = Math.cos(rayAngle);

      writeParticle(
        data,
        index,
        Math.cos(rayAngle) * radius + normalX * offset,
        Math.sin(rayAngle) * radius + normalY * offset,
        gaussian(rng) * 0.05 * (1 - t * 0.5),
      );
      continue;
    }

    const theta = rng.next() * TAU;
    const radius = 0.3 + Math.pow(rng.next(), 0.55) * 0.66;
    writeParticle(
      data,
      index,
      Math.cos(theta) * radius,
      Math.sin(theta) * radius,
      gaussian(rng) * 0.12,
    );
  }

  writeHidden(data, count, visible);
};

const generateGalaxy = (count: number, rng: SeededRng, data: Float32Array): void => {
  const visible = visibleCount('galaxy', count);
  const arms = 4;

  for (let index = 0; index < visible; index += 1) {
    const roll = rng.next();

    if (roll < 0.12) {
      const radius = Math.pow(rng.next(), 1.7) * 0.24;
      const angle = rng.next() * TAU;
      writeParticle(
        data,
        index,
        Math.cos(angle) * radius,
        Math.sin(angle) * radius * 0.7,
        gaussian(rng) * 0.06 * (1 - radius / 0.26),
      );
      continue;
    }

    if (roll < 0.9) {
      const arm = rng.int(0, arms);
      const t = Math.pow(rng.next(), 0.55);
      const radius = 0.1 + t * 1.1;
      const angle = (arm / arms) * TAU + t * 6.3 + gaussian(rng) * 0.038;

      writeParticle(
        data,
        index,
        Math.cos(angle) * radius,
        Math.sin(angle) * radius * 0.54,
        gaussian(rng) * (0.015 + 0.05 * (1 - t)),
      );
      continue;
    }

    const radius = 0.25 + Math.pow(rng.next(), 0.8) * 0.92;
    const angle = rng.next() * TAU;
    writeParticle(
      data,
      index,
      Math.cos(angle) * radius,
      Math.sin(angle) * radius * 0.5,
      gaussian(rng) * 0.03,
    );
  }

  writeHidden(data, count, visible);
};

const generateSnowfall = (count: number, rng: SeededRng, data: Float32Array): void => {
  const visible = visibleCount('snowfall', count);
  const [minX, minY, minZ] = PARTICLE_STATE_SPECS.snowfall.wrapMin;
  const [sizeX, sizeY, sizeZ] = PARTICLE_STATE_SPECS.snowfall.wrapSize;

  for (let index = 0; index < visible; index += 1) {
    const x = minX + rng.next() * sizeX;
    const y = minY + rng.next() * sizeY;
    const z = minZ + rng.next() * sizeZ;
    writeParticle(data, index, x, y, z);
  }

  writeHidden(data, count, visible);
};

const generateAurora = (count: number, rng: SeededRng, data: Float32Array): void => {
  const visible = visibleCount('aurora', count);
  const ribbons = 3;

  for (let index = 0; index < visible; index += 1) {
    const ribbon = rng.int(0, ribbons);
    const u = 0.5 + (rng.next() + rng.next() - 1) * 0.5;
    const baseY = 0.18 + ribbon * 0.3;
    const center =
      baseY + Math.sin(u * 2.4 + ribbon * 1.3) * 0.12 + Math.sin(u * 6.1 + ribbon * 0.7) * 0.03;
    const sigma = 0.04 + 0.015 * (0.5 + 0.5 * Math.sin(u * 3.1 + ribbon));
    const x = -0.15 + u * 1.8 + rng.range(-0.002, 0.002);
    const y = center + gaussian(rng) * sigma + rng.range(-0.02, 0.02);
    const z = -0.5 + ribbon * 0.3 + Math.sin(u * 2.1 + ribbon) * 0.1;

    writeParticle(data, index, x, y, z);
  }

  writeHidden(data, count, visible);
};

const generateStar = (count: number, rng: SeededRng, data: Float32Array): void => {
  const visible = visibleCount('star', count);
  const spikes = 5;
  const outer = 0.8;
  const centerX = 0.12;

  for (let index = 0; index < visible; index += 1) {
    const roll = rng.next();

    if (roll < 0.62) {
      const spike = rng.int(0, spikes);
      const baseAngle = (spike / spikes) * TAU - Math.PI / 2;
      const t = Math.pow(rng.next(), 0.62);
      const radius = 0.05 + t * (outer - 0.05);
      const width = 0.05 * (1 - t) + 0.003;
      const offset = gaussian(rng) * width;
      const angle = baseAngle + rng.range(-0.01, 0.01);
      const normalX = -Math.sin(baseAngle);
      const normalY = Math.cos(baseAngle);

      writeParticle(
        data,
        index,
        centerX + Math.cos(angle) * radius + normalX * offset,
        Math.sin(angle) * radius + normalY * offset,
        gaussian(rng) * 0.07 * (1 - t * 0.6),
      );
      continue;
    }

    if (roll < 0.78) {
      const radius = Math.pow(rng.next(), 1.3) * 0.18;
      const angle = rng.next() * TAU;
      writeParticle(
        data,
        index,
        centerX + Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        gaussian(rng) * 0.06,
      );
      continue;
    }

    if (roll < 0.92) {
      const angle = rng.next() * TAU;
      const radius = 0.16 + Math.pow(rng.next(), 0.7) * 0.3;
      writeParticle(
        data,
        index,
        centerX + Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        gaussian(rng) * 0.05,
      );
      continue;
    }

    const angle = rng.next() * TAU;
    const radius = 0.18 + Math.pow(rng.next(), 0.8) * 0.44;
    writeParticle(
      data,
      index,
      centerX + Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      gaussian(rng) * 0.05,
    );
  }

  writeHidden(data, count, visible);
};

const generateGift = (count: number, rng: SeededRng, data: Float32Array): void => {
  const visible = visibleCount('gift', count);
  const halfX = 0.6;
  const halfY = 0.5;
  const halfZ = 0.5;

  for (let index = 0; index < visible; index += 1) {
    const roll = rng.next();

    if (roll < 0.42) {
      const face = rng.int(0, 6);
      const a = rng.range(-halfX, halfX);
      const b = rng.range(-halfY, halfY);
      const c = rng.range(-halfZ, halfZ);
      const jitter = () => rng.range(-0.005, 0.005);

      switch (face) {
        case 0:
          writeParticle(data, index, halfX + jitter(), a, c);
          break;
        case 1:
          writeParticle(data, index, -halfX + jitter(), a, c);
          break;
        case 2:
          writeParticle(data, index, a, halfY + jitter(), c);
          break;
        case 3:
          writeParticle(data, index, a, -halfY + jitter(), c);
          break;
        case 4:
          writeParticle(data, index, a, b, halfZ + jitter());
          break;
        default:
          writeParticle(data, index, a, b, -halfZ + jitter());
          break;
      }
      continue;
    }

    if (roll < 0.7) {
      const face = rng.int(0, 4);
      const band = rng.next() < 0.5;
      const along = rng.range(-0.6, 0.6);
      const across = rng.range(-0.045, 0.045);
      const side = rng.next() < 0.5 ? 1 : -1;

      if (face < 2) {
        const z = side * halfZ;
        if (band) {
          writeParticle(data, index, across, along, z + rng.range(-0.004, 0.004));
        } else {
          writeParticle(data, index, along, across, z + rng.range(-0.004, 0.004));
        }
      } else {
        const x = side * halfX;
        if (band) {
          writeParticle(data, index, x + rng.range(-0.004, 0.004), along, across);
        } else {
          writeParticle(data, index, x + rng.range(-0.004, 0.004), across, along);
        }
      }
      continue;
    }

    if (roll < 0.92) {
      const loop = rng.next() < 0.5 ? -1 : 1;
      const angle = rng.next() * TAU;
      const loopRadius = 0.13 + rng.next() * 0.035;
      const tail = rng.next() < 0.24;

      if (tail) {
        writeParticle(
          data,
          index,
          loop * 0.1 + rng.range(-0.07, 0.07),
          halfY + 0.16 - rng.next() * 0.3,
          rng.range(-0.06, 0.06),
        );
      } else {
        writeParticle(
          data,
          index,
          loop * 0.14 + Math.cos(angle) * loopRadius * 0.7,
          halfY + 0.18 + Math.sin(angle) * loopRadius * 0.72,
          Math.sin(angle) * 0.06 + rng.range(-0.025, 0.025),
        );
      }
      continue;
    }

    const angle = rng.next() * TAU;
    const radius = Math.sqrt(rng.next()) * 0.05;
    writeParticle(
      data,
      index,
      Math.cos(angle) * radius,
      halfY + 0.1 + Math.sin(angle) * radius,
      (rng.next() - 0.5) * 0.04,
    );
  }

  writeHidden(data, count, visible);
};

type TargetGenerator = (count: number, rng: SeededRng, data: Float32Array) => void;

const GENERATORS: Record<ParticleStateId, TargetGenerator> = {
  tree: generateTree,
  explosion: generateExplosion,
  galaxy: generateGalaxy,
  snowfall: generateSnowfall,
  aurora: generateAurora,
  star: generateStar,
  gift: generateGift,
};

export const generateTarget = (
  state: ParticleStateId,
  count: number,
  seed = TARGET_SEED,
): Float32Array => {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error(`Particle target count must be a positive integer, received ${count}.`);
  }

  const data = new Float32Array(count * TARGET_STRIDE);
  const rng = createRng(`${seed}:${state}`);
  GENERATORS[state](count, rng, data);
  return data;
};
