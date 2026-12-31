export type Role = 'passenger' | 'driver' | 'conductor';
/** The rig every mould, garment and animation shares. Order matters: it is the joint order inside people.glb. */
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const;
export type Bone = (typeof BONES)[number];
export const PARENT: Partial<Record<Bone, Bone>> = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', foreL: 'armL', armR: 'chest', foreR: 'armR', legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR' };
