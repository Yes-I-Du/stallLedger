#!/usr/bin/env node
/**
 * 生成 tabBar 图标（81×81 PNG，透明背景）
 * 用法（在 miniapp/ 目录）：node scripts/gen-tabbar-icons.mjs
 *
 * 图标：首页 / 录入 / 报单 / 我的，各生成普通色与选中色两份。
 * 仅用 Node 内置模块，无第三方依赖。
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(root, 'src/static/tabbar')

const SIZE = 81
const SCALE = 4
const HI = SIZE * SCALE
const COLORS = {
  normal: [0x8a, 0x90, 0x99],
  active: [0x07, 0xc1, 0x60],
}

// ---------- PNG 编码 ----------
const crcTable = new Uint32Array(256)
for (let n = 0; n < 256; n += 1) {
  let c = n
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  crcTable[n] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) {
    c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const body = Buffer.concat([typeBuf, data])
  const out = Buffer.alloc(8 + data.length + 4)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), 8 + data.length)
  return out
}

function encodePng(width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// ---------- 几何光栅化 ----------
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

function minSegDist(px, py, segments) {
  let best = Infinity
  for (const [ax, ay, bx, by] of segments) {
    best = Math.min(best, distToSegment(px, py, ax, ay, bx, by))
  }
  return best
}

function inStroke(px, py, segments, width) {
  return minSegDist(px, py, segments) <= width / 2
}

function inCircleStroke(px, py, cx, cy, radius, width) {
  return Math.abs(Math.hypot(px - cx, py - cy) - radius) <= width / 2
}

function inArcStroke(px, py, cx, cy, radius, width, angleFrom, angleTo) {
  const dist = Math.abs(Math.hypot(px - cx, py - cy) - radius)
  if (dist > width / 2) return false
  let angle = (Math.atan2(py - cy, px - cx) * 180) / Math.PI
  if (angle < 0) angle += 360
  return angle >= angleFrom && angle <= angleTo
}

function inTriangle(px, py, a, b, c) {
  const sign = (p1, p2, p3) =>
    (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])
  const d1 = sign([px, py], a, b)
  const d2 = sign([px, py], b, c)
  const d3 = sign([px, py], c, a)
  const neg = d1 < 0 || d2 < 0 || d3 < 0
  const pos = d1 > 0 || d2 > 0 || d3 > 0
  return !(neg && pos)
}

function sdRoundRect(px, py, cx, cy, halfW, halfH, radius) {
  const qx = Math.abs(px - cx) - halfW + radius
  const qy = Math.abs(py - cy) - halfH + radius
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    radius
  )
}

function inRoundRectStroke(px, py, cx, cy, halfW, halfH, radius, width) {
  return Math.abs(sdRoundRect(px, py, cx, cy, halfW, halfH, radius)) <= width / 2
}

function renderShape(shapeFn, color) {
  const hi = new Uint8Array(HI * HI)
  for (let y = 0; y < HI; y += 1) {
    for (let x = 0; x < HI; x += 1) {
      if (shapeFn((x + 0.5) / SCALE, (y + 0.5) / SCALE)) {
        hi[y * HI + x] = 1
      }
    }
  }

  const out = Buffer.alloc(SIZE * SIZE * 4)
  const samples = SCALE * SCALE
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      let sum = 0
      for (let sy = 0; sy < SCALE; sy += 1) {
        for (let sx = 0; sx < SCALE; sx += 1) {
          sum += hi[(y * SCALE + sy) * HI + (x * SCALE + sx)]
        }
      }
      if (!sum) continue
      const index = (y * SIZE + x) * 4
      out[index] = color[0]
      out[index + 1] = color[1]
      out[index + 2] = color[2]
      out[index + 3] = Math.round((sum / samples) * 255)
    }
  }
  return out
}

// ---------- 图标形状 ----------
function homeShape(px, py) {
  const stroke = 6
  const segments = [
    [13, 39, 40.5, 16],
    [40.5, 16, 68, 39],
    [20, 36, 20, 66],
    [20, 66, 61, 66],
    [61, 66, 61, 36],
    [34, 66, 34, 50],
    [34, 50, 47, 50],
    [47, 50, 47, 66],
  ]
  return inStroke(px, py, segments, stroke)
}

function entryShape(px, py) {
  // 铅笔：斜向笔身 + 笔尖
  const body = inStroke(px, py, [[27, 55, 59, 23]], 13)
  const tip = inTriangle(px, py, [18, 64], [27, 55], [25, 66])
  const eraser = inStroke(px, py, [[54, 19, 63, 28]], 6)
  return body || tip || eraser
}

function purchaseShape(px, py) {
  const stroke = 5.5
  const board = inRoundRectStroke(px, py, 40.5, 45, 21, 25, 7, stroke)
  const clip = inRoundRectStroke(px, py, 40.5, 18, 9, 6, 3, stroke)
  const lines =
    inStroke(px, py, [[31, 34, 50, 34]], stroke) ||
    inStroke(px, py, [[31, 44, 50, 44]], stroke) ||
    inStroke(px, py, [[31, 54, 44, 54]], stroke)
  return board || clip || lines
}

function profileShape(px, py) {
  const stroke = 6
  const head = inCircleStroke(px, py, 40.5, 29, 13, stroke)
  const shoulders = inArcStroke(px, py, 40.5, 80, 27, stroke, 190, 350)
  return head || shoulders
}

const ICONS = {
  home: homeShape,
  entry: entryShape,
  purchase: purchaseShape,
  profile: profileShape,
}

mkdirSync(outDir, { recursive: true })
for (const [name, shape] of Object.entries(ICONS)) {
  for (const [suffix, color] of Object.entries(COLORS)) {
    const file = resolve(outDir, `${name}${suffix === 'active' ? '-active' : ''}.png`)
    writeFileSync(file, encodePng(SIZE, SIZE, renderShape(shape, color)))
    console.log(`✓ ${file}`)
  }
}
