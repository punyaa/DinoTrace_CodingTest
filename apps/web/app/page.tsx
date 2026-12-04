import { WorkspacePicker } from '@/components/WorkspacePicker'

const steps = [
  ['1', 'Describe', 'Write the scene you want the video model to create.'],
  ['2', 'Review', 'Confirm the model and duration before submitting the job.'],
  ['3', 'Track', 'Follow the request from the queue to its final result.'],
] as const

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">Video generation workspace</p>
        <h1>Turn a clear prompt into a trackable video request.</h1>
        <p className="lede">
          The workspace will guide each request through review, submission, and a visible final outcome.
        </p>
      </section>

      <WorkspacePicker />

      <section className="workflow" aria-labelledby="workflow-title">
        <div className="sectionHeading">
          <h2 id="workflow-title">How a request moves</h2>
          <span>Three clear stages</span>
        </div>
        <div className="stepGrid">
          {steps.map(([number, title, description]) => (
            <article className="step" key={number}>
              <span className="stepNumber">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
