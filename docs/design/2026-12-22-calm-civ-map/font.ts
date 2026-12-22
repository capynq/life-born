/* A 5x7 caption font, drawn at output scale. */
const G: Record<string, string> = {
A:'0E11111F111111',B:'1E11111E11111E',C:'0E11101010110E',D:'1E11111111111E',E:'1F10101E10101F',F:'1F10101E101010',G:'0E11101713110F',H:'1111111F111111',I:'0E04040404040E',J:'0702020202120C',K:'11121418141211',L:'1010101010101F',M:'111B1515111111',N:'11191513111111',O:'0E11111111110E',P:'1E11111E101010',Q:'0E11111115120D',R:'1E11111E141211',S:'0F10100E01011E',T:'1F040404040404',U:'1111111111110E',V:'11111111110A04',W:'11111115151B11',X:'11110A040A1111',Y:'11110A04040404',Z:'1F01020408101F',
0:'0E11131519110E',1:'040C040404040E',2:'0E11010204081F',3:'1F02040201110E',4:'02060A121F0202',5:'1F101E0101110E',6:'0608101E11110E',7:'1F010204080808',8:'0E11110E11110E',9:'0E11110F01020C',
'%':'18190204081303','.':'00000000000C0C',',':'000000000C0408','-':'0000001F000000',':':'000C0C000C0C00','(':'02040808080402',')':'08040202020408','/':'00010204081000','+':'0004041F040400',"'":'0C040800000000','=':'00001F001F0000',
}
export const textW = (s: string, k: number): number => s.length * 6 * k - k
export function text(out: Uint8Array, W: number, H: number, s: string, x: number, y: number, k: number, rgb: readonly [number, number, number]): void {
  let ox = Math.round(x)
  for (const ch of s.toUpperCase()) {
    const g = G[ch]
    if (g) for (let r = 0; r < 7; r++) {
      const bits = parseInt(g.slice(r * 2, r * 2 + 2), 16)
      for (let c = 0; c < 5; c++) if ((bits >> (4 - c)) & 1) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
        const X = ox + c * k + b, Y = Math.round(y) + r * k + a
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue
        const o = (Y * W + X) * 4
        out[o] = rgb[0]; out[o + 1] = rgb[1]; out[o + 2] = rgb[2]; out[o + 3] = 255
      }
    }
    ox += 6 * k
  }
}
