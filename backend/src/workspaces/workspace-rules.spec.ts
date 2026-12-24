import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { assertCanChangeRole, assertCanRemove, slugify } from './workspace-rules.js';

describe('assertCanChangeRole', () => {
  it('ADMIN boleh mengubah MEMBER menjadi ADMIN', () => {
    expect(() =>
      assertCanChangeRole({ actorRole: 'ADMIN', targetRole: 'MEMBER', newRole: 'ADMIN', ownerCount: 1 }),
    ).not.toThrow();
  });

  it('ADMIN tidak boleh menurunkan OWNER', () => {
    expect(() =>
      assertCanChangeRole({ actorRole: 'ADMIN', targetRole: 'OWNER', newRole: 'MEMBER', ownerCount: 2 }),
    ).toThrow(ForbiddenException);
  });

  it('ADMIN tidak boleh mengangkat siapa pun menjadi OWNER', () => {
    expect(() =>
      assertCanChangeRole({ actorRole: 'ADMIN', targetRole: 'MEMBER', newRole: 'OWNER', ownerCount: 1 }),
    ).toThrow(ForbiddenException);
  });

  it('OWNER terakhir tidak boleh diturunkan', () => {
    expect(() =>
      assertCanChangeRole({ actorRole: 'OWNER', targetRole: 'OWNER', newRole: 'ADMIN', ownerCount: 1 }),
    ).toThrow(BadRequestException);
  });

  it('OWNER boleh diturunkan jika masih ada OWNER lain', () => {
    expect(() =>
      assertCanChangeRole({ actorRole: 'OWNER', targetRole: 'OWNER', newRole: 'ADMIN', ownerCount: 2 }),
    ).not.toThrow();
  });

  it('MEMBER tidak boleh mengubah peran', () => {
    expect(() =>
      assertCanChangeRole({ actorRole: 'MEMBER', targetRole: 'MEMBER', newRole: 'ADMIN', ownerCount: 1 }),
    ).toThrow(ForbiddenException);
  });
});

describe('assertCanRemove', () => {
  it('ADMIN tidak boleh mengeluarkan OWNER', () => {
    expect(() => assertCanRemove({ actorRole: 'ADMIN', targetRole: 'OWNER', ownerCount: 2 })).toThrow(
      ForbiddenException,
    );
  });

  it('OWNER terakhir tidak bisa dikeluarkan', () => {
    expect(() => assertCanRemove({ actorRole: 'OWNER', targetRole: 'OWNER', ownerCount: 1 })).toThrow(
      BadRequestException,
    );
  });

  it('ADMIN boleh mengeluarkan MEMBER', () => {
    expect(() => assertCanRemove({ actorRole: 'ADMIN', targetRole: 'MEMBER', ownerCount: 1 })).not.toThrow();
  });
});

describe('slugify', () => {
  it('membuat slug URL dari nama', () => {
    expect(slugify('Harbor Studio!')).toBe('harbor-studio');
    expect(slugify('Café Ñusantara')).toBe('cafe-nusantara');
    expect(slugify('***')).toBe('workspace');
  });
});
