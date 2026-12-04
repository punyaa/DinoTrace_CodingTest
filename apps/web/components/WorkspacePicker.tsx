'use client'

import { useEffect, useState } from 'react'
import { readWorkspace, WORKSPACES, writeWorkspace, type Workspace } from '@/lib/workspace'

export function WorkspacePicker() {
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace>(WORKSPACES[0])

  useEffect(() => {
    setActiveWorkspace(readWorkspace())
  }, [])

  function selectWorkspace(id: string) {
    const workspace = WORKSPACES.find((option) => option.id === id)
    if (!workspace) return
    writeWorkspace(workspace.id)
    setActiveWorkspace(workspace)
  }

  return (
    <section className="workspaceBar" aria-label="Active workspace">
      <div>
        <span className="workspaceLabel">Demo identity</span>
        <strong>{activeWorkspace.label}</strong>
      </div>
      <label>
        <span>Switch workspace</span>
        <select value={activeWorkspace.id} onChange={(event) => selectWorkspace(event.target.value)}>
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
