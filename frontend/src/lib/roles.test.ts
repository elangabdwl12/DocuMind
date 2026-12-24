import { assignableRoles, canEditMember } from './roles';

describe('aturan peran di UI', () => {
  it('Admin tidak bisa mengatur Owner, Owner bisa mengatur semua', () => {
    expect(canEditMember('ADMIN', 'OWNER')).toBe(false);
    expect(canEditMember('ADMIN', 'MEMBER')).toBe(true);
    expect(canEditMember('OWNER', 'OWNER')).toBe(true);
    expect(canEditMember('MEMBER', 'MEMBER')).toBe(false);
  });

  it('hanya Owner yang bisa memberi peran Owner', () => {
    expect(assignableRoles('OWNER')).toContain('OWNER');
    expect(assignableRoles('ADMIN')).not.toContain('OWNER');
  });
});
