'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { MODELS, TERMINAL_STATUSES, type GenerationView } from '@mira/shared'
import { fetchGeneration } from '@/lib/api'
import { readWorkspace } from '@/lib/workspace'

const pollDelayMs = 1000

const statusLabels = {
  queued: 'Queued',
  running: 'Generating',
  succeeded: 'Ready',
  failed: 'Failed',
} as const

export function StatusView({ id }: { id: string }) {
  const [generation, setGeneration] = useState<GenerationView | null>(null)
  const [missing, setMissing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const token = readWorkspace().token

    async function poll() {
      try {
        const next = await fetchGeneration(token, id)
        if (cancelled) return

        setLoadError(null)
        if (!next) {
          setMissing(true)
          return
        }

        setGeneration(next)
        if (!TERMINAL_STATUSES.includes(next.status)) {
          timer = setTimeout(poll, pollDelayMs)
        }
      } catch {
        if (cancelled) return
        setLoadError('Could not reach the API. Retrying…')
        timer = setTimeout(poll, pollDelayMs)
      }
    }

    void poll()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [id])

  if (missing) {
    return (
      <section className="statusCard">
        <h2>Request not found</h2>
        <p>It may not exist, or it may belong to the other fixture workspace.</p>
        <Link className="textLink" href="/">Start a new request</Link>
      </section>
    )
  }

  if (!generation) {
    return (
      <section className="statusCard" aria-live="polite">
        <p>{loadError ?? 'Loading request…'}</p>
      </section>
    )
  }

  const waiting = !TERMINAL_STATUSES.includes(generation.status)

  return (
    <>
      <section className="statusCard" aria-live="polite">
        <div className="statusRow">
          <span className={`statusDot ${generation.status}`} aria-hidden="true" />
          <strong>{statusLabels[generation.status]}</strong>
        </div>
        {waiting ? <p>The provider is processing this request. This page updates automatically.</p> : null}
        {loadError ? <p className="statusError">{loadError}</p> : null}
      </section>

      {generation.status === 'succeeded' && generation.resultUrl ? (
        <section className="statusCard">
          <h2>Generated video</h2>
          <video controls preload="metadata" src={generation.resultUrl}>
            Your browser does not support video playback.
          </video>
        </section>
      ) : null}

      {generation.status === 'failed' ? (
        <section className="statusCard">
          <h2>Generation failed</h2>
          <p className="statusError">{generation.errorMessage ?? 'The provider could not generate this video.'}</p>
        </section>
      ) : null}

      <section className="statusCard">
        <h2>Request details</h2>
        <dl className="requestDetails">
          <div><dt>Prompt</dt><dd>{generation.prompt}</dd></div>
          <div><dt>Model</dt><dd>{MODELS[generation.modelId].label}</dd></div>
          <div><dt>Duration</dt><dd>{generation.durationSeconds} seconds</dd></div>
          <div><dt>Request ID</dt><dd>{generation.id}</dd></div>
        </dl>
        <Link className="textLink" href="/">Create another request</Link>
      </section>
    </>
  )
}
