import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { LiveEvent } from '../../Shared/contracts/index.ts';
import { ageGroup, guessPersona, parsePersona, resolvePersona } from '../../Shared/persona.ts';
import { Db } from '../src/database/db.ts';
import { Engine } from '../src/services/engine.ts';

describe('persona parser', () => {
  it('reads gender and age written by the viewer', () => {
    expect(parsePersona('nữ 25')).toEqual({ gender: 'nu', age: 'young' });
    expect(parsePersona('NAM 60 tuổi')).toEqual({ gender: 'nam', age: 'old' });
    expect(parsePersona('bé gái')).toEqual({ gender: 'nu', age: 'child' });
    expect(parsePersona('trung niên')).toEqual({ age: 'middle' });
    expect(parsePersona('45', true)).toEqual({ age: 'middle' });
  });
  it('leaves ordinary chat alone', () => {
    for (const t of ['năm', 'Năm 25', '25', 'nam định đẹp quá', 'nữ hoàng ơi', 'nam nữ', 'xin chào', '', 'nam 1']) expect(parsePersona(t), t).toBeNull();
  });
  it('age groups', () => { expect([12, 13, 35, 36, 59, 60].map(ageGroup)).toEqual(['child', 'young', 'young', 'middle', 'middle', 'old']); });
  it('guesses only from clear names', () => {
    expect(guessPersona('Nguyễn Thị Minh')).toEqual({ gender: 'nu' }); expect(guessPersona('Trần Văn An')).toEqual({ gender: 'nam' });
    expect(guessPersona('Minh Anh')).toEqual({}); expect(guessPersona('user83921')).toEqual({});
  });
  it('own words beat the name; the random pick is stable', () => {
    expect(resolvePersona('Trần Văn An', 5, 'nu', null, 'chat')).toMatchObject({ gender: 'nu', personaSource: 'chat' });
    expect(resolvePersona('xyz', 77, null, null, null)).toEqual(resolvePersona('xyz', 77, null, null, null));
  });
});
describe('persona in the engine', () => {
  let e: Engine, db: Db, dir: string, n = 0;
  const say = (name: string, text: string): LiveEvent => ({ v: 1, id: `p${n++}`, kind: 'comment', source: 'MANUAL', reliability: 'HIGH', timestamp: 0, actor: { name }, text });
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'bt-')); db = new Db(join(dir, 'a.sqlite'), join(dir, 'b')); e = new Engine(db, 't', () => 1e12); });
  it('boards with "LÊN XE nữ 25" and changes later from chat', () => {
    e.ingest(say('Khách A', 'LÊN XE nữ 25')); expect(e.passengers()[0]).toMatchObject({ gender: 'nu', age: 'young', personaSource: 'chat' });
    e.ingest(say('Khách A', 'nam 65')); expect(e.passengers()[0]).toMatchObject({ gender: 'nam', age: 'old', personaSource: 'chat' });
  });
  it('operator choice applies and survives a restart', () => {
    e.ingest(say('Khách B', 'LÊN XE')); e.setPersona(e.passengers()[0]!.userId, { gender: 'nu', age: 'middle' }, 'admin');
    expect(new Engine(db, 't', () => 1e12).passengers()[0]).toMatchObject({ gender: 'nu', age: 'middle', personaSource: 'admin' });
  });
});
