import { Img } from './img'
const a = Img.load('shots/late-timeline.png'), o = new Img(1280, 1600); o.put(a, 0, 0, 1, 0, 700, 1280, 900)
o.put(Img.load('shots/late-running.png'), 0, 900, 1, 440, 1460, 1280, 140); o.put(Img.load('shots/late-running.png'), 0, 1060, 1, 1280, 1460, 1280, 140); o.put(Img.load('shots/late-world.png'), 0, 1220, 1, 0, 1440, 1280, 160); o.save('crop-a.png')
