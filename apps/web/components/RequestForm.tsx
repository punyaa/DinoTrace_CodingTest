'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  canonicalRequest,
  createGenerationBody,
  MODELS,
  MODEL_IDS,
  PROMPT_MAX,
  type CreateGenerationBody,
  type ModelId,
} from '@mira/shared'
import { createGeneration } from '@/lib/api'
import { readWorkspace, WORKSPACES, writeWorkspace, type Workspace } from '@/lib/workspace'
import { WorkspacePicker } from './WorkspacePicker'

const pendingRequestKey = 'pending-generation-request'

function idempotencyKeyFor(body: CreateGenerationBody): string {
  const request = canonicalRequest(body)
  const stored = window.sessionStorage.getItem(pendingRequestKey)

  if (stored) {
    try {
      const pending = JSON.parse(stored) as { key: string; request: string }
      if (pending.request === request) return pending.key
    } catch {
      window.sessionStorage.removeItem(pendingRequestKey)
    }
  }

  const key = crypto.randomUUID()
  window.sessionStorage.setItem(pendingRequestKey, JSON.stringify({ key, request }))
  return key
}

export function RequestForm() {
  const router = useRouter()
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const [workspace, setWorkspace] = useState<Workspace>(WORKSPACES[0])
  const [prompt, setPrompt] = useState('')
  const [modelId, setModelId] = useState<ModelId | ''>('')
  const [durationSeconds, setDurationSeconds] = useState<number | ''>('')
  const [reviewing, setReviewing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    setWorkspace(readWorkspace())
  }, [])

  useEffect(() => {
    if (reviewing) reviewHeading.current?.focus()
  }, [reviewing])

  const draft = useMemo(
    () => ({ prompt: prompt.trim(), modelId, durationSeconds }),
    [prompt, modelId, durationSeconds],
  )
  const durations = modelId ? MODELS[modelId].durations : []

  function validate(): CreateGenerationBody | null {
    const parsed = createGenerationBody.safeParse(draft)
    if (parsed.success) {
      setFieldErrors({})
      return parsed.data
    }

    const errors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path.join('.') || 'form'
      errors[field] ??= issue.message
    }
    setFieldErrors(errors)
    return null
  }

  async function submit() {
    const body = validate()
    if (!body) {
      setReviewing(false)
      return
    }

    setSubmitting(true)
    setFormError(null)

    try {
      const result = await createGeneration(workspace.token, idempotencyKeyFor(body), body)
      if (!result.ok) {
        if (result.error.fields) {
          setFieldErrors(Object.fromEntries(result.error.fields.map((field) => [field.path, field.message])))
          setReviewing(false)
        } else {
          setFormError(result.error.message)
        }
        return
      }

      window.sessionStorage.removeItem(pendingRequestKey)
      router.push(`/requests/${result.generation.id}`)
    } catch {
      setFormError('Could not reach the API. Check that it is running, then try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="requestArea" aria-labelledby="request-title">
      <WorkspacePicker
        value={workspace}
        onChange={(nextWorkspace) => {
          writeWorkspace(nextWorkspace.id)
          setWorkspace(nextWorkspace)
        }}
      />

      <div className="formCard">
        <div className="sectionHeading">
          <h2 id="request-title">New video request</h2>
          <span>{reviewing ? 'Review' : 'Describe'}</span>
        </div>

        {formError ? (
          <p className="errorBanner" role="alert">
            {formError}
          </p>
        ) : null}

        <div className="field">
          <label htmlFor="prompt">
            Scene prompt <span>{draft.prompt.length}/{PROMPT_MAX}</span>
          </label>
          <textarea
            id="prompt"
            value={prompt}
            maxLength={PROMPT_MAX}
            disabled={reviewing}
            placeholder="A paper boat drifting down a slow river at dusk"
            aria-invalid={Boolean(fieldErrors.prompt)}
            aria-describedby={fieldErrors.prompt ? 'prompt-error' : undefined}
            onChange={(event) => {
              setPrompt(event.target.value)
              setFieldErrors(({ prompt: _removed, ...remaining }) => remaining)
            }}
          />
          {fieldErrors.prompt ? <p className="fieldError" id="prompt-error">{fieldErrors.prompt}</p> : null}
        </div>

        <div className="fieldGrid">
          <div className="field">
            <label htmlFor="model">Model</label>
            <select
              id="model"
              value={modelId}
              disabled={reviewing}
              aria-invalid={Boolean(fieldErrors.modelId)}
              onChange={(event) => {
                setModelId(event.target.value as ModelId | '')
                setDurationSeconds('')
                setFieldErrors({})
              }}
            >
              <option value="">Choose a model</option>
              {MODEL_IDS.map((id) => <option key={id} value={id}>{MODELS[id].label}</option>)}
            </select>
            {fieldErrors.modelId ? <p className="fieldError">{fieldErrors.modelId}</p> : null}
          </div>

          <div className="field">
            <label htmlFor="duration">Duration</label>
            <select
              id="duration"
              value={durationSeconds}
              disabled={reviewing || !modelId}
              aria-invalid={Boolean(fieldErrors.durationSeconds)}
              onChange={(event) => {
                setDurationSeconds(event.target.value ? Number(event.target.value) : '')
                setFieldErrors(({ durationSeconds: _removed, ...remaining }) => remaining)
              }}
            >
              <option value="">Choose a duration</option>
              {durations.map((seconds) => <option key={seconds} value={seconds}>{seconds} seconds</option>)}
            </select>
            {fieldErrors.durationSeconds ? <p className="fieldError">{fieldErrors.durationSeconds}</p> : null}
          </div>
        </div>

        {!reviewing ? (
          <button type="button" onClick={() => setReviewing(Boolean(validate()))}>
            Review request
          </button>
        ) : (
          <div className="reviewPanel">
            <h3 ref={reviewHeading} tabIndex={-1}>Confirm this request</h3>
            <dl>
              <div><dt>Prompt</dt><dd>{draft.prompt}</dd></div>
              <div><dt>Model</dt><dd>{modelId ? MODELS[modelId].label : ''}</dd></div>
              <div><dt>Duration</dt><dd>{durationSeconds} seconds</dd></div>
              <div><dt>Workspace</dt><dd>{workspace.label}</dd></div>
            </dl>
            <div className="buttonRow">
              <button type="button" disabled={submitting} onClick={submit}>
                {submitting ? 'Submitting…' : 'Generate video'}
              </button>
              <button type="button" className="secondaryButton" disabled={submitting} onClick={() => setReviewing(false)}>
                Edit request
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
