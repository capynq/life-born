import { ramp } from '../../../base/math'

/* What a people's hulls are made of, from its shade to its light, in the order Explore has their metals: white, sand, dark steel, peach, ice. */
export const SKINS = [
  ramp('#868ea6', '#a9b1c6', '#cdd3de', '#eceff4'),
  ramp('#8c7a5c', '#ad9468', '#cdb684', '#ecdcae'),
  ramp('#4c5672', '#5f6b8a', '#7784a4', '#98a5c0'),
  ramp('#8e5c4e', '#b0745e', '#d0977a', '#ecc3a2'),
  ramp('#5d8a96', '#7daeb4', '#a2cfd0', '#d2efe9'),
] as const
/* What they set beside it: collars, blocks and all that is not skin. */
export const SECONDS = [
  ramp('#3a4260', '#4e587a', '#667294', '#8893b0'),
  ramp('#4a4038', '#665848', '#87755c', '#ab9676'),
  ramp('#8790a6', '#a8b0c2', '#c6ccd8', '#e2e6ec'),
  ramp('#4a4858', '#646274', '#828094', '#a6a4b4'),
  ramp('#36506a', '#486888', '#6286a4', '#8cabc2'),
] as const
/* Their ribs: steel, brass, or what has grown. */
export const BONES = [
  ramp('#2a2e40', '#474d64', '#6c7590', '#98a2ba'),
  ramp('#33291f', '#5c4a34', '#8c7350', '#b99c6c'),
  ramp('#2c3040', '#4c5468', '#747f98', '#a4aec2'),
  ramp('#362426', '#6a4640', '#9a6c58', '#c89a7c'),
  ramp('#24363e', '#3f5c66', '#648a92', '#98bcc0'),
] as const
export const GROWN_BONE = ramp('#3a3038', '#6e5e5c', '#a4907e', '#d6c4a6')
/* What lies in the shade behind. */
export const SHADES = [ramp('#1a1d2b', '#2a2e40', '#3a4058'), ramp('#1d1a1c', '#352e2a', '#4c4238'), ramp('#181b28', '#282d40', '#3a4259'), ramp('#201920', '#382a30', '#50393c'), ramp('#162029', '#243640', '#345058')] as const

export const GOLD = ramp('#6a4a20', '#a07430', '#d6a648', '#f6d888')
export const FROST = ramp('#7fa2b8', '#a8c8d6', '#cfe6ec', '#f2fbfc')
export const CELLS = ramp('#16204a', '#22336e', '#33509a', '#5a80c8')
export const SOOT = ramp('#20222e', '#343848', '#50566a', '#757c92')
export const LEAF = ramp('#1c3426', '#2c5234', '#447a42', '#74a858')
export const GLASS = ramp('#0e1a22', '#183038', '#28505a', '#5c98a0')
export const WOOD = ramp('#34241a', '#5a3f2a', '#80603e', '#ae8a5c')
export const COPPER = ramp('#4a2a22', '#7c4634', '#b26c4a', '#e0a070')
