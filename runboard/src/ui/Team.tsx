import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ROLES, type Role, type User } from '../server/types.js';
import { api } from './api.js';
import { Problem, initials } from './bits.js';

const CAN: Record<Role, string> = { admin: 'Everything, including roles', tester: 'Edit cases and record results', viewer: 'Read only' };

export function Team({ me }: { me: User }) {
  const client = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: api.users });
  const save = useMutation({ mutationFn: ({ id, role }: { id: number; role: Role }) => api.setRole(id, role), onSuccess: () => client.invalidateQueries({ queryKey: ['users'] }) });
  return (
    <>
      <h1>Team</h1>
      <Problem error={users.error ?? save.error} />
      <ul className="results">
        {users.data?.map((u) => (
          <li key={u.id}>
            <span className="avatar" aria-hidden="true">{initials(u.name)}</span>
            <div className="case"><strong>{u.name}{u.id === me.id && ' (you)'}</strong><small>{u.email}. {CAN[u.role]}.</small></div>
            <select aria-label={`Role for ${u.name}`} value={u.role} disabled={u.id === me.id || save.isPending} onChange={(e) => save.mutate({ id: u.id, role: e.target.value as Role })}>
              {ROLES.map((r) => <option key={r} value={r}>{r[0]!.toUpperCase() + r.slice(1)}</option>)}
            </select>
          </li>
        ))}
      </ul>
    </>
  );
}
