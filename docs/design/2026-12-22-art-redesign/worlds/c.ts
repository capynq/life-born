import { readPng, crop } from './png'
import { Sheet } from './lib'
const s = new Sheet(480), p = readPng('solid.png'); s.put(crop(p, 0, p.h - 430, 1080, 430), 0, 0); await s.save('work/tail.png')
