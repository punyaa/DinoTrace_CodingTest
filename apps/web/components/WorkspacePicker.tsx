'use client'

import { WORKSPACES, type Workspace } from '@/lib/workspace'

export function WorkspacePicker({ value, onChange }: { value: Workspace; onChange: (workspace: Workspace) => void }) {

  return (
    <section className="workspaceBar" aria-label="Active workspace">
      <div>
        <span className="workspaceLabel">Demo identity</span>
        <strong>{value.label}</strong>
      </div>
      <label>
        <span>Switch workspace</span>
        <select
          value={value.id}
          onChange={(event) => {
            const workspace = WORKSPACES.find((option) => option.id === event.target.value)
            if (workspace) onChange(workspace)
          }}
        >
          {WORKSPACES.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.label}
            </option>
          ))}
        </select>
      </label>
    </section>
  )
}
